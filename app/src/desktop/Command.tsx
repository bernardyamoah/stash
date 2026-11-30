// Search as a command dialog (⌘K, the rail's Search): a field, type filters, then a plain list beside a
// large preview of the highlighted save ("Search · 3 · List and preview", picked 30 Nov 2026).
import { fuzzyScore } from '@ui-sdk/core/text-match';
import { Command, CommandInput, CommandItem, CommandList } from '@ui-sdk/react/command';
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Clipboard, Clock, FolderPlus, LayoutGrid, type LucideIcon, Plus, Search, Settings as Cog, Trash2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { type Board, type Item, allItems, itemBoards } from '../db';
import { find, recentSearches, sourceLabel } from '../find/query';
import { fullDate } from '../item/parts';
import { useColors } from '../theme';
import { shown, useLive } from './data';
import { titleOf } from './frames';
import { img } from './tauri';

type Place = 'all' | 'clipboard' | 'trash' | 'settings';
type Row = { id: string; label: string; sub?: string; icon?: LucideIcon; item?: Item; run: () => void };
type Actions = {
  initial: string; boards: Board[]; onSearch: (q: string, type?: string) => void; onOpen: (id: string) => void;
  onPlace: (p: Place) => void; onBoard: (id: string) => void; onAdd: () => void; onNewBoard: () => void;
};
// classify.ts's FILTERS by label, so Search for "q" can hand the same filter to the grid.
const TYPES = ['All', 'Images', 'Links', 'Videos', 'Text'];
// Saves come from find(), which matched their words and source, so they always pass; Search for always leads.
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
    if (!t) return [...(kind ? saves(find('', { type: kind })) : []), ...recentSearches().slice(0, 4).map((r): Row => ({ id: `r:${r}`, label: r, icon: Clock, run: () => onSearch(r) })), ...commands];
    const inBoards = boards.map((b): Row => ({ id: `b:${b.id}`, label: b.name, sub: 'Board', icon: LayoutGrid, run: () => onBoard(b.id) }));
    return [{ id: 'search', label: `Search for “${t}”`, icon: Search, run: () => onSearch(t, kind) }, ...saves(find(t, kind ? { type: kind } : {})), ...inBoards, ...commands];
  }, [t, kind, boards]);

  const last = useMemo(() => allItems()[0] ?? null, []);
  const seen = rows.find((r) => r.id === highlighted)?.item ?? last;
  // The row's action waits a frame, so the exit's first frames paint before the view it opens renders.
  const run = (value: string) => {
    const row = rows.find((r) => r.id === value);
    close();
    if (row) requestAnimationFrame(() => row.run());
  };
  return (
    <Command query={q} onQueryChange={setQ} filter={filter} onValueChange={setHighlighted} onAction={run}>
      <label className="cmd-field">
        <Search size={18} color={c.textSecondary} strokeWidth={1.75} />
        <CommandInput aria-label="Search" placeholder="Search everything" />
      </label>
      {/* Pressing a chip keeps the caret in the field, so typing and the arrows carry on. */}
      <SegmentedControl className="cmd-types" aria-label="Type" value={type} onValueChange={(v) => v && setType(v)} onMouseDown={(e) => e.preventDefault()}>
        {TYPES.map((x) => <SegmentedControlItem key={x} value={x} className="chip press">{x}</SegmentedControlItem>)}
      </SegmentedControl>
      <div className="cmd-body">
        <CommandList className="cmd-list">
          {rows.map((r) => {
            const Icon = r.icon;
            const thumb = r.item ? img(shown(r.item).media) : null;
            return (
              <CommandItem key={r.id} value={r.id} label={r.label} className="cmd-row">
                {r.item ? <span className="lthumb">{thumb ? <img src={thumb} alt="" /> : null}</span> : Icon ? <span className="cmd-icon"><Icon size={16} color={c.textSecondary} strokeWidth={1.75} /></span> : null}
                <span className="ellipsis grow">{r.label}</span>
                {r.sub ? <span className="label ellipsis">{r.sub}</span> : null}
              </CommandItem>
            );
          })}
        </CommandList>
        {seen ? <Preview key={seen.id} item={seen} /> : null}
      </div>
    </Command>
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
