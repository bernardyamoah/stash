// The desktop layout (copy/DESIGN.md Desktop, brief B): sidebar, top bar, masonry, detail panel,
// reader, search filters, drag to board, drop to save, menus, dialogs, Trash, settings.
// Web only: _layout.web.tsx renders it after the SQLite worker is ready.
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragMoveEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core';
import {
  ArrowUpRight, Check, CheckSquare, Copy, FolderMinus, FolderPlus, LayoutGrid, List, PanelRightOpen, Pencil, Plus, RotateCcw, Search, Settings as Cog, Trash2, X,
} from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FILTERS } from '../classify';
import {
  type Board, type Item, addToBoard, allBoards, allItems, boardItems, createBoard, deleteBoard, getBoard, getItem, insertItem,
  newId, purgeItems, removeFromBoard, restoreItems, trashItems, trashedItems, updateBoard,
} from '../db';
import { type Filters, addRecent, filterOptions, find, topTags } from '../find/query';
import { plural, purgeExpired } from '../organise/data';
import { syncLine } from '../settings/Pairing';
import { describeSource, timeAgo } from '../sources';
import { startSync, usePairing } from '../sync';
import { useColors } from '../theme';
import { type Anchor, DetailPanel } from './Detail';
import { type CardHandlers, Lifted, ListView, Masonry, drag } from './Grid';
import { Reader } from './Reader';
import { Join, Settings, capturePrefs, setCapture } from './Settings';
import { css, tokens } from './styles';
import { type Clip, clipIds, clipItems, pref, saveClip, saveFiles, saveText, shown, useLive } from './data';
import { emitTo, invoke, listen, openUrl } from './tauri';
import { toast, Toaster } from './toast';
import type { TrayRow, TrayState } from './Tray';
import { Dialog, IconButton, Menu, type MenuEntry } from './ui';

type View = { kind: 'all' } | { kind: 'clipboard' } | { kind: 'board'; id: string } | { kind: 'trash' } | { kind: 'settings' };
type DateRange = 'any' | 'today' | 'week' | 'month';
type Sort = 'newest' | 'oldest' | 'title';
type AllFilters = Filters & { tag?: string; date?: DateRange };
const DAY = 86_400_000;
const SINCE: Record<DateRange, number> = { any: Infinity, today: DAY, week: 7 * DAY, month: 31 * DAY };
const STAGGER = [0, 40, 75, 105, 130]; // shrinking gaps; the rest arrive with the fifth (3.4)

const sortItems = (items: Item[], sort: Sort) =>
  sort === 'newest' ? items
  : sort === 'oldest' ? [...items].reverse()
  : [...items].sort((a, b) => (a.title ?? a.text ?? '').localeCompare(b.title ?? b.text ?? ''));

export function DesktopApp() {
  const c = useColors();
  const pairing = usePairing();
  const [view, setView] = useState<View>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<AllFilters>({});
  const [sort, setSort] = useState<Sort>(() => pref.get('sort', 'newest') as Sort);
  const [mode, setMode] = useState<'grid' | 'list'>(() => pref.get('view', 'grid') as 'grid' | 'list');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchorId = useRef<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const [reading, setReading] = useState<Item | null>(null);
  const [menu, setMenu] = useState<{ at: Anchor; items: MenuEntry[]; width?: number } | null>(null);
  const [adding, setAdding] = useState<Anchor | null>(null);
  const [newBoard, setNewBoard] = useState<{ thenAdd: string[]; rename?: Board } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; action: string; run: () => void } | null>(null);
  const [joinLink, setJoinLink] = useState<{ url: string; code: string } | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const [entering, setEntering] = useState<Map<string, number>>(new Map());
  const [dropOn, setDropOn] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const searching = !!query.trim() || !!(filters.type || filters.source || filters.tag || (filters.date && filters.date !== 'any'));
  const [clipsSeen, setClipsSeen] = useState(() => Number(pref.get('clipsSeen', '0')));

  // ── Data for the current view ──────────────────────────────────────────
  const boards = useLive(allBoards);
  const items = useLive((): Item[] => {
    if (view.kind === 'trash') return trashedItems();
    if (view.kind === 'settings') return [];
    if (searching) {
      let found = find(query, filters) ?? allItems();
      if (filters.tag) found = found.filter((i) => i.tags.includes(filters.tag!));
      if (filters.date && filters.date !== 'any') found = found.filter((i) => Date.now() - i.created < SINCE[filters.date!]);
      return sortItems(found, sort);
    }
    if (view.kind === 'board') return sortItems(boardItems(view.id), sort);
    if (view.kind === 'clipboard') { const ids = new Set(clipItems()); return sortItems(allItems().filter((i) => ids.has(i.id)), sort); }
    return sortItems(allItems(), sort);
  }, [view, query, filters, sort, searching]);
  const library = useLive(allItems);
  // The accent dot: clips saved since Clipboard was last opened.
  const clipsWaiting = useMemo(() => {
    const ids = new Set(clipIds().slice(0, 20));
    return library.some((i) => ids.has(i.id) && i.created > clipsSeen);
  }, [library, clipsSeen]);
  const board = view.kind === 'board' ? boards.find((b) => b.id === view.id) ?? null : null;

  useEffect(() => { purgeExpired(); return startSync(); }, []);
  useEffect(() => { invoke('set_capture', capturePrefs()); }, []);

  // ── Navigation, panel, selection ────────────────────────────────────────
  const go = useCallback((v: View) => {
    setView(v);
    setSelected(new Set());
    setQuery('');
    setFilters({});
    setPanelOpen(false);
    setReading(null);
    if (v.kind === 'clipboard') { const now = Date.now(); pref.set('clipsSeen', String(now)); setClipsSeen(now); }
  }, []);
  const showItem = useCallback((id: string) => { setOpenId(id); setInstant(false); setPanelOpen(true); }, []);
  const openItem = useCallback((item: Item) => {
    if (view.kind === 'trash') {
      restoreItems([item.id]);
      toast('Restored', { action: { label: 'Undo', onClick: () => trashItems([item.id]) } });
      return;
    }
    setSelected(new Set());
    showItem(item.id);
  }, [view.kind, showItem]);
  const closePanel = useCallback((now = false) => { setInstant(now); setPanelOpen(false); }, []);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const toggle = useCallback((item: Item, range: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const list = itemsRef.current;
      if (range && anchorId.current) {
        const [a, b] = [list.findIndex((i) => i.id === anchorId.current), list.findIndex((i) => i.id === item.id)].sort((x, y) => x - y);
        if (a >= 0) list.slice(a, b + 1).forEach((i) => next.add(i.id));
      } else if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      anchorId.current = item.id;
      return next;
    });
    setPanelOpen(false);
  }, []);

  const trash = useCallback((ids: string[]) => {
    trashItems(ids);
    setPanelOpen((open) => (open && openId && ids.includes(openId) ? false : open));
    setSelected(new Set());
    toast(ids.length === 1 ? 'Moved to Trash' : `${plural(ids.length, 'item')} moved to Trash`, { action: { label: 'Undo', onClick: () => restoreItems(ids) } });
  }, [openId]);

  const addTo = useCallback((boardId: string, ids: string[], move?: string, toastAfter = 0) => {
    const moving = !!move && move !== boardId;
    addToBoard(boardId, ids);
    if (moving) removeFromBoard(move!, ids);
    setTimeout(() => toast(`${moving ? 'Moved' : 'Added'} to ${getBoard(boardId)?.name ?? 'board'}`, {
      action: { label: 'Undo', onClick: () => { removeFromBoard(boardId, ids); if (moving) addToBoard(move!, ids); } },
    }), toastAfter);
  }, []);

  const boardMenu = useCallback((ids: string[], at: Anchor) => {
    const all = allBoards();
    setMenu({
      at,
      items: [
        { heading: ids.length === 1 ? 'Add to board' : `Add ${plural(ids.length, 'item')} to board` },
        ...all.map((b) => ({ label: b.name, onSelect: () => addTo(b.id, ids) })),
        ...(all.length ? ['sep' as const] : []),
        { label: 'New board…', icon: Plus, onSelect: () => setNewBoard({ thenAdd: ids }) },
      ],
    });
  }, [addTo]);

  // D13 card menu (right-click). With a selection, it acts on all of it.
  const cardMenu = useCallback((item: Item, at: { x: number; y: number }) => {
    const ids = selected.has(item.id) ? [...selected] : [item.id];
    if (view.kind === 'trash') {
      return setMenu({ at, items: [
        { label: 'Restore', icon: RotateCcw, onSelect: () => restoreItems(ids) },
        { label: 'Delete forever', icon: Trash2, danger: true, onSelect: () => setConfirm({
          title: 'Delete forever?', body: `${plural(ids.length, 'item')} will be deleted for good. This can't be undone.`, action: 'Delete forever', run: () => purgeItems(ids),
        }) },
      ] });
    }
    const one = ids.length === 1;
    const copyText = item.url ?? item.text;
    setMenu({ at, items: [
      ...(one ? [{ label: 'Open', icon: PanelRightOpen, onSelect: () => openItem(item) }] : []),
      ...(one && item.url ? [{ label: 'Open original', icon: ArrowUpRight, onSelect: () => openUrl(item.url) }] : []),
      ...(one && copyText ? [{ label: item.url ? 'Copy link' : 'Copy', icon: Copy, onSelect: () => { navigator.clipboard.writeText(copyText).catch(() => {}); } }] : []),
      { label: 'Add to board…', icon: FolderPlus, onSelect: () => boardMenu(ids, at) },
      ...(view.kind === 'board' ? [{ label: 'Remove from board', icon: FolderMinus, onSelect: () => removeFromBoard(view.id, ids) }] : []),
      ...(one ? [{ label: 'Select', icon: CheckSquare, onSelect: () => toggle(item, false) }] : []),
      'sep',
      { label: 'Move to Trash', icon: Trash2, danger: true, onSelect: () => trash(ids) },
    ] });
  }, [selected, view, openItem, boardMenu, trash, toggle]);

  const handlers = useMemo<CardHandlers>(() => ({ open: openItem, toggle, menu: cardMenu }), [openItem, toggle, cardMenu]);

  // ── Keyboard: ⌘K focuses search; Esc closes at once (no motion on keyboard actions) ──
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.metaKey && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); return; }
      if (e.metaKey && e.key.toLowerCase() === 'a' && !typing && view.kind !== 'settings') {
        e.preventDefault();
        setSelected(new Set(itemsRef.current.filter((i) => i.status === 'ready').map((i) => i.id)));
        return;
      }
      if (e.key === 'Escape') {
        if (reading) return setReading(null);
        if (panelOpen) return closePanel(true);
        if (selected.size) return setSelected(new Set());
        if (e.target === searchRef.current) { setQuery(''); searchRef.current?.blur(); }
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && e.metaKey && !typing && view.kind !== 'trash') {
        const ids = selected.size ? [...selected] : panelOpen && openId ? [openId] : [];
        if (ids.length) trash(ids);
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [reading, panelOpen, selected, view.kind, openId, closePanel, trash]);

  // ── The shell: clipboard capture, the tray popover, stash:// links ────────
  const shell = useRef({ library, capture: capturePrefs(), clipAt: 0 });
  shell.current.library = library;
  const sendTray = useCallback(() => {
    const { library: lib, capture, clipAt } = shell.current;
    const recent: TrayRow[] = lib.slice(0, 5).map((i) => ({
      id: i.id,
      title: i.title ?? i.text?.split('\n')[0] ?? i.url?.replace(/^https?:\/\/(www\.)?/, '') ?? 'Saved',
      media: shown(i).media, source: describeSource(i.source, i.type).label, time: timeAgo(i.created),
    }));
    emitTo('tray', 'tray:state', { colors: c, capture, recent, clipAt } satisfies TrayState);
  }, [c]);
  useEffect(sendTray, [library, sendTray]);

  const handleLinks = useCallback(async () => {
    for (const raw of (await invoke<string[]>('pending_links')) ?? []) {
      let u: URL;
      try { u = new URL(raw); } catch { continue; }
      if (u.protocol !== 'stash:') continue;
      const [kind, id] = [u.host, decodeURIComponent(u.pathname.slice(1))]; // stash://item/<id>
      if (kind === 'item' && id) {
        if (getItem(id)) { go({ kind: 'all' }); showItem(id); }
        else toast("That item isn't on this Mac yet", { error: true });
      }
      // stash://pair?u=…&c=…: never pairs on its own; the Join dialog shows the address first.
      if (kind === 'pair') setJoinLink({ url: u.searchParams.get('u') ?? '', code: (u.searchParams.get('c') ?? '').replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, 8) });
    }
  }, [go, showItem]);

  useEffect(() => {
    handleLinks();
    const offs = [
      listen('deep-link', handleLinks),
      listen<Clip>('clip', (clip) => {
        const id = saveClip(clip);
        if (!id) return;
        shell.current.clipAt = Date.now();
        sendTray();
        // In the background the menu-bar popover shows it instead (3.6).
        if (document.hasFocus()) {
          const it = getItem(id);
          const what = it?.url?.replace(/^https?:\/\/(www\.)?/, '') ?? it?.text?.slice(0, 40) ?? 'image';
          toast(`Saved: ${what}`, { action: { label: 'Undo', onClick: () => trashItems([id]) } });
        }
      }),
      listen('tray:hello', sendTray),
      listen<{ on: boolean; linksOnly: boolean }>('tray:capture', (next) => { setCapture(next); shell.current.capture = next; sendTray(); }),
      listen<string>('tray:open', (id) => { invoke('show_main'); if (getItem(id)) showItem(id); }),
      listen<string>('tray:search', (q) => { invoke('show_main'); setView({ kind: 'all' }); setQuery(q); addRecent(q); }),
      listen('tray:main', () => invoke('show_main')),
    ];
    return () => offs.forEach((off) => off());
  }, [handleLinks, sendTray, showItem]);

  // ── Drop to save (D05) ────────────────────────────────────────────────
  const viewRef = useRef(view);
  viewRef.current = view;
  const landed = useCallback((ids: string[]) => {
    const v = viewRef.current;
    if (v.kind === 'board' && ids.length) addToBoard(v.id, ids);
    setEntering(new Map(ids.map((id, i) => [id, STAGGER[Math.min(i, STAGGER.length - 1)]])));
    setTimeout(() => setEntering(new Map()), 800);
  }, []);
  useEffect(() => {
    let depth = 0; // enter and leave fire for every child; count them (flicker guard)
    const wanted = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/plain');
    const enter = (e: DragEvent) => { if (!wanted(e)) return; e.preventDefault(); depth++; setDropOn(true); };
    const over = (e: DragEvent) => { if (wanted(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (!wanted(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDropOn(false); };
    const drop = async (e: DragEvent) => {
      if (!wanted(e)) return;
      e.preventDefault();
      depth = 0;
      setDropOn(false);
      const dt = e.dataTransfer!;
      const files = [...dt.files];
      if (files.length) {
        const ids = await saveFiles(files);
        if (ids.length < files.length) toast('Stash keeps images, videos, links and text', { error: !ids.length });
        return landed(ids);
      }
      const uri = dt.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#'));
      const saved = saveText(uri || dt.getData('text/plain'));
      if (saved) landed([saved.id]);
      else toast('Already saved');
    };
    addEventListener('dragenter', enter);
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => { removeEventListener('dragenter', enter); removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', drop); };
  }, [landed]);

  // ── Drag a card onto a board (D04) ─────────────────────────────────────
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [active, setActive] = useState<{ item: Item; width: number } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [landing, setLanding] = useState(false); // dropped on a board: no fly-back, the Ghost flies in
  const velocity = useRef({ x: 0, t: 0, vx: 0 });
  const [ghost, setGhost] = useState<{ item: Item; width: number; from: DOMRect; to: DOMRect } | null>(null);
  const onDragStart = (e: DragStartEvent) => {
    const d = e.active.data.current as { item: Item; width: number };
    setActive({ item: d.item, width: Math.min(d.width, 300) });
    velocity.current = { x: 0, t: performance.now(), vx: 0 };
    setMenu(null);
  };
  const onDragMove = (e: DragMoveEvent) => {
    const now = performance.now();
    const v = velocity.current;
    v.vx = v.vx * 0.6 + ((e.delta.x - v.x) / Math.max(1, now - v.t)) * 1000 * 0.4; // px/s, smoothed
    v.x = e.delta.x;
    v.t = now;
  };
  const onDragOver = (e: DragOverEvent) => setOver(e.over ? String(e.over.id) : null);
  const onDragEnd = (e: DragEndEvent) => {
    drag.endedAt = Date.now();
    const target = e.over ? String(e.over.id) : null;
    const lifted = active;
    setActive(null);
    setOver(null);
    if (!lifted || !target?.startsWith('board:')) return;
    setLanding(true);
    setTimeout(() => setLanding(false), 350);
    const boardId = target.slice(6);
    const ids = selected.has(lifted.item.id) ? [...selected] : [lifted.item.id];
    const from = e.active.rect.current.translated;
    const thumb = document.querySelector(`[data-board-thumb="${boardId}"]`)?.getBoundingClientRect();
    if (from && thumb) setGhost({ ...lifted, from: new DOMRect(from.left, from.top, from.width, from.height), to: thumb });
    // In a board view, dragging to another board moves the card. The toast follows the landing (300ms).
    addTo(boardId, ids, view.kind === 'board' ? view.id : undefined, 300);
  };

  // ── Layout ─────────────────────────────────────────────────────────────
  const title = view.kind === 'clipboard' ? 'Clipboard' : view.kind === 'trash' ? 'Trash' : board?.name ?? null;
  const empty = view.kind === 'trash' ? 'Nothing in Trash' : view.kind === 'clipboard' ? 'Copy a link, some text or an image and it lands here.'
    : view.kind === 'board' ? 'Drag cards here from All items.' : searching ? 'Nothing matches that.' : 'Drop links, images or text anywhere, or copy something worth keeping.';

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragMove={onDragMove} onDragOver={onDragOver} onDragEnd={onDragEnd}
      onDragCancel={() => { drag.endedAt = Date.now(); setActive(null); setOver(null); }}>
      <style>{tokens(c) + css}</style>
      <div className="app" onPointerDown={(e) => {
        // A click outside the panel closes it (220ms); clicking another card swaps it instead.
        const t = e.target as HTMLElement;
        if (panelOpen && !t.closest('.panel,.dcard,.lrow,.pop,.scrim,.lightbox,.selbar,[data-sileo-viewport]')) closePanel();
      }}>
        <Sidebar view={view} go={go} boards={boards} clipsWaiting={clipsWaiting} over={over} pairing={pairing} onNewBoard={() => setNewBoard({ thenAdd: [] })} />
        <main className="main">
          {view.kind === 'settings' ? (
            <>
              <div className="topbar" data-tauri-drag-region />
              <Settings onTrash={() => go({ kind: 'trash' })} pairOpen={pairOpen} setPairOpen={setPairOpen} />
            </>
          ) : (
            <>
              <div className="topbar" data-tauri-drag-region>
                <label className="search">
                  <Search size={18} color={c.textSecondary} strokeWidth={1.75} />
                  <input ref={searchRef} value={query} placeholder="Search everything" aria-label="Search"
                    onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addRecent(query); }} />
                  {query ? <button aria-label="Clear search" onClick={() => setQuery('')}><X size={16} color={c.textSecondary} strokeWidth={1.75} /></button> : <span className="kbd">⌘K</span>}
                </label>
                <span className="spacer" data-tauri-drag-region />
                <ViewToggle mode={mode} setMode={(m) => { setMode(m); pref.set('view', m); }} />
                <button className="btn btn-quiet press" style={{ height: 32, padding: '0 10px' }} onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const pick = (s: Sort) => () => { setSort(s); pref.set('sort', s); };
                  setMenu({ at: { x: r.right, y: r.bottom + 6, alignRight: true }, width: 180, items: [
                    { label: 'Newest first', icon: sort === 'newest' ? Check : undefined, onSelect: pick('newest') },
                    { label: 'Oldest first', icon: sort === 'oldest' ? Check : undefined, onSelect: pick('oldest') },
                    { label: 'Title', icon: sort === 'title' ? Check : undefined, onSelect: pick('title') },
                  ] });
                }}>{sort === 'newest' ? 'Newest' : sort === 'oldest' ? 'Oldest' : 'Title'}</button>
                <button className="btn btn-primary press" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAdding({ x: r.right, y: r.bottom + 8, alignRight: true }); }}>
                  <Plus size={16} color={c.onInk} strokeWidth={2} />Add
                </button>
              </div>
              <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
                {searching ? <FilterColumn filters={filters} setFilters={setFilters} /> : null}
                <div className="scroll" style={{ flex: 1 }}>
                  {title && !searching ? (
                    <div className="head">
                      <div className="row-line">
                        <span className="display ellipsis">{title}</span>
                        {view.kind === 'trash' && items.length ? (
                          <button className="btn btn-danger press" onClick={() => setConfirm({
                            title: 'Empty Trash?', body: `${plural(items.length, 'item')} will be deleted for good. This can't be undone.`, action: 'Empty Trash',
                            run: () => purgeItems(items.map((i) => i.id)),
                          })}>Empty Trash</button>
                        ) : board ? (
                          <IconButton label="Board options" onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            setMenu({ at: { x: r.right, y: r.bottom + 6, alignRight: true }, items: [
                              { label: 'Rename', icon: Pencil, onSelect: () => setNewBoard({ thenAdd: [], rename: board }) },
                              'sep',
                              { label: 'Delete board', icon: Trash2, danger: true, onSelect: () => setConfirm({
                                title: `Delete ${board.name}?`, body: 'The board goes; its items stay in All items.', action: 'Delete board',
                                run: () => { deleteBoard(board.id); go({ kind: 'all' }); },
                              }) },
                            ] });
                          }}><span style={{ fontSize: 18, lineHeight: '18px', color: c.textSecondary }}>···</span></IconButton>
                        ) : null}
                      </div>
                      {board?.description ? <span style={{ color: c.textSecondary }}>{board.description}</span> : null}
                      <span className="label tnum">
                        {view.kind === 'trash' && items.length ? `${plural(items.length, 'item')} · each goes 30 days after you trash it · click to restore` : plural(items.length, 'item')}
                      </span>
                    </div>
                  ) : searching ? <div className="head"><span className="label tnum">{plural(items.length, 'result')}</span></div> : <div style={{ height: 8 }} />}
                  {items.length === 0 ? <div className="empty"><span>{empty}</span></div>
                    : mode === 'list' ? <ListView items={items} openId={panelOpen ? openId : null} selected={selected} handlers={handlers} />
                    : <Masonry items={items} openId={panelOpen ? openId : null} selected={selected} entering={entering} handlers={handlers} />}
                </div>
              </div>
            </>
          )}

          <DetailPanel id={openId} open={panelOpen} instant={instant} actions={{
            close: () => closePanel(),
            read: setReading,
            goBoard: (id) => go({ kind: 'board', id }),
            addToBoard: (ids, at) => boardMenu(ids, at),
            trash,
          }} />
          {reading ? <Reader item={reading} onClose={() => setReading(null)} /> : null}
          {selected.size ? (
            <div className="selbar" role="toolbar" aria-label="Selection">
              <span className="strong tnum" style={{ fontSize: 14, marginRight: 8 }}>{plural(selected.size, 'item')} selected</span>
              {view.kind === 'trash' ? (
                <button className="btn press" onClick={() => { restoreItems([...selected]); setSelected(new Set()); }}>Restore</button>
              ) : (
                <>
                  <button className="btn press" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); boardMenu([...selected], { x: r.left, y: r.top - 8 }); }}>Add to board</button>
                  <button className="btn press" onClick={() => trash([...selected])}>Move to Trash</button>
                </>
              )}
              <IconButton label="Clear selection" up onClick={() => setSelected(new Set())}><X size={18} color={c.onInk} strokeWidth={1.75} /></IconButton>
            </div>
          ) : null}
        </main>
      </div>

      <DragOverlay dropAnimation={landing || over?.startsWith('board:') ? null : { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }}>
        {active ? <DragCard item={active.item} width={active.width} velocity={velocity} /> : null}
      </DragOverlay>
      {ghost ? <Ghost {...ghost} done={() => setGhost(null)} /> : null}

      {menu ? <Menu at={menu.at} items={menu.items} width={menu.width} onClose={() => setMenu(null)} /> : null}
      {adding ? <AddPopover at={adding} onClose={() => setAdding(null)} landed={landed} /> : null}
      {newBoard ? <BoardDialog rename={newBoard.rename} onClose={() => setNewBoard(null)} onDone={(id) => {
        if (newBoard.thenAdd.length) addTo(id, newBoard.thenAdd);
        else if (!newBoard.rename) go({ kind: 'board', id });
      }} /> : null}
      {confirm ? (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)} actions={<>
          <button className="btn btn-quiet press" onClick={() => setConfirm(null)}>Cancel</button>
          <button className="btn btn-danger press" style={{ background: c.sunken }} onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.action}</button>
        </>}><span style={{ color: c.textSecondary, fontSize: 14, lineHeight: '20px' }}>{confirm.body}</span></Dialog>
      ) : null}
      {joinLink ? <Join url={joinLink.url} code={joinLink.code} onClose={() => setJoinLink(null)} /> : null}
      <div className="dropzone" data-on={dropOn} aria-hidden={!dropOn}><div><span className="title">Drop to save</span></div></div>
      <Toaster position="bottom-right" />
    </DndContext>
  );
}

function Sidebar({ view, go, boards, clipsWaiting, over, pairing, onNewBoard }: {
  view: View; go: (v: View) => void; boards: Board[]; clipsWaiting: boolean; over: string | null; pairing: ReturnType<typeof usePairing>; onNewBoard: () => void;
}) {
  const c = useColors();
  const paired = pairing.state === 'paired';
  return (
    <aside className="side" aria-label="Library">
      <div className="drag" data-tauri-drag-region />
      <div className="wordmark" data-tauri-drag-region>Stash</div>
      <nav className="rows">
        <button className="row press" aria-current={view.kind === 'all' ? 'page' : undefined} onClick={() => go({ kind: 'all' })}>All items</button>
        <button className="row press" aria-current={view.kind === 'clipboard' ? 'page' : undefined} onClick={() => go({ kind: 'clipboard' })}>
          Clipboard{clipsWaiting && view.kind !== 'clipboard' ? <span className="dot" style={{ background: c.accent }} aria-label="New clips" /> : null}
        </button>
        <div className="gap" />
        {boards.map((b) => <BoardRow key={b.id} board={b} current={view.kind === 'board' && view.id === b.id} over={over === `board:${b.id}`} go={go} />)}
        <button className="row press" onClick={onNewBoard}>New board</button>
      </nav>
      <div className="side-foot">
        <button className="sync" onClick={() => go({ kind: 'settings' })}>
          <span className="dot" style={{ background: paired ? (pairing.error ? c.danger : c.success) : c.textTertiary }} />
          <span className="label ellipsis">{paired ? syncLine(pairing) : 'On this Mac only'}</span>
        </button>
        <IconButton label="Trash" up pressed={view.kind === 'trash'} onClick={() => go({ kind: 'trash' })}><Trash2 size={18} color={view.kind === 'trash' ? c.textPrimary : c.textSecondary} strokeWidth={1.75} /></IconButton>
        <IconButton label="Settings" up pressed={view.kind === 'settings'} onClick={() => go({ kind: 'settings' })}><Cog size={18} color={view.kind === 'settings' ? c.textPrimary : c.textSecondary} strokeWidth={1.75} /></IconButton>
      </div>
    </aside>
  );
}

function BoardRow({ board, current, over, go }: { board: Board; current: boolean; over: boolean; go: (v: View) => void }) {
  const { setNodeRef } = useDroppable({ id: `board:${board.id}` });
  const cover = board.covers[0] ?? null;
  // The cover crossfades only when it changes after the row is on screen (the dropped card lands, 3.3).
  const first = useRef(cover);
  return (
    <button ref={setNodeRef} className="row press" aria-current={current ? 'page' : undefined} data-over={over} onClick={() => go({ kind: 'board', id: board.id })}>
      <span className="thumb" data-board-thumb={board.id}>
        {cover ? <img key={cover} className={cover !== first.current ? 'fresh' : undefined} src={shown({ media: cover } as Item).media ?? undefined} alt="" /> : null}
      </span>
      <span className="ellipsis">{board.name}</span>
    </button>
  );
}

/** Grid / list: the active segment is a copy of the toggle clipped to the chosen half (3.7). */
function ViewToggle({ mode, setMode }: { mode: 'grid' | 'list'; setMode: (m: 'grid' | 'list') => void }) {
  const c = useColors();
  return (
    <div className="seg" role="radiogroup" aria-label="View">
      <button role="radio" aria-checked={mode === 'grid'} aria-label="Grid" onClick={() => setMode('grid')}><LayoutGrid size={16} color={c.textSecondary} strokeWidth={1.75} /></button>
      <button role="radio" aria-checked={mode === 'list'} aria-label="List" onClick={() => setMode('list')}><List size={16} color={c.textSecondary} strokeWidth={1.75} /></button>
      <div className="on" aria-hidden style={{ clipPath: mode === 'grid' ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)' }}>
        <span><LayoutGrid size={16} color={c.textPrimary} strokeWidth={1.75} /></span>
        <span><List size={16} color={c.textPrimary} strokeWidth={1.75} /></span>
      </div>
    </div>
  );
}

/** D06: the left filter column while searching. Colour waits for palette extraction. */
function FilterColumn({ filters, setFilters }: { filters: AllFilters; setFilters: (f: AllFilters) => void }) {
  const lib = useLive(allItems);
  const opts = useMemo(() => filterOptions(lib), [lib]);
  const tags = useMemo(() => topTags(lib, 10), [lib]);
  const group = (label: string, key: 'type' | 'source' | 'tag', options: { value: string; label: string }[]) => (
    <div className="fgroup" role="radiogroup" aria-label={label}>
      <span className="label">{label}</span>
      {[{ value: '', label: 'Any' }, ...options].map((o) => (
        <button key={o.value || 'any'} role="radio" aria-checked={(filters[key] ?? '') === o.value} className="fopt press" onClick={() => setFilters({ ...filters, [key]: o.value || undefined })}>
          <span className="ellipsis">{o.label}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="filters">
      {group('Type', 'type', opts.type)}
      {opts.source.length ? group('Source', 'source', opts.source.slice(0, 12)) : null}
      {tags.length ? group('Tags', 'tag', tags.map((t) => ({ value: t, label: `#${t}` }))) : null}
      <div className="fgroup" role="radiogroup" aria-label="Date">
        <span className="label">Date</span>
        {(['any', 'today', 'week', 'month'] as DateRange[]).map((d) => (
          <button key={d} role="radio" aria-checked={(filters.date ?? 'any') === d} className="fopt press" onClick={() => setFilters({ ...filters, date: d })}>
            {{ any: 'Any time', today: 'Today', week: 'This week', month: 'This month' }[d]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The lifted card (3.3): springs to 1.03 on pickup, and tilts with horizontal speed through a spring. */
function DragCard({ item, width, velocity }: { item: Item; width: number; velocity: React.RefObject<{ vx: number }> }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // drags still track 1:1, no tilt
    let raf = 0;
    const s = { scale: 1, vs: 0, tilt: 0, vt: 0 };
    const step = () => {
      const target = Math.max(-6, Math.min(6, 2 + velocity.current.vx * 0.02));
      velocity.current.vx *= 0.9; // speed decays while the pointer rests
      s.vs = (s.vs + (1.03 - s.scale) * 0.25) * 0.6; // spring-lift: a little bounce
      s.scale += s.vs;
      s.vt = (s.vt + (target - s.tilt) * 0.12) * 0.72;
      s.tilt += s.vt;
      if (ref.current) ref.current.style.transform = `scale(${s.scale}) rotate(${s.tilt}deg)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [velocity]);
  return <div ref={ref}><Lifted item={item} width={width} /></div>;
}

/** The dropped card flies into the board row's thumbnail: 300ms ease-in-out, shrinking and fading (3.3). */
function Ghost({ item, width, from, to, done }: { item: Item; width: number; from: DOMRect; to: DOMRect; done: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const a = ref.current!.animate(
      [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(${to.width / from.width})`, opacity: 0 }],
      { duration: 300, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' },
    );
    a.onfinish = done;
    return () => a.cancel();
  }, []);
  return <div ref={ref} style={{ position: 'fixed', left: from.left, top: from.top, width: from.width, zIndex: 80, pointerEvents: 'none' }}><Lifted item={item} width={width} /></div>;
}

/** D12 Add: paste a link or write a note, or pick images. Grows from the Add button. */
function AddPopover({ at, onClose, landed }: { at: Anchor; onClose: () => void; landed: (ids: string[]) => void }) {
  const c = useColors();
  const [text, setText] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); };
  }, [onClose]);
  const link = /^https?:\/\/\S+$/i.test(text.trim());
  const save = () => {
    const t = text.trim();
    if (!t) return;
    let id: string | null = null;
    if (link) {
      id = saveText(t)?.id ?? null;
      if (!id) toast('Already saved');
    } else {
      // Typed here, it's a Note (A11b), not a copied Quote.
      const note: Item = { id: newId(), type: 'note', status: 'ready', url: null, title: null, text: t, author: null, handle: null, source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, readMin: null, tags: [], note: null, created: Date.now(), deleted: null };
      insertItem(note);
      id = note.id;
    }
    if (id) landed([id]);
    onClose();
  };
  return (
    <div ref={ref} className="pop" role="dialog" aria-label="Add to Stash" style={{ right: innerWidth - at.x, top: at.y, width: 380, padding: 16, transformOrigin: 'top right', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <span className="title" style={{ fontSize: 17, lineHeight: '22px' }}>Add to Stash</span>
      <textarea autoFocus className="field" rows={link || !text ? 1 : 4} placeholder="Paste a link or write a note" value={text}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (link || e.metaKey)) { e.preventDefault(); save(); } }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="btn btn-quiet press" style={{ padding: '0 8px' }} onClick={() => file.current?.click()}>Choose images…</button>
        <span className="spacer" />
        <button className="btn btn-primary press" disabled={!text.trim()} onClick={save}>{link ? 'Save link' : 'Save note'}</button>
      </div>
      <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={async (e) => {
        landed(await saveFiles([...(e.target.files ?? [])]));
        onClose();
      }} />
      <span className="label" style={{ color: c.textTertiary }}>Or drop files, links and text anywhere in the window.</span>
    </div>
  );
}

/** D14 new board (and rename). */
function BoardDialog({ rename, onClose, onDone }: { rename?: Board; onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState(rename?.name ?? '');
  const [description, setDescription] = useState(rename?.description ?? '');
  const ok = name.trim().length > 0;
  const submit = () => {
    if (!ok) return;
    if (rename) updateBoard(rename.id, { name, description: description.trim() || null });
    const id = rename?.id ?? createBoard(name, description.trim() || null);
    onClose();
    onDone(id);
  };
  return (
    <Dialog title={rename ? 'Rename board' : 'New board'} onClose={onClose} actions={<>
      <button className="btn btn-quiet press" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary press" disabled={!ok} onClick={submit}>{rename ? 'Save' : 'Create'}</button>
    </>}>
      <input autoFocus className="field" placeholder="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
      <textarea className="field" rows={2} placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
    </Dialog>
  );
}
