// Search as a command dialog (⌘K, the panel's Search, the top bar's field): saves, boards and places in one
// list. Enter on the first row searches the grid; arrows move; Esc or a click outside closes.
import { Clipboard, Clock, FolderPlus, LayoutGrid, type LucideIcon, Plus, Search, Settings as Cog, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import type { Board } from '../db';
import { find, recentSearches, sourceLabel } from '../find/query';
import { useColors } from '../theme';
import { shown } from './data';
import { titleOf } from './frames';
import { Dialog } from './ui';

type Place = 'all' | 'clipboard' | 'trash' | 'settings';
type Row = { id: string; label: string; sub?: string; icon?: LucideIcon; thumb?: string | null; run: () => void };

export function CommandDialog({ initial, boards, onClose, onSearch, onOpen, onPlace, onBoard, onAdd, onNewBoard }: {
  initial: string; boards: Board[]; onClose: () => void; onSearch: (q: string) => void; onOpen: (id: string) => void;
  onPlace: (p: Place) => void; onBoard: (id: string) => void; onAdd: () => void; onNewBoard: () => void;
}) {
  const c = useColors();
  const [q, setQ] = useState(initial);
  const [active, setActive] = useState(0);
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
    if (!t) return [...recentSearches().slice(0, 4).map((r): Row => ({ id: `r:${r}`, label: r, icon: Clock, run: () => onSearch(r) })), ...commands];
    const has = (s: string) => s.toLowerCase().includes(t.toLowerCase());
    const items = (find(t, {}) ?? []).slice(0, 6).map((i): Row => ({ id: `i:${i.id}`, label: titleOf(i), sub: sourceLabel(i), thumb: shown(i).media, icon: Search, run: () => onOpen(i.id) }));
    const inBoards = boards.filter((b) => has(b.name)).slice(0, 4).map((b): Row => ({ id: `b:${b.id}`, label: b.name, sub: 'Board', icon: LayoutGrid, run: () => onBoard(b.id) }));
    return [{ id: 'search', label: `Search for “${t}”`, icon: Search, run: () => onSearch(t) }, ...items, ...inBoards, ...commands.filter((r) => has(r.label))];
  }, [t, boards]);
  useEffect(() => setActive(0), [t]);
  const run = (i: number) => { const r = rows[i]; if (!r) return; onClose(); r.run(); };
  const move = (by: number) => setActive((a) => (a + by + rows.length) % rows.length);
  return (
    <Dialog title="Search" showTitle={false} className="cmd" onClose={onClose} actions={null}>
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
      <div className="cmd-list" id="cmd-list" role="listbox" aria-label="Results">
        {rows.map((r, i) => {
          const Icon = r.icon;
          return (
            <button key={r.id} id={`cmd-${i}`} role="option" aria-selected={i === active} className="cmd-row" tabIndex={-1} onPointerMove={() => setActive(i)} onClick={() => run(i)}>
              {r.thumb ? <span className="lthumb"><img src={r.thumb} alt="" /></span> : Icon ? <span className="cmd-icon"><Icon size={16} color={c.textSecondary} strokeWidth={1.75} /></span> : null}
              <span className="ellipsis grow">{r.label}</span>
              {r.sub ? <span className="label ellipsis">{r.sub}</span> : null}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
