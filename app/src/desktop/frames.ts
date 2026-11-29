// Floating frames, the main window's side (design-pass/frames/FRAMES.md). The shell makes and moves
// the windows (desktop/src-tauri/src/frames.rs); this keeps what each one shows and where it sits,
// answers the frame pages (Frame.tsx), which can't open the library, and saves each board's spot and
// the open frames in the desktop prefs, so they come back after a restart.
import { type Item, allItems, boardItems, getBoard, getItem, subscribe } from '../db';
import type { Colors } from '../theme';
import { codeLanguage } from '../ui/Card';
import { type Sort, pref, shown, sortItems } from './data';
import type { FrameState } from './Frame';
import { type Rect, defaultWidth, isMedia, ratioOf } from './snap';
import { emitTo, invoke, listen } from './tauri';

type Rec = {
  label: string; id: string; board: string; rect: Rect; opacity: number; locked: boolean; pinned: boolean;
  hidden: boolean; ready: boolean; first?: Pick<FrameState, 'grow' | 'fade'>;
};
type Saved = Pick<Rec, 'id' | 'board' | 'rect' | 'opacity' | 'locked' | 'pinned'>;
/** Where a board's frames last sat. Cards floated from All items, Clipboard or a search share 'all'. */
type Spot = { x: number; y: number; w: number; opacity: number; locked: boolean; pinned: boolean };
type Opened = { label: string; rect: Rect; union: Rect | null; from: Rect | null };

export type TrayFrame = { label: string; title: string; media: string | null; type: string; sub: string; locked: boolean; pinned: boolean; hidden: boolean };

const ALL = 'all';
const recs = new Map<string, Rec>();
let colors: Colors | null = null;
let changed = () => {};

export const titleOf = (i: Item) => i.title ?? i.text?.split('\n')[0] ?? i.url?.replace(/^https?:\/\/(www\.)?/, '') ?? 'Saved';
const boardName = (board: string) => (board === ALL ? 'All items' : getBoard(board)?.name ?? 'Board');
/** The board's cards in its current sort: what ← and → step through. */
const list = (board: string) => sortItems((board === ALL ? allItems() : boardItems(board)).filter((i) => i.status === 'ready'), pref.get('sort', 'newest') as Sort);

// ── Saving: 300ms after the last change (a drag or the opacity slider sends many) ──
const spots = (): Record<string, Spot> => { try { return JSON.parse(pref.get('frames.spots', '{}')); } catch { return {}; } };
const dirty = new Set<Rec>();
let timer: ReturnType<typeof setTimeout> | undefined;
function save(r?: Rec) {
  if (r) dirty.add(r);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const all = spots();
    for (const d of dirty) all[d.board] = { x: d.rect.x, y: d.rect.y, w: d.rect.w, opacity: d.opacity, locked: d.locked, pinned: d.pinned };
    dirty.clear();
    pref.set('frames.spots', JSON.stringify(all));
    pref.set('frames.open', JSON.stringify([...recs.values()].map(({ id, board, rect, opacity, locked, pinned }): Saved => ({ id, board, rect, opacity, locked, pinned }))));
  }, 300);
}

function stateOf(r: Rec): FrameState | null {
  const item = getItem(r.id);
  if (!item || item.deleted || !colors) return null;
  const items = list(r.board);
  return {
    item: shown(item), colors, lang: item.type === 'code' ? codeLanguage(item.text ?? '') : null,
    board: boardName(r.board), pos: items.findIndex((i) => i.id === r.id) + 1, count: items.length,
    opacity: r.opacity, locked: r.locked, pinned: r.pinned, rect: r.rect, ...r.first, to: r.label,
  };
}
const push = (r: Rec) => { const s = stateOf(r); if (s) emitTo(r.label, 'frame:state', s); };

async function open(id: string, board: string, at: Partial<Rect> & { w: number; h: number }, o: Pick<Rec, 'opacity' | 'locked' | 'pinned'> & { from?: DOMRect; fade?: boolean }) {
  const from = o.from ? { x: o.from.left, y: o.from.top, w: o.from.width, h: o.from.height } : null;
  const made = await invoke<Opened | undefined>('open_frame', { w: at.w, h: at.h, x: at.x ?? null, y: at.y ?? null, from, locked: o.locked, pinned: o.pinned }).catch(() => undefined);
  if (!made) return;
  const rel = (q: Rect) => ({ ...q, x: q.x - made.union!.x, y: q.y - made.union!.y });
  const r: Rec = {
    label: made.label, id, board, rect: made.rect, opacity: o.opacity, locked: o.locked, pinned: o.pinned, hidden: false, ready: false,
    first: made.union && made.from ? { grow: { from: rel(made.from), to: rel(made.rect) } } : o.fade ? { fade: true } : undefined,
  };
  recs.set(r.label, r);
  save(r);
  changed();
}

/** Floats a card from the board it's shown on (null: All items, Clipboard or a search). `from` is its
 *  media's rect in this window, for a pointer action: the frame grows out of it. From the keyboard
 *  there's no rect, and the frame appears settled. A card already floating comes forward instead. */
export function float(item: Item, board: string | null, from?: DOMRect) {
  const there = [...recs.values()].find((r) => r.id === item.id);
  if (there) return frameAction(there.label, 'show');
  const key = board ?? ALL;
  const spot = spots()[key];
  const w = spot?.w ?? defaultWidth(item);
  // Text frames measure themselves; this is only where they start.
  const h = isMedia(item) ? Math.round(w * (ratioOf(item) ?? 1)) : from ? Math.round(from.height * (w / from.width)) : 200;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  open(item.id, key, { x: spot?.x, y: spot?.y, w, h }, {
    opacity: spot?.opacity ?? 1, locked: spot?.locked ?? false, pinned: spot?.pinned ?? false,
    from: reduced ? undefined : from, fade: reduced && !!from,
  });
}

export function frameColors(c: Colors) {
  colors = c;
  recs.forEach((r) => r.ready && push(r));
}

/** A row in the menu-bar popover (F09). */
export function frameAction(label: string, act: 'show' | 'hide' | 'close' | 'lock') {
  const r = recs.get(label);
  if (!r) return;
  if (act === 'close') return invoke('close_frame', { label });
  if (act === 'lock') {
    r.locked = !r.locked;
    invoke('frame_flags', { label, locked: r.locked, pinned: r.pinned });
    save(r);
    push(r);
  } else {
    r.hidden = act === 'hide';
    invoke('frame_visible', { label, on: !r.hidden, focus: !r.hidden });
  }
  changed();
}

/** The popover's Floating label row: Hide all / Show all (⌃⌥⌘F does the same), Close all. Close all
 *  keeps each board's spot. */
export function allFrames(act: 'show' | 'hide' | 'close') {
  if (act === 'close') recs.forEach((r) => invoke('close_frame', { label: r.label }));
  else invoke('frames_visible', { on: act === 'show' });
}

export const trayFrames = (): TrayFrame[] => [...recs.values()].flatMap((r) => {
  const it = getItem(r.id);
  return it ? [{ label: r.label, title: titleOf(it), media: shown(it).media, type: it.type, sub: `${boardName(r.board)} · ${Math.round(r.opacity * 100)}%`, locked: r.locked, pinned: r.pinned, hidden: r.hidden }] : [];
});

let restored = false;

/** Listens to the frames and the shell, follows the library, and reopens last session's frames. */
export function startFrames(opts: { openItem: (id: string) => void; changed: () => void }) {
  changed = opts.changed;
  const at = (label: string, fn: (r: Rec) => void) => { const r = recs.get(label); if (r) fn(r); };
  const offs = [
    listen<{ label: string }>('frame:hello', ({ label }) => at(label, (r) => { push(r); r.first = undefined; r.ready = true; })),
    listen<{ label: string } & Partial<Pick<Rec, 'opacity' | 'locked' | 'pinned'>>>('frame:set', ({ label, ...patch }) => at(label, (r) => { Object.assign(r, patch); save(r); changed(); })),
    listen<{ label: string; dir: number }>('frame:step', ({ label, dir }) => at(label, (r) => {
      const items = list(r.board);
      const i = items.findIndex((x) => x.id === r.id);
      const next = i < 0 ? undefined : items[i + dir]; // at either end nothing happens: no wrap
      if (!next) return;
      r.id = next.id;
      save(r);
      push(r);
      changed();
    })),
    listen<{ label: string }>('frame:open', ({ label }) => at(label, (r) => opts.openItem(r.id))),
    listen<Rect & { label: string }>('frame:geom', ({ label, x, y, w, h }) => at(label, (r) => { r.rect = { x, y, w, h }; save(r); })),
    listen<string>('frame:gone', (label) => at(label, (r) => { recs.delete(label); save(r); changed(); })),
    listen<{ label: string; locked: boolean }>('frame:locked', ({ label, locked }) => at(label, (r) => { r.locked = locked; save(r); push(r); changed(); })),
    listen<boolean>('frames:hidden', (hidden) => { recs.forEach((r) => { r.hidden = hidden; }); changed(); }),
  ];
  // A trashed card's frame closes; the others show the latest of their card.
  const off = subscribe(() => recs.forEach((r) => {
    const it = getItem(r.id);
    if (!it || it.deleted) invoke('close_frame', { label: r.label });
    else if (r.ready) push(r);
  }));
  if (!restored) {
    restored = true;
    let saved: Saved[] = [];
    try { saved = JSON.parse(pref.get('frames.open', '[]')); } catch { /* none */ }
    for (const s of saved) {
      const it = getItem(s.id);
      if (it && !it.deleted) open(s.id, s.board, s.rect, s);
    }
  }
  return () => { offs.forEach((o) => o()); off(); };
}
