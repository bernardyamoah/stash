// Floating frames, the main window's side (design-pass/frames/FRAMES.md). The shell makes and moves
// the windows (desktop/src-tauri/src/frames.rs); this keeps what each one shows and where it sits,
// answers the frame pages (Frame.tsx), which can't open the library, and saves each board's spot and
// the open frames in the desktop prefs, so they come back after a restart. Drag to dock (stash.pen,
// Desktop, "Flow · Drag to dock" F11–F18; docs/drag-to-dock.md): the column a frame docks into and
// the hand-off from a frame's flight to the panel's hero.
import { type Item, allItems, boardItems, getBoard, getItem, subscribe } from '../db';
import type { Colors } from '../theme';
import { codeLanguage } from '../ui/Card';
import { type Sort, pref, shown, sortItems } from './data';
import type { FrameState } from './Frame';
import { type DockState, type Rect, type Shape, defaultWidth, fitTall, held, isMedia, ratioOf, roomFor, shapeOf } from './snap';
import { emitTo, invoke, listen } from './tauri';

// pinned: kept on the desktop it opened on. Unpinned frames show on every desktop (frames.rs).
type Rec = {
  label: string; id: string; board: string; rect: Rect; opacity: number; locked: boolean; pinned: boolean;
  hidden: boolean; ready: boolean; first?: Pick<FrameState, 'grow' | 'fade'>; carry?: FrameState['carry'];
  /** Flying into the panel: its moves and sizes are the hero's, not a spot to keep. */
  docking?: boolean;
};
type Saved = Pick<Rec, 'id' | 'board' | 'rect' | 'opacity' | 'locked' | 'pinned'>;
/** Where a board's frames last sat. Cards floated from All items, Clipboard or a search share 'all'. */
type Spot = { x: number; y: number; ws?: Partial<Record<Shape, number>>; opacity: number; locked: boolean; pinned: boolean };
type Opened = { label: string; rect: Rect; union: Rect | null; from: Rect | null };

export type TrayFrame = { label: string; title: string; media: string | null; type: string; sub: string; locked: boolean; pinned: boolean; hidden: boolean };

const ALL = 'all';
const recs = new Map<string, Rec>();
let colors: Colors | null = null;
/** Where each card was docked from, this session: floating it again reopens it there. */
const docked = new Map<string, Rect>();
let changed = () => {};

export const titleOf = (i: Item) => i.title ?? i.seen ?? i.text?.split('\n')[0] ?? i.url?.replace(/^https?:\/\/(www\.)?/, '') ?? 'Saved';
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
    for (const d of dirty) {
      const it = getItem(d.id);
      all[d.board] = { x: d.rect.x, y: d.rect.y, ws: { ...all[d.board]?.ws, ...(it ? { [shapeOf(it)]: d.rect.w } : {}) }, opacity: d.opacity, locked: d.locked, pinned: d.pinned };
    }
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
    opacity: r.opacity, locked: r.locked, pinned: r.pinned, rect: r.rect, ...r.first, carry: r.carry, to: r.label,
  };
}
const push = (r: Rec) => { const s = stateOf(r); if (s) emitTo(r.label, 'frame:state', s); };

async function open(id: string, board: string, at: Partial<Rect> & { w: number; h: number }, o: Pick<Rec, 'opacity' | 'locked' | 'pinned' | 'carry'> & { from?: DOMRect; fade?: boolean }) {
  const from = o.from ? { x: o.from.left, y: o.from.top, w: o.from.width, h: o.from.height } : null;
  const made = await invoke<Opened | undefined>('open_frame', { w: at.w, h: at.h, x: at.x ?? null, y: at.y ?? null, from, locked: o.locked, pinned: o.pinned }).catch(() => undefined);
  if (!made) return;
  const rel = (q: Rect) => ({ ...q, x: q.x - made.union!.x, y: q.y - made.union!.y });
  const r: Rec = {
    label: made.label, id, board, rect: made.rect, opacity: o.opacity, locked: o.locked, pinned: o.pinned, hidden: false, ready: false, carry: o.carry,
    first: made.union && made.from ? { grow: { from: rel(made.from), to: rel(made.rect) } } : o.fade ? { fade: true } : undefined,
  };
  recs.set(r.label, r);
  save(r);
  changed();
  return r.label;
}

/** Floats a card from the board it's shown on (null: All items, Clipboard or a search). `from` is its
 *  media's rect in this window, for a pointer action: the frame grows out of it. From the keyboard
 *  there's no rect, and the frame appears settled. A card already floating comes forward instead. */
export function float(item: Item, board: string | null, from?: DOMRect) {
  const there = [...recs.values()].find((r) => r.id === item.id);
  if (there) return frameAction(there.label, 'show');
  const key = board ?? ALL;
  const spot = spots()[key];
  const back = docked.get(item.id);
  const w0 = spot?.ws?.[shapeOf(item)] ?? defaultWidth(item);
  // Text frames measure themselves; this is only where they start.
  const h0 = isMedia(item) ? Math.round(w0 * (ratioOf(item) ?? 1)) : from ? Math.round(from.height * (w0 / from.width)) : 200;
  const { w, h } = fitTall(w0, h0, isMedia(item) ? ratioOf(item) ?? 1 : null, screen.availHeight * 0.8);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  open(item.id, key, { x: back?.x ?? spot?.x, y: back?.y ?? spot?.y, w, h }, {
    opacity: spot?.opacity ?? 1, locked: spot?.locked ?? false, pinned: spot?.pinned ?? false,
    from: reduced ? undefined : from, fade: reduced && !!from,
  });
}

type Point = { x: number; y: number };
/** How a frame docked: dragged into the column, its Dock button, or D. */
export type DockHow = 'drag' | 'click' | 'key';
/** The frame being carried out of the window, told when its page has laid it out. */
let carried: { label?: string; placed: () => void } | null = null;

/** Drag out of the window (F03). Called when the dragged card first leaves the window: the card
 *  becomes its frame, held under the pointer where the card was held (`grab`, fractions of the card),
 *  and shown while the pointer is outside. `shown` says when the page should hide its lifted card.
 *  Let go outside and the frame stays, settling with the pointer's speed; inside, it closes. A card
 *  already floating comes forward instead. The panel's lift (F16) passes `isOut` true while held, so
 *  the frame shows over the window too and stays where it's let go, and false at the end to cancel. */
export function carry(item: Item, board: string | null, grab: Point, pointer: Point, shown: (on: boolean) => void) {
  const there = [...recs.values()].find((r) => r.id === item.id);
  const key = board ?? ALL;
  const spot = spots()[key];
  const w0 = spot?.ws?.[shapeOf(item)] ?? defaultWidth(item);
  const h0 = isMedia(item) ? Math.round(w0 * (ratioOf(item) ?? 1)) : 200; // text frames measure themselves
  const { w, h } = fitTall(w0, h0, isMedia(item) ? ratioOf(item) ?? 1 : null, screen.availHeight * 0.8);
  const off = held(grab, w, h);
  let at = pointer;
  let out = true;
  let done = false;
  let placed = false;
  let raf = 0;
  let speed: Point = { x: 0, y: 0 };
  const c: NonNullable<typeof carried> = { placed: () => { placed = true; sync(); } };
  const place = () => { raf = 0; if (c.label) invoke('frame_place', { label: c.label, x: at.x - off.x, y: at.y - off.y }); };
  // While carried, this window shows the frame (not its page), only while the pointer is out. Once
  // let go outside, its page settles it.
  function sync() {
    if (!c.label || !placed) return;
    invoke('frame_visible', { label: c.label, on: out, focus: false });
    if (!done) return shown(out);
    emitTo(c.label, 'frame:drop', { label: c.label, v: speed });
    carried = null;
  }
  function release() {
    const r = c.label ? recs.get(c.label) : undefined;
    if (!r) return;
    if (!out) { carried = null; invoke('close_frame', { label: r.label }); return; }
    place();
    r.carry = undefined;
    if (r.ready) push(r);
    sync(); // not laid out yet: its page shows itself, or says it's placed and this runs then
  }
  if (!there) {
    carried = c;
    open(item.id, key, { x: at.x - off.x, y: at.y - off.y, w, h }, { opacity: spot?.opacity ?? 1, locked: spot?.locked ?? false, pinned: spot?.pinned ?? false, carry: off })
      .then((label) => { c.label = label; if (done) release(); else place(); });
  }
  return {
    move(p: Point, isOut: boolean) {
      at = p;
      if (isOut !== out) { out = isOut; sync(); }
      if (!raf) raf = requestAnimationFrame(place);
    },
    /** `v`: the pointer's speed at release, in pt/s. */
    end(isOut: boolean, v: Point) {
      if (done) return;
      [done, out, speed] = [true, isOut, v];
      cancelAnimationFrame(raf);
      shown(false);
      if (there) { if (isOut) frameAction(there.label, 'show'); }
      else release();
    },
  };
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

/** The popover's Floating label row: Hide all / Show all (⌃⌥⌘F does the same), Unlock all (⌃⌥⌘U),
 *  Close all. Close all keeps each board's spot. */
export function allFrames(act: 'show' | 'hide' | 'close' | 'unlock') {
  if (act === 'close') recs.forEach((r) => invoke('close_frame', { label: r.label }));
  else if (act === 'unlock') recs.forEach((r) => r.locked && frameAction(r.label, 'lock'));
  else invoke('frames_visible', { on: act === 'show' });
}

export const trayFrames = (): TrayFrame[] => [...recs.values()].flatMap((r) => {
  const it = getItem(r.id);
  return it ? [{ label: r.label, title: titleOf(it), media: shown(it).media, type: it.type, sub: `${boardName(r.board)} · ${Math.round(r.opacity * 100)}%`, locked: r.locked, pinned: r.pinned, hidden: r.hidden }] : [];
});

let restored = false;

/** Listens to the frames and the shell, follows the library, and reopens last session's frames. */
export function startFrames(opts: {
  openItem: (id: string) => void; changed: () => void;
  /** Whether the view on screen has the detail panel, so a dragged frame is offered its column. */
  canDock: () => boolean;
  /** Shows the card in the panel (instant unless by click) and returns the panel, or null. */
  dock: (id: string, how: DockHow) => HTMLElement | null;
  dockState: (s: DockState) => void;
}) {
  changed = opts.changed;
  const at = (label: string, fn: (r: Rec) => void) => { const r = recs.get(label); if (r) fn(r); };
  const heroes = new Map<string, HTMLElement>(); // hidden while their frame flies in
  let zoneBy: string | null = null; // the frame that last set the dock zone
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
    listen<{ label: string }>('frame:placed', ({ label }) => { if (carried?.label === label) carried.placed(); }),
    listen<Rect & { label: string }>('frame:geom', ({ label, x, y, w, h }) => at(label, (r) => { if (r.docking) return; r.rect = { x, y, w, h }; save(r); })),
    listen<string>('frame:gone', (label) => {
      // A frame gone mid-flight never says it landed: its hero shows again.
      const hero = heroes.get(label);
      if (hero) { hero.style.visibility = ''; heroes.delete(label); }
      // A dragged frame that vanished can't leave the zone or the veil on; another frame's close leaves them.
      if (zoneBy === label) { zoneBy = null; opts.dockState('off'); }
      at(label, (r) => { recs.delete(label); save(r.docking ? undefined : r); changed(); });
    }),
    listen<{ label: string; locked: boolean }>('frame:locked', ({ label, locked }) => at(label, (r) => { r.locked = locked; save(r); push(r); changed(); })),
    listen<boolean>('frames:hidden', (hidden) => { recs.forEach((r) => { r.hidden = hidden; }); changed(); }),
    // ── Drag to dock ──
    // A frame's drag starts: the panel's column in this page, the right 440 of the content, or none.
    listen<{ label: string }>('dock:ask', ({ label }) => {
      const m = document.querySelector<HTMLElement>('.main');
      const b = m?.getBoundingClientRect();
      const col = m && b && opts.canDock() && roomFor(m.clientWidth) ? { x: b.right - 440, y: b.top, w: 440, h: b.height } : null;
      emitTo(label, 'dock:col', { label, col });
    }),
    listen<{ label: string; state: DockState }>('dock:state', ({ label, state }) => { zoneBy = label; opts.dockState(state); }),
    listen<{ label: string; how: DockHow; from?: Rect }>('frame:dock', ({ label, how, from }) => at(label, (r) => {
      docked.set(r.id, from ?? r.rect);
      // The board keeps the spot the frame was dragged from, not the column it was let go in.
      if (from) { r.rect = from; save(r); }
      r.docking = true;
      if (how !== 'drag') invoke('show_main');
      const panel = opts.dock(r.id, how);
      // From the keyboard nothing animates: the frame just goes.
      if (!panel || how === 'key') return void requestAnimationFrame(() => invoke('close_frame', { label }));
      const it = getItem(r.id);
      const text = !it || !isMedia(it);
      // Two frames: React renders the card, then the panel lays it out.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const hero = panel.querySelector<HTMLElement>('.hero') ?? panel.querySelector<HTMLElement>('.panel-body');
        if (!hero) return void invoke('close_frame', { label });
        if (how === 'drag') panel.querySelector('.panel-body')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease' });
        // Reduced motion: the frame fades out over the hero, which stays shown (a crossfade).
        if (!text && !matchMedia('(prefers-reduced-motion: reduce)').matches) { hero.style.visibility = 'hidden'; heroes.set(label, hero); }
        // Where the hero comes to rest: the panel may still be sliding in (a click), so its own
        // translate is taken out.
        const p = panel.getBoundingClientRect();
        const base = (panel.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? p;
        const h = hero.getBoundingClientRect();
        const rect = { x: h.left + base.left + panel.offsetLeft - p.left, y: h.top + base.top + panel.offsetTop - p.top, w: h.width, h: h.height };
        emitTo(label, 'frame:dock-to', { label, rect, text });
      }));
    })),
    // The flight landed: show the hero once its image is ready, then close the frame on the next frame,
    // so the card never blinks between the two windows.
    listen<{ label: string }>('frame:docked', ({ label }) => {
      const hero = heroes.get(label);
      heroes.delete(label);
      const img = hero?.querySelector('img');
      (img ? img.decode().catch(() => {}) : Promise.resolve()).then(() => {
        if (hero) hero.style.visibility = '';
        requestAnimationFrame(() => invoke('close_frame', { label }));
      });
    }),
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
