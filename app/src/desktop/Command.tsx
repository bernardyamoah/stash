// Search as a command dialog (⌘K, the rail's Search): a field, type filters, then a plain list beside a
// large preview of the selected save ("Search · 3 · List and preview", picked 30 Nov 2026). Enter on
// "Search for" filters the grid; arrows move up and down; Esc or a click outside closes.
// It has its own scrim, not ui.tsx's Dialog: ⌘K opens it at once and only the rail's button grows it, out of
// itself. Every way out plays ui.tsx's exit on a copy, so nothing waits for it.
import { Clipboard, Clock, FolderPlus, LayoutGrid, type LucideIcon, Plus, Search, Settings as Cog, Trash2 } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Board, type Item, allItems, itemBoards } from '../db';
import { find, recentSearches, sourceLabel } from '../find/query';
import { fullDate } from '../item/parts';
import { useColors } from '../theme';
import { shown, useLive } from './data';
import { titleOf } from './frames';
import { img } from './tauri';
import { exitCopy } from './ui';

type Place = 'all' | 'clipboard' | 'trash' | 'settings';
type Row = { id: string; label: string; sub?: string; icon?: LucideIcon; item?: Item; run: () => void };
// classify.ts's FILTERS by label, so Search for "q" can hand the same filter to the grid.
const TYPES = ['Images', 'Links', 'Videos', 'Text'];
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

export function CommandDialog({ initial, from, boards, onClose, onSearch, onOpen, onPlace, onBoard, onAdd, onNewBoard }: {
  initial: string;
  /** The button that opened it: it grows out of there. Without one (⌘K) it appears at once. */
  from?: DOMRect | null;
  boards: Board[]; onClose: () => void; onSearch: (q: string, type?: string) => void; onOpen: (id: string) => void;
  onPlace: (p: Place) => void; onBoard: (id: string) => void; onAdd: () => void; onNewBoard: () => void;
}) {
  const c = useColors();
  const [q, setQ] = useState(initial);
  const [type, setType] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const scrim = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const t = q.trim();
  const rows = useMemo((): Row[] => {
    const commands: Row[] = [
      { id: 'add', label: 'Add to Stash', icon: Plus, run: onAdd },
      { id: 'board', label: 'New board', icon: FolderPlus, run: onNewBoard },
      { id: 'all', label: 'All items', icon: LayoutGrid, run: () => onPlace('all') },
      { id: 'clipboard', label: 'Clipboard', icon: Clipboard, run: () => onPlace('clipboard') },
      { id: 'trash', label: 'Trash', icon: Trash2, run: () => onPlace('trash') },
      { id: 'settings', label: 'Settings', icon: Cog, run: () => onPlace('settings') },
    ];
    const saves = (list: Item[] | null) => (list ?? []).slice(0, 6).map((i): Row => ({ id: `i:${i.id}`, label: titleOf(i), sub: sourceLabel(i), item: i, run: () => onOpen(i.id) }));
    // Nothing typed: recent searches and commands; with a type picked, the latest saves of that type lead.
    if (!t) return [...(type ? saves(find('', { type })) : []), ...recentSearches().slice(0, 4).map((r): Row => ({ id: `r:${r}`, label: r, icon: Clock, run: () => onSearch(r) })), ...commands];
    const has = (s: string) => s.toLowerCase().includes(t.toLowerCase());
    const inBoards = boards.filter((b) => has(b.name)).slice(0, 4).map((b): Row => ({ id: `b:${b.id}`, label: b.name, sub: 'Board', icon: LayoutGrid, run: () => onBoard(b.id) }));
    return [{ id: 'search', label: `Search for “${t}”`, icon: Search, run: () => onSearch(t, type ?? undefined) }, ...saves(find(t, type ? { type } : {})), ...inBoards, ...commands.filter((r) => has(r.label))];
  }, [t, type, boards]);
  useEffect(() => setActive(0), [t, type]);

  // The preview: the selected save, else the last one saved.
  const last = useMemo(() => allItems()[0] ?? null, []);
  const seen = rows[active]?.item ?? last;

  /** Every way out (Esc, a click outside, running a row) plays the exit on a copy, so the row's action runs at once. */
  const leave = () => { if (scrim.current) exitCopy(scrim.current, 300, false); onClose(); };
  // Esc closes before anything under the dialog hears it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); leave(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [onClose]);
  // It always enters (Bernard: the instant ⌘K open read as a pop): the box rises in from a little smaller and lower,
  // out of the rail's button when that opened it, while the backdrop's blur and dim fade in (fading the scrim's
  // opacity alone, WebKit pops the blur in). Reduced motion keeps a short fade.
  useLayoutEffect(() => {
    if (!box.current || !scrim.current) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing = { duration: reduced ? 150 : 220, easing: reduced ? 'ease' : EASE_OUT };
    if (from) {
      const r = box.current.getBoundingClientRect();
      box.current.style.transformOrigin = `${from.left + from.width / 2 - r.left}px ${from.top + from.height / 2 - r.top}px`;
    }
    box.current.animate([{ opacity: 0, transform: reduced ? 'none' : from ? 'scale(0.96)' : 'translateY(8px) scale(0.96)' }, { opacity: 1, transform: 'none' }], timing);
    const sc = getComputedStyle(scrim.current);
    const blur = sc.backdropFilter || sc.getPropertyValue('-webkit-backdrop-filter') || 'none';
    scrim.current.animate([
      { backgroundColor: 'rgba(0, 0, 0, 0)', backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' } as Keyframe,
      { backgroundColor: sc.backgroundColor, backdropFilter: blur, webkitBackdropFilter: blur } as Keyframe,
    ], timing);
  }, []);
  // The row's action waits a frame, so the exit's first frames paint before the view it opens renders.
  const run = (i: number) => { const r = rows[i]; if (!r) return; leave(); requestAnimationFrame(() => r.run()); };
  const move = (by: number) => setActive((a) => (a + by + rows.length) % rows.length);
  useEffect(() => { document.getElementById(`cmd-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [active]);
  return (
    <div ref={scrim} className="scrim cmd-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) leave(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Search" className="dialog cmd">
        <label className="cmd-field">
          <Search size={18} color={c.textSecondary} strokeWidth={1.75} />
          <input autoFocus value={q} placeholder="Search everything" aria-label="Search" role="combobox" aria-expanded aria-controls="cmd-list"
            aria-activedescendant={rows[active] ? `cmd-${active}` : undefined} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
              else if (e.key === 'Enter') { e.preventDefault(); run(active); }
            }} />
        </label>
        {/* Pressing a chip keeps the caret in the field (no blur), so typing and the arrows carry on. */}
        <div className="cmd-types" role="group" aria-label="Type" onMouseDown={(e) => e.preventDefault()}>
          {[null, ...TYPES].map((x) => (
            <button key={x ?? 'all'} aria-pressed={type === x} className="chip press" tabIndex={-1} onClick={() => setType(x)}>{x ?? 'All'}</button>
          ))}
        </div>
        <div className="cmd-body">
          <div className="cmd-list" id="cmd-list" role="listbox" aria-label="Results">
            {rows.map((r, i) => {
              const Icon = r.icon;
              const thumb = r.item ? img(shown(r.item).media) : null;
              return (
                <button key={r.id} id={`cmd-${i}`} role="option" aria-selected={i === active} className="cmd-row" tabIndex={-1} onPointerMove={() => setActive(i)} onClick={() => run(i)}>
                  {r.item ? <span className="lthumb">{thumb ? <img src={thumb} alt="" /> : null}</span> : Icon ? <span className="cmd-icon"><Icon size={16} color={c.textSecondary} strokeWidth={1.75} /></span> : null}
                  <span className="ellipsis grow">{r.label}</span>
                  {r.sub ? <span className="label ellipsis">{r.sub}</span> : null}
                </button>
              );
            })}
          </div>
          {seen ? <Preview key={seen.id} item={seen} /> : null}
        </div>
      </div>
    </div>
  );
}

/** The save, large enough to know it by eye: picture (or its words), title, source and date, boards. */
function Preview({ item }: { item: Item }) {
  const boards = useLive(() => itemBoards(item.id), [item.id]);
  const media = img(shown(item).media);
  const words = item.text?.trim();
  return (
    <div className="cmd-preview" aria-hidden>
      <div className="cmd-shot">{media ? <img src={media} alt="" /> : words ? <span>{words}</span> : null}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span className="strong ellipsis" style={{ fontSize: 15, lineHeight: '21px' }}>{titleOf(item)}</span>
        <span className="label tnum ellipsis">{sourceLabel(item)} · {fullDate(item.created)}</span>
      </div>
      {boards.length ? (
        <div className="wrap">
          {boards.map((b) => (
            <span key={b.id} className="board-chip">
              <span className="thumb">{b.covers[0] ? <img src={img(b.covers[0]) ?? undefined} alt="" /> : null}</span>
              <span className="ellipsis">{b.name}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
