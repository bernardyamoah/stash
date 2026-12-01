// Search as a command dialog (⌘K, the bar's Search): the field with type tabs, a grouped list beside a large
// preview of the highlighted save, and a key bar (stash.pen "Command dialog variants · Mac and web", A · List and
// stage, picked 1 Dec 2026). Typing asks the library by meaning too: Closest leads, each with its reason line.
import { fuzzyScore } from '@ui-sdk/core/text-match';
import { Command, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList } from '@ui-sdk/react/command';
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Clipboard, FolderPlus, History, LayoutGrid, type LucideIcon, Plus, Search, SearchX, Settings as Cog, Trash2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { type Board, type Item, allItems, itemBoards } from '../db';
import { why } from '../find/Closest';
import { find, recentSearches, sourceLabel, useMeaning } from '../find/query';
import { fullDate } from '../item/parts';
import { useColors } from '../theme';
import { shown, useLive } from './data';
import { titleOf } from './frames';
import { img } from './tauri';

type Place = 'all' | 'clipboard' | 'trash' | 'settings';
type Row = { id: string; label: string; sub?: string; key?: string; icon?: LucideIcon; item?: Item; why?: boolean; run: () => void };
type Group = { label?: string; rows: Row[] };
type Actions = {
  initial: string; boards: Board[]; onSearch: (q: string, type?: string) => void; onOpen: (id: string) => void;
  onPlace: (p: Place) => void; onBoard: (id: string) => void; onAdd: () => void; onNewBoard: () => void;
};
// classify.ts's FILTERS by label, so Search for "q" can hand the same filter to the grid.
const TYPES = ['All', 'Images', 'Links', 'Videos', 'Text'];
// Saves come from find() and the library, which already matched them, so they always pass; Search for always leads.
const filter = ({ value, label }: { value: string; label: string }, q: string) =>
  value === 'search' ? 2 : value.startsWith('i:') ? 1 : fuzzyScore(label, q);

export function CommandDialog({ open, onOpenChange, from, ...actions }: Actions & {
  open: boolean; onOpenChange: (open: boolean) => void; from?: DOMRect | null;
}) {
  // offsetLeft and offsetTop ignore the starting transform, so the origin lands on the button's centre.
  const grow = useCallback((el: HTMLDivElement | null) => {
    if (el && from) el.style.transformOrigin = `${from.left + from.width / 2 - el.offsetLeft}px ${from.top + from.height / 2 - el.offsetTop}px`;
  }, [from]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="scrim cmd-scrim" />
      <DialogContent ref={grow} className="dialog cmd" data-from={from ? '' : undefined}>
        <DialogTitle className="cmd-title">Search</DialogTitle>
        <Palette {...actions} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Palette({ initial, boards, close, onSearch, onOpen, onPlace, onBoard, onAdd, onNewBoard }: Actions & { close: () => void }) {
  const c = useColors();
  const [q, setQ] = useState(initial);
  const [type, setType] = useState('All');
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const t = q.trim();
  const kind = type === 'All' ? undefined : type;
  const f = useMemo(() => (kind ? { type: kind } : {}), [kind]);
  const words = useMemo(() => (t ? find(t, f) : null), [t, f]);
  const { ranked } = useMeaning(t, f, words);

  const groups = useMemo((): Group[] => {
    const commands: Row[] = [
      { id: 'add', label: 'Add to Stash', icon: Plus, run: onAdd },
      { id: 'board', label: 'New board', icon: FolderPlus, run: onNewBoard },
      { id: 'all', label: 'All items', icon: LayoutGrid, run: () => onPlace('all') },
      { id: 'clipboard', label: 'Clipboard', icon: Clipboard, run: () => onPlace('clipboard') },
      { id: 'trash', label: 'Trash', icon: Trash2, run: () => onPlace('trash') },
      { id: 'settings', label: 'Settings', icon: Cog, run: () => onPlace('settings') },
    ];
    const save = (i: Item, withWhy = false): Row => ({ id: `i:${i.id}`, label: titleOf(i), sub: withWhy && i.media ? why(i) : sourceLabel(i), item: i, why: withWhy, run: () => onOpen(i.id) });
    // Nothing typed: with a type picked, its latest saves lead; then recent searches and commands.
    if (!t) return [
      { label: kind, rows: kind ? (find('', f) ?? []).slice(0, 6).map((i) => save(i)) : [] },
      { label: 'Recent', rows: recentSearches().slice(0, 4).map((r): Row => ({ id: `r:${r}`, label: r, icon: History, run: () => onSearch(r) })) },
      { label: 'Go to', rows: commands },
    ];
    const closest = ranked?.closest ?? [];
    const near = new Set(closest.map((i) => i.id));
    const matches = (words ?? []).filter((i) => !near.has(i.id)).slice(0, 6);
    return [
      { rows: [{ id: 'search', label: `Search for “${t}”`, key: '⌘↵', icon: Search, run: () => onSearch(t, kind) }] },
      { label: 'Closest', rows: closest.map((i) => save(i, true)) },
      { label: closest.length ? 'Also matching' : 'Saves', rows: matches.map((i) => save(i)) },
      { label: 'Boards', rows: boards.map((b): Row => ({ id: `b:${b.id}`, label: b.name, key: 'Board', icon: LayoutGrid, run: () => onBoard(b.id) })) },
      { label: 'Go to', rows: commands },
    ];
  }, [t, kind, f, words, ranked, boards]);

  const rows = groups.flatMap((g) => g.rows);
  const last = useMemo(() => allItems()[0] ?? null, []);
  const row = rows.find((r) => r.id === highlighted);
  // Typing with no save to show leaves the stage empty rather than showing the newest save.
  const nothing = !!t && !rows.some((r) => r.item);
  const seen = row?.item ?? (nothing ? null : rows.find((r) => r.item)?.item ?? last);
  // The row's action waits a frame, so the exit's first frames paint before the view it opens renders.
  const run = (value: string) => {
    const r = rows.find((x) => x.id === value);
    close();
    if (r) requestAnimationFrame(() => r.run());
  };
  // ⌘↵ searches the whole library from any row, as the key bar says.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.metaKey && t) { e.preventDefault(); e.stopPropagation(); run('search'); }
  };
  return (
    <Command query={q} onQueryChange={setQ} filter={filter} onValueChange={setHighlighted} onAction={run} onKeyDownCapture={onKeyDown}>
      <div className="cmd-field">
        <Search size={18} color={c.textSecondary} strokeWidth={1.75} />
        <CommandInput aria-label="Search" placeholder="Search everything" />
        {/* Pressing a tab keeps the caret in the field, so typing and the arrows carry on. */}
        <SegmentedControl className="cmd-types" aria-label="Type" value={type} onValueChange={(v) => v && setType(v)} onMouseDown={(e) => e.preventDefault()}>
          <SegmentedControlIndicator />
          {TYPES.map((x) => <SegmentedControlItem key={x} value={x}>{x}</SegmentedControlItem>)}
        </SegmentedControl>
      </div>
      <div className="cmd-body">
        <CommandList className="cmd-list">
          {groups.map((g, k) => g.rows.length ? (
            <CommandGroup key={g.label ?? k} className="cmd-group">
              {g.label ? <CommandGroupLabel className="cmd-group-label">{g.label}</CommandGroupLabel> : null}
              {g.rows.map((r) => {
                const Icon = r.icon;
                const thumb = r.item ? img(shown(r.item).media) : null;
                return (
                  <CommandItem key={r.id} value={r.id} label={r.label} className="cmd-row" data-sub={r.sub ? '' : undefined}>
                    {r.item ? <span className="lthumb">{thumb ? <img src={thumb} alt="" /> : null}</span> : Icon ? <span className="cmd-icon"><Icon size={16} color={c.textSecondary} strokeWidth={1.75} /></span> : null}
                    <span className="cmd-text">
                      <span className="ellipsis">{r.label}</span>
                      {r.sub ? <span className="label ellipsis">{r.sub}</span> : null}
                    </span>
                    {r.key ? <span className="kbd">{r.key}</span> : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null)}
        </CommandList>
        <div className="cmd-stage">
          {seen ? <Preview key={seen.id} item={seen} reason={row?.why ? why(seen) : undefined} /> : (
            <div className="cmd-none" aria-hidden>
              <SearchX size={28} color={c.textTertiary} strokeWidth={1.5} />
              <span>No saves match “{t}”</span>
            </div>
          )}
        </div>
      </div>
      <div className="cmd-keys" aria-hidden>
        <span><kbd>↑↓</kbd>Move</span>
        <span><kbd>↵</kbd>Open</span>
        {t ? <span><kbd>⌘↵</kbd>Search all</span> : null}
        <span className="grow" />
        <span><kbd>esc</kbd>Close</span>
      </div>
    </Command>
  );
}

/** The save, large enough to know it by eye: picture (or its words), title, source and date, why it's close, boards. */
function Preview({ item, reason }: { item: Item; reason?: string }) {
  const boards = useLive(() => itemBoards(item.id), [item.id]);
  const media = img(shown(item).media);
  const words = item.text?.trim();
  return (
    <div className="cmd-preview" aria-hidden>
      <div className="cmd-shot">{media ? <img src={media} alt="" /> : words ? <span>{words}</span> : null}</div>
      <div className="cmd-meta">
        <span className="strong ellipsis" style={{ fontSize: 15, lineHeight: '21px' }}>{titleOf(item)}</span>
        <span className="label tnum ellipsis">{sourceLabel(item)} · {fullDate(item.created)}</span>
        {reason && media ? <span className="cmd-why">{reason}</span> : null}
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
