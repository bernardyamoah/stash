// The desktop layout (copy/DESIGN.md Desktop, brief B): sidebar, top bar, masonry, detail panel,
// reader, search filters, drag to board, drop to save, menus, dialogs, Trash, settings. Drag to dock
// (stash.pen, Desktop, "Flow · Drag to dock" F11–F18; docs/drag-to-dock.md): the dock zone, a frame
// docking into the panel, and the panel's card lifted out into a frame.
// Web only: _layout.web.tsx renders it after the SQLite worker is ready.
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragMoveEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { Button } from '@ui-sdk/react/button';
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  ArrowUpDown, ArrowUpRight, Check, ChevronLeft, ChevronRight, ListFilter, CheckSquare, ChevronDown, Clipboard, Copy, Download, FolderMinus, FolderPlus, ImageUp, LayoutGrid, List, NotebookPen, PanelLeft,
  PanelRightOpen, Pencil, PictureInPicture2, Pin, PinOff, Plus, Puzzle, RotateCcw, Search, Settings as Cog, Smartphone, Trash2, X,
} from 'lucide-react-native';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FILTERS } from '../classify';
import {
  type Board, type Item, setBoardCover, addToBoard, allBoards, allItems, boardItems, createBoard, deleteBoard, getBoard, getItem, insertItem,
  newId, purgeItems, removeFromBoard, restoreItems, trashItems, trashedItems, updateBoard,
} from '../db';
import { type Filters, addRecent, filterOptions, find, topTags, useMeaning } from '../find/query';
import { why } from '../find/Closest';
import { plural, purgeExpired, tagLine } from '../organise/data';
import { describeSource, timeAgo } from '../sources';
import { onFiled, startSync, syncNow, usePairing } from '../sync';
import { themeChoice, useColors } from '../theme';
import { IlloBoard, IlloClipboard, IlloHome, IlloSearch, IlloTrash } from '../ui/Illo';
import { CommandDialog } from './Command';
import { FramesDemo } from './Demo';
import { type Anchor, DetailPanel } from './Detail';
import { AddDevice, Connect, DevicesPopover, HowDialog, SyncIcon, shouldWelcome, syncState } from './Devices';
import { GetApps } from './GetApps';
import { type CardHandlers, Lifted, ListView, Masonry, beforeLayoutChange, drag } from './Grid';
import { Reader } from './Reader';
import { Join, Settings, capturePrefs, setCapture, shotsOn } from './Settings';
import { DMG, UpdateButton } from './Update';
import { WhatsNewButton, WhatsNewDialog, WhatsNewPage, useInstalled, useShowPageOnce } from './WhatsNew';
import { markSeen as markSeenNow, releaseFor } from '../whatsnew/seen';
import type { Release } from '../whatsnew/notes';
import { css, tokens } from './styles';
import { type Clip, type Sort, backfillPosters, clipIds, clipItems, pref, saveClip, saveFiles, saveScreenshot, saveText, shown, sortItems, useLive } from './data';
import { allFrames, carry, float, frameAction, frameColors, startFrames, titleOf, trayFrames } from './frames';
import { type Dir, nextCard } from './nav';
import { hasQuiet, sendToQuiet } from './quiet';
import { type Dock, type DockState, dockState, roomFor, sample, velocity as speedAt } from './snap';
import { emitTo, invoke, listen, onFullscreen, openUrl, setWindowTheme, tauri } from './tauri';
import { MAX_FILE_BYTES, TOO_BIG, refreshXArticles } from '../save';
import { backfillThumbs } from '../thumb';
import { checkForUpdate } from '../update/store';
import { toast, Toaster } from './toast';
import type { TrayRow, TrayState } from './Tray';
import { Close, Confirm, Dialog, IconButton, Menu, type MenuEntry } from './ui';
import { ActivityView, InviteDialog, JoinDialog, PeopleDialog, ShareDialog, SharedControls, onInviteHandoff } from './Shared';
import { type SharedBoard, markSeen, onActivity, sharedBoards, sharedItems, sharedMedia, unread } from '../sync/shared';
import { askToNotify, notifyActivity } from './notify';
import { libraryUrl } from '../sync';
import { Bell, UserPlus, Users } from 'lucide-react-native';

type View = { kind: 'all' } | { kind: 'clipboard' } | { kind: 'board'; id: string } | { kind: 'trash' } | { kind: 'settings' } | { kind: 'apps' }
  | { kind: 'shared'; id: string } | { kind: 'activity' } | { kind: 'whatsnew' };
type DateRange = 'any' | 'today' | 'week' | 'month';
type AllFilters = Filters & { tag?: string; date?: DateRange };
const DAY = 86_400_000;
const SINCE: Record<DateRange, number> = { any: Infinity, today: DAY, week: 7 * DAY, month: 31 * DAY };
const STAGGER = [0, 40, 75, 105, 130];
/** The card menu's cover entry on a board: pin this card's picture as the board's, or let go of it. */
const coverEntry = (boardId: string, item: Item): MenuEntry => getBoard(boardId)?.cover === item.id
  ? { label: 'Use latest pictures', icon: PinOff, onSelect: () => { setBoardCover(boardId, null); toast('Board cover reset'); } }
  : { label: 'Set as board cover', icon: Pin, onSelect: () => { setBoardCover(boardId, item.id); toast('Board cover set'); } };

/** A card's media block in the grid (its thumbnail in the list): where its floating frame grows from. */
const mediaRect = (id: string) => {
  const card = document.querySelector(`[data-card="${CSS.escape(id)}"]`);
  return (card?.querySelector(':scope>div>div[tabindex]') ?? card?.querySelector('.lthumb') ?? card)?.getBoundingClientRect();
};
/** Runs `go` at the first quick frame from now (or after `max` frames): a re-flow can take a few
 *  frames to paint, and a slide that starts during them shows up already part way along. */
const quietFrame = (id: { current: number }, go: () => void, max = 8) => {
  let last = 0;
  let n = 0;
  const tick = (t: number) => {
    if (last && (t - last < 20 || ++n >= max)) return go();
    last = t;
    id.current = requestAnimationFrame(tick);
  };
  id.current = requestAnimationFrame(tick);
};
// Below this the sidebar floats over the content instead of pushing it (a phone-width browser).
const NARROW = '(max-width: 760px)';
const narrow = () => typeof matchMedia !== 'undefined' && matchMedia(NARROW).matches;
// Chrome E+ (picked 30 Nov 2026, measured from Synara): a 44 top bar across the window, a 256 sidebar under it,
// the content a block inset 3 from the window's edges. Hiding the sidebar slides it from x 256 to x 3.
const SIDE_SHIFT = 253; // 256 - 3
/** Boards opened last, newest first, as "board:id" or "shared:id" (the sidebar's Recent covers). */
const recentKeys = (): string[] => { try { return JSON.parse(pref.get('recentBoards', '[]')); } catch { return []; } };
/** When each board was last opened, by the same keys. */
const boardOpened = (): Record<string, number> => { try { return JSON.parse(pref.get('boardOpened', '{}')); } catch { return {}; } };

export function DesktopApp() {
  const c = useColors();
  const pairing = usePairing();
  const [view, setView] = useState<View>({ kind: 'all' });
  const [query, setQuery] = useState('');
  // Search is a command dialog (⌘K, the panel's Search, the top bar's field).
  const [commanding, setCommanding] = useState(false);
  // The rail's Search button, when that's what opened the command dialog: it grows out of there. ⌘K leaves it null.
  const [commandFrom, setCommandFrom] = useState<DOMRect | null>(null);
  const [filters, setFilters] = useState<AllFilters>({});
  const [sort, setSort] = useState<Sort>(() => pref.get('sort', 'newest') as Sort);
  const [mode, setMode] = useState<'grid' | 'list'>(() => pref.get('view', 'grid') as 'grid' | 'list');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Select mode from the top bar (D18b): plain clicks toggle until Done, Esc or an empty selection after an action.
  const [picking, setPicking] = useState(false);
  // Keeps the same empty set, so opening a card doesn't hand every grid card new handlers.
  const clearSelection = useCallback(() => { setSelected((s) => (s.size ? new Set() : s)); setPicking(false); }, []);
  const selecting = picking || selected.size > 0;
  const anchorId = useRef<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  // Where a frame being carried stands against the panel's column: the dock zone (F11, F12).
  const [dockZone, setDockZone] = useState<DockState>('off');
  const [reading, setReading] = useState<Item | null>(null);
  const [menu, setMenu] = useState<{ at: Anchor; items: MenuEntry[]; width?: number; from?: 'sort' | 'filter' } | null>(null);
  const [adding, setAdding] = useState(false);
  const [newBoard, setNewBoard] = useState<{ thenAdd: string[]; rename?: Board } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; action: string; run: () => void } | null>(null);
  const [joinLink, setJoinLink] = useState<{ url?: string; code?: string } | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const [how, setHow] = useState(false);
  const [demo, setDemo] = useState(false);
  const [connecting, setConnecting] = useState<'welcome' | 'connect' | null>(null);
  const [entering, setEntering] = useState<Map<string, number>>(new Map());
  const [dropOn, setDropOn] = useState(false);
  const filtered = !!(filters.type || filters.source || filters.tag || (filters.date && filters.date !== 'any'));
  const searching = !!query.trim() || filtered;
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [clipsSeen, setClipsSeen] = useState(() => Number(pref.get('clipsSeen', '0')));
  // Sidebar toggle (motion-spec 1, 5): only transforms move. `open` is where it's heading; `laid` is the
  // layout the content panel has, changed once per toggle: at the start of a close (the panel takes
  // its wider size, held in place, then slides left) and at the end of an open (it slides right at
  // its wider size, then takes the narrower one). `fit` is the width its content has (narrow beside an
  // open sidebar), always the target. It changes first; the slide starts at the next quiet frame, so
  // the grid's re-flow (and, opening, the sidebar's paint while still off screen) never eats the
  // slide's first frames (WebKit starts the clock at the style change). Nothing moves when the slide
  // ends. A toggle mid-flight reverses from where it is, in one step.
  const [side, setSide] = useState(() => { const open = pref.get('side', '1') === '1' && !narrow(); return { open, laid: open, fit: open, moving: false }; });
  const sideNow = useRef(side);
  sideNow.current = side;
  const mainRef = useRef<HTMLElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const slide = useRef(0);
  // Apply a layout without animating the jump: the panel is already where the new layout puts it.
  const lay = (next: typeof side, held?: number) => {
    const el = mainRef.current!;
    el.style.transition = 'none';
    if (held) el.style.transform = `translateX(${held}px)`;
    flushSync(() => setSide(next));
    el.getBoundingClientRect();
    el.style.transition = '';
    el.style.transform = '';
  };
  const commitSide = useCallback(() => {
    clearTimeout(settle.current);
    cancelAnimationFrame(slide.current);
    // `fit` is always the target, so a slide that never started (rAF waits while hidden) lands too.
    const s = { ...sideNow.current, open: sideNow.current.fit };
    if (s.open && !s.laid) lay({ ...s, laid: true, moving: false });
    else if (s.moving) setSide({ ...s, moving: false });
  }, []);
  const toggleSide = (open: boolean) => {
    pref.set('side', open ? '1' : '0');
    clearTimeout(settle.current);
    cancelAnimationFrame(slide.current);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setSide({ open, laid: open, fit: open, moving: false });
    const s = sideNow.current;
    if (s.moving) setSide({ ...s, open, fit: open });
    else {
      // Opening narrows the content in place; closing takes the wider layout, held where it is.
      if (open) setSide({ ...s, fit: true, moving: true });
      else if (s.laid) lay({ ...s, laid: false, fit: false, moving: true }, SIDE_SHIFT);
      quietFrame(slide, () => setSide((x) => ({ ...x, open })));
    }
    // transitionend never comes for a hidden window or a cancelled transition; this settles it anyway.
    settle.current = setTimeout(commitSide, 420);
  };
  // Narrowing past NARROW closes it, without the slide and without changing the saved choice.
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia(NARROW);
    const on = () => { if (mq.matches && sideNow.current.open) setSide({ open: false, laid: false, fit: false, moving: false }); };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // Full screen hides the traffic lights, so the toggle moves to the window's edge (Mac only).
  const [full, setFull] = useState(false);
  useEffect(() => onFullscreen(setFull), []);
  const sideSettled = (e: React.TransitionEvent) => { if (e.target === mainRef.current && e.propertyName === 'transform') commitSide(); };

  // ── Data for the current view ──────────────────────────────────────────
  const boards = useLive(allBoards);
  const items = useLive((): Item[] => {
    if (view.kind === 'trash') return trashedItems();
    if (view.kind === 'settings' || view.kind === 'apps' || view.kind === 'activity' || view.kind === 'whatsnew') return [];
    // A shared board's saves: who added each, pictures loaded with the member key (Shared.tsx).
    if (view.kind === 'shared') return sortItems(sharedItems(view.id).map((i) => ({ ...i, media: sharedMedia(i.media), file: sharedMedia(i.file) })), sort);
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
  // Search B (stash.pen "Mac · B on chrome E"): the three closest in meaning lead, the rest follow in the grid.
  const { ranked, loading: finding } = useMeaning(searching ? query : '', filters, searching ? items : null);
  const library = useLive(allItems);
  // The accent dot: clips saved since Clipboard was last opened.
  // The rail's All items shows the four newest pictures, live.
  const covers = useMemo(() => library.filter((i) => i.media && i.status === 'ready').slice(0, 4).map((i) => shown(i).media!), [library]);
  const clipsWaiting = useMemo(() => {
    const ids = new Set(clipIds().slice(0, 20));
    return library.some((i) => ids.has(i.id) && i.created > clipsSeen);
  }, [library, clipsSeen]);
  const board = view.kind === 'board' ? boards.find((b) => b.id === view.id) ?? null : null;
  const shared = useLive(sharedBoards);
  const sharedB = view.kind === 'shared' ? shared.find((b) => b.id === view.id) ?? null : null;
  const unreadN = useLive(unread);
  const [inviting, setInviting] = useState<SharedBoard | null>(null);
  const [peopleOf, setPeopleOf] = useState<SharedBoard | null>(null);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);
  // What's new: the Mac's dialog (from the rail button or About), the web's page (once after an update, or from About).
  const installed = useInstalled();
  const [whatsNew, setWhatsNew] = useState<Release | null>(null);
  const pageOnce = useShowPageOnce(installed);
  useEffect(() => { if (pageOnce) { markSeenNow(pageOnce.version); setView({ kind: 'whatsnew' }); } }, [pageOnce]);
  const openWhatsNew = () => { const r = installed && releaseFor(installed); if (!r) return; if (tauri) setWhatsNew(r); else go({ kind: 'whatsnew' }); };
  const [joining, setJoining] = useState<{ base: string; code: string } | null>(() => {
    // /app?join=<code> (the site's /j/<code> page sends people here), or ?u=<base>&join=<code>.
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    const code = q?.get('join');
    // Read once: a reload mustn't ask again.
    if (code) history.replaceState(null, '', location.pathname);
    return code ? { base: q!.get('u') ?? libraryUrl(), code } : null;
  });
  useEffect(() => onInviteHandoff(setInviting), []);
  // System notifications; the Mac asks for permission once at launch, a browser from the bell (it needs a click).
  useEffect(() => { if (tauri) void askToNotify(); return onActivity((a) => void notifyActivity(a)); }, []);
  // Saves that arrived since the last visit keep their dot while the board is open; leaving marks them seen.
  useEffect(() => { if (view.kind === 'shared') { const id = view.id; return () => markSeen(id); } }, [view]);
  // The sidebar's vibrancy follows the window's appearance, so the window follows Stash's theme.
  useEffect(() => { setWindowTheme(themeChoice()); }, [c]);

  useEffect(() => { purgeExpired(); void refreshXArticles(); void backfillPosters().then(() => backfillThumbs()); return startSync(); }, []);
  useEffect(() => onFiled((f) => toast(f.length === 1 ? `Filed in ${f[0].boardName}${tagLine(f[0].itemId)}` : `Filed ${plural(f.length, 'save')}`, {
    action: { label: 'Undo', onClick: () => f.forEach((x) => removeFromBoard(x.boardId, [x.itemId])) },
  })), []);
  useEffect(() => { if (shouldWelcome(pairing, library.length === 0)) setConnecting('welcome'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { invoke('set_capture', capturePrefs()); invoke('set_screenshots', { on: shotsOn() }); }, []);
  // Mac only: the swap-in-place install is macOS's. Stash lives in the menu bar for days, so it asks
  // hourly; checkForUpdate itself goes to GitHub at most every 6 hours.
  useEffect(() => {
    if (!tauri || !/Mac/.test(navigator.userAgent)) return;
    let t: ReturnType<typeof setInterval> | undefined;
    tauri.app.getVersion().then((v) => {
      void checkForUpdate(DMG, v);
      t = setInterval(() => void checkForUpdate(DMG, v), 3600_000);
    }, () => {});
    return () => clearInterval(t);
  }, []);

  // ── Navigation, panel, selection ────────────────────────────────────────
  // Back and forward through the places visited (E+): a plain list and a pointer, like a browser.
  const hist = useRef<{ list: View[]; at: number }>({ list: [{ kind: 'all' }], at: 0 });
  const go = useCallback((v: View, fromHistory = false) => {
    if (!fromHistory) {
      const h = hist.current;
      const cur = h.list[h.at];
      if (cur.kind !== v.kind || ('id' in cur ? cur.id : '') !== ('id' in v ? v.id : '')) { h.list = [...h.list.slice(0, h.at + 1), v].slice(-50); h.at = h.list.length - 1; }
    }
    setView(v);
    clearSelection();
    setQuery('');
    setFilters({});
    setPanelOpen(false);
    setReading(null);
    if (v.kind === 'clipboard') { const now = Date.now(); pref.set('clipsSeen', String(now)); setClipsSeen(now); }
    if (v.kind === 'board' || v.kind === 'shared') {
      const key = `${v.kind}:${v.id}`;
      pref.set('recentBoards', JSON.stringify([key, ...recentKeys().filter((k) => k !== key)].slice(0, 6)));
      pref.set('boardOpened', JSON.stringify({ ...boardOpened(), [key]: Date.now() }));
    }
  }, []);
  const canStep = (d: -1 | 1) => { const n = hist.current.at + d; return n >= 0 && n < hist.current.list.length; };
  const step = (d: -1 | 1) => { if (!canStep(d)) return; hist.current.at += d; go(hist.current.list[hist.current.at], true); };
  const showItem = useCallback((id: string) => { setOpenId(id); setInstant(false); setPanelOpen(true); }, []);
  const openItem = useCallback((item: Item) => {
    if (view.kind === 'shared') { if (item.url) void openUrl(item.url); return; } // shortcut: no detail panel for board saves yet
    if (view.kind === 'trash') {
      beforeLayoutChange([item.id]);
      restoreItems([item.id]);
      toast('Restored', { action: { label: 'Undo', onClick: () => { arrive([item.id]); trashItems([item.id]); } } });
      return;
    }
    clearSelection();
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

  // Cards coming back (Undo, Restore) enter at 0.95 scale over 200ms while the rest make room (3.6).
  const arrive = useCallback((ids: string[]) => {
    beforeLayoutChange();
    setEntering(new Map(ids.map((id) => [id, 0])));
    setTimeout(() => setEntering(new Map()), 400);
  }, []);
  /** Keyboard removals happen at once, with no motion. */
  const trash = useCallback((ids: string[], keyboard = false) => {
    if (!keyboard) beforeLayoutChange(ids);
    trashItems(ids);
    setPanelOpen((open) => (open && openId && ids.includes(openId) ? false : open));
    clearSelection();
    toast(ids.length === 1 ? 'Moved to Trash' : `${plural(ids.length, 'item')} moved to Trash`, { duration: 8000, action: { label: 'Undo', onClick: () => { arrive(ids); restoreItems(ids); } } });
  }, [openId, arrive]);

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

  // Floating frames (FRAMES.md): from the board on screen. The teaching demo (F10) shows on the first float.
  const teach = () => { if (pref.get('frames.demo', '') !== '1') { pref.set('frames.demo', '1'); setDemo(true); } };
  const floatItem = useCallback((item: Item, from?: DOMRect) => {
    float(item, view.kind === 'board' ? view.id : null, from);
    teach();
  }, [view]);

  // D13 card menu (right-click). With a selection, it acts on all of it.
  const cardMenu = useCallback((item: Item, at: { x: number; y: number }) => {
    const ids = selected.has(item.id) ? [...selected] : [item.id];
    if (view.kind === 'trash') {
      return setMenu({ at, items: [
        { label: 'Restore', icon: RotateCcw, onSelect: () => { beforeLayoutChange(ids); restoreItems(ids); } },
        { label: 'Delete forever', icon: Trash2, danger: true, onSelect: () => setConfirm({
          title: 'Delete forever?', body: `${plural(ids.length, 'item')} will be deleted for good. This can't be undone.`, action: 'Delete forever', run: () => { beforeLayoutChange(ids); purgeItems(ids); },
        }) },
      ] });
    }
    const one = ids.length === 1;
    const copyText = item.url ?? item.text;
    setMenu({ at, items: [
      ...(one ? [{ label: 'Open', icon: PanelRightOpen, onSelect: () => openItem(item) }] : []),
      ...(one && tauri && item.status === 'ready' ? [{ label: 'Float', icon: PictureInPicture2, hint: 'f', onSelect: () => floatItem(item, mediaRect(item.id)) }] : []),
      ...(one && item.url ? [{ label: 'Open original', icon: ArrowUpRight, onSelect: () => openUrl(item.url) }] : []),
      ...(one && copyText ? [{ label: item.url ? 'Copy link' : 'Copy', icon: Copy, onSelect: () => { navigator.clipboard.writeText(copyText).catch(() => {}); } }] : []),
      { label: one ? 'Add to board…' : `Add to board (${ids.length})…`, icon: FolderPlus, onSelect: () => boardMenu(ids, at) },
      ...(view.kind === 'board' && one && shown(item).media ? [coverEntry(view.id, item)] : []),
      ...(view.kind === 'board' ? [{ label: 'Remove from board', icon: FolderMinus, onSelect: () => removeFromBoard(view.id, ids) }] : []),
      ...(one ? [{ label: 'Select', icon: CheckSquare, onSelect: () => toggle(item, false) }] : []),
      'sep',
      { label: one ? 'Move to Trash' : `Move to Trash (${ids.length})`, icon: Trash2, danger: true, onSelect: () => trash(ids) },
    ] });
  }, [selected, view, openItem, boardMenu, trash, toggle, floatItem]);

  const handlers = useMemo<CardHandlers>(() => ({ open: openItem, toggle, menu: cardMenu, selecting }), [openItem, toggle, cardMenu, selecting]);

  // ── Keyboard: ⌘K focuses search; Esc closes at once (no motion on keyboard actions) ──
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.metaKey && (e.key === '[' || e.key === ']') && !typing) { e.preventDefault(); step(e.key === '[' ? -1 : 1); return; }
      if (e.metaKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setCommandFrom(null); setCommanding(true); return; }
      // Keys pressed in the command dialog still reach here; Esc there mustn't also close the panel behind it.
      if (commanding) return;
      if (e.metaKey && e.key.toLowerCase() === 'a' && !typing && view.kind !== 'settings' && view.kind !== 'apps') {
        e.preventDefault();
        setSelected(new Set(itemsRef.current.filter((i) => i.status === 'ready').map((i) => i.id)));
        return;
      }
      // A dialog or menu that took Esc marks it handled; it mustn't also close what's behind.
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (reading) return setReading(null);
        if (panelOpen) return closePanel(true);
        if (selected.size || picking) return clearSelection();
        if (query && !typing) setQuery('');
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && e.metaKey && !typing && view.kind !== 'trash') {
        const ids = selected.size ? [...selected] : panelOpen && openId ? [openId] : [];
        if (ids.length) trash(ids, true);
      }
      // F floats the selected card, or the open one. Keyboard, so it appears settled: no grow.
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing && tauri && view.kind !== 'trash' && !reading) {
        const id = selected.size === 1 ? [...selected][0] : !selected.size && panelOpen ? openId : null;
        const it = id ? getItem(id) : null;
        // From the open panel, the panel closes as the card floats out (F18); from a selection it stays.
        if (it?.status === 'ready') { e.preventDefault(); floatItem(it); if (!selected.size && panelOpen) closePanel(true); }
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [commanding, reading, panelOpen, selected, picking, view.kind, openId, closePanel, trash, clearSelection, floatItem]);

  // ── Arrow keys move a focus ring over the cards; Space opens the detail panel and Space again
  // closes it. With the panel open it follows the ring. The ring is a data attribute set on the
  // card directly, so moving it re-renders nothing. ──
  const ring = useRef<string | null>(null);
  useEffect(() => {
    const DIRS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    const mark = (id: string | null) => {
      document.querySelectorAll('[data-focus]').forEach((n) => n.removeAttribute('data-focus'));
      ring.current = id;
      const n = id ? document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`) : null;
      if (!n) return;
      n.setAttribute('data-focus', 'true');
      n.scrollIntoView({ block: 'nearest' });
      if (n.tabIndex >= 0) n.focus({ preventScroll: true }); // list rows take real focus
    };
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented || commanding || reading) return;
      const dir = DIRS[e.key];
      if (!dir && e.key !== ' ') return;
      // Only from the page itself or a card: never from a field, a button, a menu or a dialog.
      const a = document.activeElement;
      // The panel itself counts as the page: it takes focus on a click on its empty space and after D docks.
      if (a && a !== document.body && !(a instanceof HTMLElement && a.classList.contains('panel')) && !(a instanceof HTMLElement && a.closest('[data-card]') && !/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      const from = ring.current ?? (panelOpen ? openId : null);
      if (dir) {
        const cards = [...document.querySelectorAll<HTMLElement>('[data-card]')].map((n) => { const r = n.getBoundingClientRect(); return { id: n.dataset.card!, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
        if (!cards.length) return;
        e.preventDefault();
        const to = nextCard(cards, from, dir);
        if (!to) return;
        mark(to);
        if (panelOpen) showItem(to);
        return;
      }
      if (!from || view.kind === 'trash' || view.kind === 'shared') return; // Space would restore, or leave the app
      const item = getItem(from);
      if (!item || item.status !== 'ready') return;
      e.preventDefault();
      if (panelOpen && openId === from) closePanel(true);
      else { clearSelection(); showItem(from); }
    };
    const clear = () => mark(null);
    addEventListener('keydown', key);
    addEventListener('pointerdown', clear);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', clear); };
  }, [commanding, reading, panelOpen, openId, view.kind, showItem, closePanel, clearSelection]);

  // ── The shell: clipboard capture, the tray popover, stash:// links ────────
  const shell = useRef({ library, clipAt: 0 });
  shell.current.library = library;
  const sendTray = useCallback(() => {
    const { library: lib, clipAt } = shell.current;
    const capture = capturePrefs(); // read fresh: Settings changes it too
    const recent: TrayRow[] = lib.slice(0, 5).map((i) => ({
      id: i.id, title: titleOf(i), media: shown(i).media, source: describeSource(i.source, i.type).label, time: timeAgo(i.created),
    }));
    emitTo('tray', 'tray:state', { colors: c, capture, recent, clipAt, frames: trayFrames() } satisfies TrayState);
  }, [c]);
  useEffect(sendTray, [library, sendTray]);
  const sendTrayNow = useRef(sendTray);
  sendTrayNow.current = sendTray;
  useEffect(() => frameColors(c), [c]);
  // The views with the detail panel: a frame dragged over any other is offered no column, nor while
  // the reader, the command palette or a dialog covers it.
  const dockable = useRef(false);
  dockable.current = !['settings', 'apps', 'activity', 'whatsnew', 'shared', 'trash'].includes(view.kind) && !reading && !commanding;
  useEffect(() => startFrames({
    openItem: (id) => { invoke('show_main'); if (getItem(id)) showItem(id); },
    changed: () => sendTrayNow.current(),
    canDock: () => dockable.current && !document.querySelector('[role=dialog],[role=alertdialog],.scrim'),
    // Docked (F13): the panel shows the card, sliding in only for the Dock button; focus goes to it.
    dock: (id, how) => {
      setDockZone('off');
      if (!getItem(id)) return null;
      setOpenId(id);
      // shortcut: with reduced motion a drag dock shows the panel at once, not the spec's 150ms fade
      // (`instant` also serves Esc and D, which must not fade); add a separate flag if that's missed.
      setInstant(how !== 'click');
      setPanelOpen(true);
      const panel = document.querySelector<HTMLElement>('.panel');
      requestAnimationFrame(() => panel?.focus({ preventScroll: true }));
      return panel;
    },
    dockState: setDockZone,
  }), [showItem]);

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
          toast(`Saved: ${what}`, { action: { label: 'Undo', onClick: () => { beforeLayoutChange([id]); trashItems([id]); } } });
        }
      }),
      listen('tray:hello', sendTray),
      listen<{ on: boolean; linksOnly: boolean }>('tray:capture', (next) => { setCapture(next); sendTray(); rerender(); }),
      // Settings > Save new screenshots: the shell has copied a new screenshot into its media folder.
      listen<string>('screenshot', async (image) => {
        const id = await saveScreenshot(image);
        toast('Saved screenshot', { action: { label: 'Undo', onClick: () => { beforeLayoutChange([id]); trashItems([id]); } } });
      }),
      listen<string>('tray:open', (id) => { invoke('show_main'); if (getItem(id)) showItem(id); }),
      listen<string>('tray:search', (q) => { invoke('show_main'); setView({ kind: 'all' }); setQuery(q); addRecent(q); }),
      listen('tray:main', () => invoke('show_main')),
      listen<{ label: string; act: 'show' | 'hide' | 'close' | 'lock' }>('tray:frame', ({ label, act }) => frameAction(label, act)),
      listen<'show' | 'hide' | 'close' | 'unlock'>('tray:frames', allFrames),
    ];
    // Copies made while the page loaded: the shell holds them until now and sends them as `clip` events.
    invoke('pending_clips', capturePrefs());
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
    const take = async (dt: DataTransfer) => {
      const files = [...dt.files];
      if (files.length) {
        const ids = await saveFiles(files);
        if (ids.length < files.length) toast(files.some((f) => f.size > MAX_FILE_BYTES) ? TOO_BIG : 'Stash keeps images, videos, links and text', { error: !ids.length });
        return landed(ids);
      }
      const text = dt.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#')) || dt.getData('text/plain');
      if (!text.trim()) return;
      const saved = saveText(text);
      if (saved) landed([saved.id]);
      else toast('Already saved');
    };
    const drop = (e: DragEvent) => {
      if (!wanted(e)) return;
      e.preventDefault();
      depth = 0;
      setDropOn(false);
      take(e.dataTransfer!);
    };
    // ⌘V outside a field saves what's on the clipboard (D19 "Paste a link"). WebKit only sends
    // paste to a page with nothing editable focused when beforepaste is cancelled.
    const field = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
    const beforePaste = (e: Event) => { if (!field(e.target)) e.preventDefault(); };
    const paste = (e: ClipboardEvent) => {
      if (field(e.target) || !e.clipboardData) return;
      e.preventDefault();
      take(e.clipboardData);
    };
    addEventListener('dragenter', enter);
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    addEventListener('beforepaste', beforePaste);
    addEventListener('paste', paste);
    return () => {
      removeEventListener('dragenter', enter); removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', drop);
      removeEventListener('beforepaste', beforePaste); removeEventListener('paste', paste);
    };
  }, [landed]);

  // ── Drag a card onto a board (D04) ─────────────────────────────────────
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [active, setActive] = useState<{ item: Item; width: number } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [landing, setLanding] = useState(false); // dropped on a board: no fly-back, the Ghost flies in
  const velocity = useRef({ x: 0, t: 0, vx: 0 });
  const [ghost, setGhost] = useState<{ item: Item; width: number; from: DOMRect; to: DOMRect } | null>(null);
  // Carried past the window's edge, the card becomes its floating frame (F03); while that shows, the
  // lifted card hides. The pointer keeps reporting from outside the window while the button is down.
  const out = useRef<{ carry: ReturnType<typeof carry> | null; outside: boolean; hist: { x: number; y: number; t: number }[]; off: () => void } | null>(null);
  const [floated, setFloated] = useState(false);
  const onDragStart = (e: DragStartEvent) => {
    const d = e.active.data.current as { item: Item; width: number };
    setActive({ item: d.item, width: Math.min(d.width, 300) });
    velocity.current = { x: 0, t: performance.now(), vx: 0 };
    setMenu(null);
    if (!tauri || view.kind === 'trash') return;
    const at = e.activatorEvent as PointerEvent;
    const card = document.querySelector(`[data-card="${CSS.escape(d.item.id)}"]`)?.getBoundingClientRect();
    const grab = card ? { x: (at.clientX - card.left) / card.width, y: (at.clientY - card.top) / card.height } : { x: 0.5, y: 0.5 };
    const board = view.kind === 'board' ? view.id : null;
    const o: NonNullable<typeof out.current> = { carry: null, outside: false, hist: [], off: () => {} };
    const move = (ev: PointerEvent) => {
      const p = { x: ev.screenX, y: ev.screenY };
      o.outside = ev.clientX < 0 || ev.clientY < 0 || ev.clientX >= innerWidth || ev.clientY >= innerHeight;
      sample(o.hist, p.x, p.y, performance.now());
      if (o.outside && !o.carry) o.carry = carry(d.item, board, grab, p, setFloated);
      o.carry?.move(p, o.outside);
    };
    addEventListener('pointermove', move);
    o.off = () => removeEventListener('pointermove', move);
    out.current = o;
  };
  /** Ends a carry: true when the card was let go outside the window and stays floating. */
  const endCarry = (dropped: boolean) => {
    const o = out.current;
    out.current = null;
    setFloated(false);
    if (!o) return false;
    o.off();
    const kept = dropped && o.outside && !!o.carry;
    o.carry?.end(dropped && o.outside, speedAt(o.hist, performance.now()));
    if (kept) {
      // No fly home: the card left as its frame.
      setLanding(true);
      setTimeout(() => setLanding(false), 350);
      teach();
    }
    return kept;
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
    const kept = endCarry(true);
    const target = e.over ? String(e.over.id) : null;
    const lifted = active;
    setActive(null);
    setOver(null);
    if (kept || !lifted || !target?.startsWith('board:')) return;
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
  const title = view.kind === 'clipboard' ? 'Clipboard' : view.kind === 'trash' ? 'Trash' : view.kind === 'all' ? 'All items' : board?.name ?? sharedB?.name ?? null;
  // Same order as the data above: Trash, then search, then the view.
  const empty = view.kind === 'trash' ? <Empty key="trash" id="trash" art={<IlloTrash />} line="Nothing in Trash" />
    : searching ? (
      <Empty key="search" id="search" art={<IlloSearch />} line={query.trim() ? `Nothing matches “${query.trim()}”.` : 'Nothing matches these filters.'}
        action={filtered ? { label: 'Clear filters', onClick: () => setFilters({}) } : undefined} />
    ) : board ? (
      <Empty key="board" id="board" art={<IlloBoard />} line={`Nothing in ${board.name} yet.`} action={{ label: 'Add from All items', onClick: () => go({ kind: 'all' }) }} />
    ) : sharedB ? (
      <Empty key="shared" id="board" art={<IlloBoard />} line={`Nothing in ${sharedB.name} yet.`} action={{ label: 'Add from All items', onClick: () => go({ kind: 'all' }) }} />
    ) : view.kind === 'clipboard' ? (
      <Empty key="clipboard" id="clipboard" art={<IlloClipboard />} line="Copy a link or image and it shows up here."
        action={capturePrefs().on ? undefined : { label: 'Turn on clipboard capture', onClick: () => { setCapture({ ...capturePrefs(), on: true }); sendTray(); rerender(); } }} />
    ) : (
      <FirstRun key="all" pair={pairing.state === 'paired' ? { label: 'Add a device', onClick: () => setPairOpen(true) } : { label: 'Connect', onClick: () => setConnecting('connect') }} />
    );

  // E+ bar controls (picked 30 Nov 2026, after Synara's list headers): sort and filter are icon buttons whose
  // tooltip says the value; each opens a menu of choices under a heading. View is a pill track. There is no Select
  // button: ⌘-click and Shift-click pick, and the bar turns into the selection's actions.
  const sortLabel = sort === 'newest' ? 'Newest' : sort === 'oldest' ? 'Oldest' : 'Title';
  const sortMenu = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pick = (s: Sort) => () => { setSort(s); pref.set('sort', s); };
    setMenu({ at: { x: r.right, y: r.bottom + 6, alignRight: true }, width: 176, from: 'sort', items: [
      { heading: 'Sort by' },
      { label: 'Newest', icon: sort === 'newest' ? Check : undefined, onSelect: pick('newest') },
      { label: 'Oldest', icon: sort === 'oldest' ? Check : undefined, onSelect: pick('oldest') },
      { label: 'Title', icon: sort === 'title' ? Check : undefined, onSelect: pick('title') },
    ] });
  };
  const filterMenu = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const opts = filterOptions(library);
    const set = (k: 'type' | 'source', v?: string) => () => setFilters((f) => ({ ...f, [k]: v }));
    setMenu({ at: { x: r.right, y: r.bottom + 6, alignRight: true }, width: 192, from: 'filter', items: [
      { heading: 'Type' },
      { label: 'Any', icon: filters.type ? undefined : Check, onSelect: set('type') },
      ...opts.type.map((o) => ({ label: o.label, icon: filters.type === o.value ? Check : undefined, onSelect: set('type', o.value) })),
      'sep',
      { heading: 'Source' },
      { label: 'Any', icon: filters.source ? undefined : Check, onSelect: set('source') },
      ...opts.source.slice(0, 8).map((o) => ({ label: o.label, icon: filters.source === o.value ? Check : undefined, onSelect: set('source', o.value) })),
      ...(filtered ? ['sep' as const, { label: 'Clear filters', onSelect: () => setFilters({}) }] : []),
    ] });
  };
  const pickView = (m: 'grid' | 'list') => { setMode(m); pref.set('view', m); };
  const controls = items.length || filtered ? (
    <span className="lcs">
      <IconButton label={`Sort: ${sortLabel}`} onClick={sortMenu}><ArrowUpDown size={15} color={c.textSecondary} strokeWidth={1.5} /></IconButton>
      {view.kind === 'all' ? (
        <IconButton label={filtered ? 'Filter: on' : 'Filter'} onClick={filterMenu}>
          <ListFilter size={15} color={filtered ? c.accent : c.textSecondary} strokeWidth={1.5} />
          {filtered ? <span className="dot rail-dot" style={{ background: c.accent }} aria-hidden /> : null}
        </IconButton>
      ) : null}
      <SegmentedControl className="lc-view" aria-label="View" value={mode} onValueChange={(v) => v && pickView(v as 'grid' | 'list')}>
        <SegmentedControlIndicator />
        <SegmentedControlItem value="grid" aria-label="Grid"><LayoutGrid size={14} color={mode === 'grid' ? c.textPrimary : c.textTertiary} strokeWidth={1.5} /></SegmentedControlItem>
        <SegmentedControlItem value="list" aria-label="List"><List size={14} color={mode === 'list' ? c.textPrimary : c.textTertiary} strokeWidth={1.5} /></SegmentedControlItem>
      </SegmentedControl>
    </span>
  ) : null;


  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragMove={onDragMove} onDragOver={onDragOver} onDragEnd={onDragEnd}
      onDragCancel={() => { drag.endedAt = Date.now(); endCarry(false); setActive(null); setOver(null); }}>
      <style>{tokens(c) + css}</style>
      <div className="app" inert={!!connecting} data-side={side.open ? 'open' : 'closed'} data-laid={side.laid ? 'open' : 'closed'} data-fit={side.fit ? 'narrow' : 'wide'} data-moving={side.moving} data-shell={!!tauri} data-full={full} data-selecting={selecting} onPointerDown={(e) => {
        // A click outside the panel closes it (220ms); clicking another card swaps it instead.
        const t = e.target as HTMLElement;
        if (panelOpen && !t.closest('.panel,.dcard,.lrow,.pop,.lightbox,.selbar,[data-slot^=menu-],[data-slot^=dialog-],[data-slot^=alert-dialog-],[data-slot^=toast]')) closePanel();
        // Narrow: the floating sidebar closes on a click outside it (the toggle handles itself).
        if (side.open && narrow() && !t.closest('.side,.band .ibtn')) setSide({ open: false, laid: false, fit: false, moving: false });
      }}>
        {/* Chrome E's top bar: the traffic lights and the toggle, then the place's title, search in the middle, and
            sort, view, Select, Activity and Add at the end. Nothing in it moves when the sidebar hides but the toggle
            and the title. */}
        <div className="band" data-tauri-drag-region>
          <span className="band-lead" data-tauri-drag-region>
            {/* The toggle and the arrows stay just past the traffic lights, sidebar open or hidden (E+, after Synara). */}
            <span className="lead-cluster">
              <SidebarToggle open={side.open} onClick={() => toggleSide(!side.open)} />
              <IconButton label="Back" hint="mod+[" onClick={() => step(-1)}><ChevronLeft size={16} color={canStep(-1) ? c.textSecondary : c.textTertiary} strokeWidth={1.5} /></IconButton>
              <IconButton label="Forward" hint="mod+]" onClick={() => step(1)}><ChevronRight size={16} color={canStep(1) ? c.textSecondary : c.textTertiary} strokeWidth={1.5} /></IconButton>
            </span>
          </span>
          <div className="bar" data-tauri-drag-region>
            <span className="bar-title" data-tauri-drag-region>
              {selected.size ? (
                <>
                  <span className="bar-name tnum">{selected.size} selected</span>
                  <span className="label">Esc to clear</span>
                </>
              ) : query.trim() ? (
                <>
                  {query ? <span className="qchip">“{query}”<button aria-label="Clear search" onClick={() => setQuery('')}><X size={14} color={c.textSecondary} strokeWidth={2} /></button></span> : null}
                  <span className="label tnum">{plural(ranked ? ranked.closest.length + ranked.rest.length : items.length, 'result')}</span>
                </>
              ) : title ? (
                <>
                  <span className="bar-name ellipsis">{title}</span>
                  {items.length && view.kind !== 'trash' ? <span className="label tnum">{items.length}</span> : null}
                  {(['type', 'source'] as const).map((k) => (filters[k] ? (
                    <span key={k} className="qchip">{filters[k]}<button aria-label={`Clear ${k}`} onClick={() => setFilters((f) => ({ ...f, [k]: undefined }))}><X size={12} color={c.textSecondary} strokeWidth={2} /></button></span>
                  ) : null))}
                </>
              ) : null}
            </span>
            <button className="bar-search press" onClick={(e) => { setCommandFrom(e.currentTarget.getBoundingClientRect()); setCommanding(true); }}>
              <Search size={14} color={c.textTertiary} strokeWidth={1.75} /><span className="grow ellipsis">Search</span><span className="kbd">⌘K</span>
            </button>
            {selected.size ? (
            <span className="bar-end">
              {view.kind === 'trash' ? (
                <button className="btn press" onClick={() => { beforeLayoutChange([...selected]); restoreItems([...selected]); clearSelection(); }}><RotateCcw size={14} color={c.textSecondary} strokeWidth={1.5} />Restore</button>
              ) : (
                <>
                  <button className="btn press" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); boardMenu([...selected], { x: r.left, y: r.bottom + 6 }); }}><FolderPlus size={14} color={c.textSecondary} strokeWidth={1.5} />Add to board</button>
                  <button className="btn btn-danger press" onClick={() => trash([...selected])}><Trash2 size={14} color={c.danger} strokeWidth={1.5} />Move to Trash</button>
                </>
              )}
              <span className="bar-rule" aria-hidden />
              <IconButton label="Clear selection" hint="escape" onClick={clearSelection}><X size={16} color={c.textSecondary} strokeWidth={1.5} /></IconButton>
            </span>
            ) : (
            <span className="bar-end">
              {title && !query.trim() ? (
                <>
                  {sharedB ? <SharedControls board={sharedB} onPeople={() => setPeopleOf(sharedB)} onInvite={() => setInviting(sharedB)} /> : null}
                  {board && pairing.state === 'paired' ? (
                    <IconButton label="Invite" onClick={() => setSharing({ id: board.id, name: board.name })}><UserPlus size={16} color={c.textSecondary} strokeWidth={1.75} /></IconButton>
                  ) : null}
                </>
              ) : null}
              {controls}
              {view.kind === 'trash' && items.length && !query.trim() ? (
                <button className="btn btn-danger press" onClick={() => setConfirm({
                  title: 'Empty Trash?', body: `${plural(items.length, 'item')} will be deleted for good. This can't be undone.`, action: 'Empty Trash',
                  run: () => { beforeLayoutChange(items.map((i) => i.id)); purgeItems(items.map((i) => i.id)); },
                })}>Empty Trash</button>
              ) : board && !query.trim() ? (
                <IconButton label="Board options" onClick={async (e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const quiet = await hasQuiet();
                  setMenu({ at: { x: r.right, y: r.bottom + 6, alignRight: true }, items: [
                    { label: 'Rename', icon: Pencil, onSelect: () => setNewBoard({ thenAdd: [], rename: board }) },
                    ...(quiet ? [{ label: 'Send to Quiet', icon: NotebookPen, disabled: !board.count, onSelect: () => { void sendToQuiet(board); } }] : []),
                    'sep',
                    { label: 'Delete board', icon: Trash2, danger: true, onSelect: () => setConfirm({
                      title: `Delete ${board.name}?`, body: 'The board goes; its items stay in All items.', action: 'Delete board',
                      run: () => { deleteBoard(board.id); go({ kind: 'all' }); },
                    }) },
                  ] });
                }}><span style={{ fontSize: 18, lineHeight: '18px', color: c.textSecondary }}>···</span></IconButton>
              ) : null}
              <span className="bar-rule" aria-hidden />
              <IconButton label={unreadN ? 'Activity, new' : 'Activity'} pressed={view.kind === 'activity'} onClick={() => { void askToNotify(); go({ kind: 'activity' }); }}>
                <Bell size={16} color={view.kind === 'activity' ? c.textPrimary : c.textSecondary} strokeWidth={1.75} />
                {unreadN && view.kind !== 'activity' ? <span className="dot rail-dot" style={{ background: c.accent }} aria-hidden /> : null}
              </IconButton>
              <button className="btn btn-primary press bar-add" onClick={() => setAdding(true)}><Plus size={14} color={c.onInk} strokeWidth={2} />Add</button>
            </span>
            )}
          </div>
        </div>
        <Sidebar view={view} go={go} boards={boards} shared={shared} covers={covers} clipsWaiting={clipsWaiting} over={over} pairing={pairing} open={side.open}
          installed={installed} onWhatsNew={setWhatsNew}
          onNewBoard={() => setNewBoard({ thenAdd: [] })} onAdd={() => setPairOpen(true)} onConnect={() => setConnecting('connect')} />
        <main className="main" ref={mainRef} onTransitionEnd={sideSettled}>
          {view.kind === 'whatsnew' && installed ? <><div className="topgap" data-tauri-drag-region /><WhatsNewPage installed={installed} onBack={() => go({ kind: 'all' })} /></>
          : view.kind === 'settings' || view.kind === 'apps' || view.kind === 'activity' ? (
            <>
              <div className="topgap" data-tauri-drag-region />
              {view.kind === 'activity' ? <div className="scroll" style={{ flex: 1 }}><ActivityView openBoard={(id) => go({ kind: 'shared', id })} openJoin={(base, code) => setJoining({ base, code })} onShare={boards[0] ? () => setSharing({ id: boards[0].id, name: boards[0].name }) : undefined} /></div>
                : view.kind === 'apps' ? <GetApps onPair={() => (pairing.state === 'paired' ? setPairOpen(true) : setConnecting('connect'))} />
                : <Settings onTrash={() => go({ kind: 'trash' })} onPair={() => setPairOpen(true)} onConnect={() => setConnecting('connect')} onDemo={() => setDemo(true)} onWhatsNew={openWhatsNew} />}
            </>
          ) : (
            <>
              <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
                {query.trim() ? <FilterColumn filters={filters} setFilters={setFilters} /> : null}
                <div className="scroll" style={{ flex: 1 }}>
                  {/* The title, sort, view and Select live in the top bar; the card keeps a board's description and Trash's line. */}
                  {!searching && (board?.description || (items.length && view.kind === 'trash')) ? (
                    <div className="subhead">
                      {board?.description ? <span style={{ color: c.textSecondary }}>{board.description}</span> : null}
                      {items.length && view.kind === 'trash' ? (
                        <span className="label tnum">{`${plural(items.length, 'item')} · each goes 30 days after you trash it · click to restore`}</span>
                      ) : null}
                    </div>
                  ) : <div className="topgap" />}
                  {ranked ? (
                    <section className="closest">
                      <h3 className="label">Closest</h3>
                      <div className="closest-row">
                        {ranked.closest.map((i) => (
                          <button key={i.id} className="press" onClick={() => handlers.open(i)}>
                            <span className="pic">{shown(i).media ? <img src={shown(i).media!} alt="" /> : <span className="words">{i.title ?? i.text}</span>}</span>
                            {i.media ? <span className="why">{why(i)}</span> : null}
                          </button>
                        ))}
                      </div>
                      {ranked.rest.length ? <h3 className="label">Also matching</h3> : null}
                    </section>
                  ) : finding ? (
                    // Search B states: word matches show at once while three tiles hold Closest's place.
                    <section className="closest" aria-busy="true" aria-label="Finding the closest saves">
                      <h3 className="label">Closest</h3>
                      <div className="closest-row">{[0, 1, 2].map((k) => <span key={k} className="skel"><span className="pic" /><span className="bar" style={{ width: `${55 + k * 12}%` }} /></span>)}</div>
                      {items.length ? <h3 className="label">Also matching</h3> : null}
                    </section>
                  ) : null}
                  {(ranked ? ranked.rest : items).length === 0 ? (ranked || finding ? null : empty)
                    : mode === 'list' ? <ListView items={ranked ? ranked.rest : items} openId={panelOpen ? openId : null} selected={selected} handlers={handlers} />
                    : <Masonry items={ranked ? ranked.rest : items} openId={panelOpen ? openId : null} selected={selected} entering={entering} handlers={handlers} />}
                </div>
              </div>
            </>
          )}

          <div className="dock-zone" data-state={dockZone} aria-hidden />
          <DetailPanel id={openId} open={panelOpen} instant={instant} veil={dockZone === 'armed'} actions={{
            close: () => closePanel(),
            read: setReading,
            goBoard: (id) => go({ kind: 'board', id }),
            addToBoard: (ids, at) => boardMenu(ids, at),
            trash,
            // Floating from the panel closes it once the frame grows out (F18).
            float: tauri ? (item, from) => { floatItem(item, from); closePanel(); } : undefined,
            lift: tauri ? (item, grab, at) => {
              // Lifted out of the panel (F16): the card is a frame under the pointer, over the window
              // too, and the panel closes. Dropped back in the column, it's a cancel: the frame goes and
              // the panel shows the card again. Anywhere else, the frame stays where it's let go.
              // shortcut: no t-morph grow from the hero, the frame appears under the pointer, since
              // carry() can't grow yet; add the grow when it can.
              const c = carry(item, view.kind === 'board' ? view.id : null, grab, { x: at.screenX, y: at.screenY }, () => {});
              // shortcut: under reduced motion the panel still slides out here, not the spec's 150ms fade;
              // upgrade with a reduced-motion panel fade.
              closePanel();
              const m = mainRef.current!.getBoundingClientRect();
              // This page owns the pointer now, so it reads the zone itself, in its own coordinates.
              const d: Dock = { win: { x: 0, y: 0, w: innerWidth, h: innerHeight }, col: { x: m.right - 440, y: m.top, w: 440, h: m.height } };
              const room = roomFor(m.width);
              let zone: DockState = 'off';
              return {
                move: (e) => {
                  c.move({ x: e.screenX, y: e.screenY }, true);
                  const z = room ? dockState(zone, { x: e.clientX, y: e.clientY }, d) : 'off';
                  if (z !== zone) { zone = z; setDockZone(z); }
                },
                end: () => {
                  setDockZone('off');
                  const back = zone === 'armed';
                  // Let go still: it stays where it's dropped (a screen edge still snaps), never thrown.
                  c.end(!back, { x: 0, y: 0 });
                  if (back) { setOpenId(item.id); setInstant(true); setPanelOpen(true); } else teach();
                },
              };
            } : undefined,
            step: (d) => { const i = items.findIndex((x) => x.id === openId); const n = i < 0 ? null : items[i + d]; return n ? () => showItem(n.id) : null; },
          }} />
          {reading ? <Reader item={reading} onClose={() => setReading(null)} /> : null}
        </main>
      </div>

      <DragOverlay dropAnimation={landing || over?.startsWith('board:') ? null : { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }}>
        {active ? <div style={floated ? { opacity: 0 } : undefined}><DragCard item={active.item} width={active.width} velocity={velocity} /></div> : null}
      </DragOverlay>
      {ghost ? <Ghost {...ghost} done={() => setGhost(null)} /> : null}

      {menu ? <Menu at={menu.at} items={menu.items} width={menu.width} onClose={() => setMenu(null)} /> : null}
      {adding ? <AddDialog onClose={() => setAdding(false)} landed={landed} /> : null}
      <CommandDialog open={commanding} onOpenChange={setCommanding} initial={query} from={commandFrom} boards={boards}
        onSearch={(q, type) => { setQuery(q); addRecent(q); if (type) setFilters({ type }); if (view.kind !== 'all' && view.kind !== 'board') go({ kind: 'all' }); }}
        onOpen={showItem} onPlace={(kind) => go({ kind })} onBoard={(id) => go({ kind: 'board', id })}
        onAdd={() => setAdding(true)} onNewBoard={() => setNewBoard({ thenAdd: [] })} />
      {newBoard ? <BoardDialog rename={newBoard.rename} onClose={() => setNewBoard(null)} onDone={(id) => {
        if (newBoard.thenAdd.length) addTo(id, newBoard.thenAdd);
        else if (!newBoard.rename) go({ kind: 'board', id });
      }} /> : null}
      {confirm ? <Confirm title={confirm.title} body={confirm.body} action={confirm.action} onConfirm={confirm.run} onClose={() => setConfirm(null)} /> : null}
      {/* The dialogs read the live board, so people and the link update while they're open. */}
      {inviting ? <InviteDialog board={shared.find((b) => b.id === inviting.id) ?? inviting} onClose={() => setInviting(null)} /> : null}
      {peopleOf ? <PeopleDialog board={shared.find((b) => b.id === peopleOf.id) ?? peopleOf} onClose={() => setPeopleOf(null)} onGone={() => { setPeopleOf(null); go({ kind: 'all' }); }} /> : null}
      {sharing ? <ShareDialog boardId={sharing.id} boardName={sharing.name} onClose={() => setSharing(null)} onShared={(id) => { setSharing(null); go({ kind: 'shared', id }); }} /> : null}
      {whatsNew ? <WhatsNewDialog release={whatsNew} onClose={() => setWhatsNew(null)} /> : null}
      {joining ? <JoinDialog base={joining.base} code={joining.code} onClose={() => setJoining(null)} onJoined={(id) => { setJoining(null); go({ kind: 'shared', id }); }} /> : null}
      {joinLink ? <Join url={joinLink.url || undefined} code={joinLink.code} onClose={() => setJoinLink(null)} /> : null}
      {pairOpen && pairing.state === 'paired' ? <AddDevice onClose={() => setPairOpen(false)} onHow={() => setHow(true)} /> : null}
      {connecting ? <Connect closable={connecting === 'connect'} onClose={() => setConnecting(null)} onHow={() => setHow(true)} /> : null}
      {how ? <HowDialog onClose={() => setHow(false)} /> : null}
      {demo ? <FramesDemo onClose={() => setDemo(false)} /> : null}
      <div className="dropzone" data-on={dropOn} aria-hidden={!dropOn}><div><span className="title">Drop to save</span></div></div>
      <Toaster />
    </DndContext>
  );
}

/** Chrome E's sidebar (picked 30 Nov 2026; stash.pen "Chrome variants", E3 · Recent and list): All items (the four
 *  newest pictures), Clipboard and Trash as tiles; the two boards opened last as covers; every board as a row; then
 *  What's new, update, sync and Settings at the foot. Search, Add and Activity live in the top bar. */
function Sidebar({ view, go, boards, shared, covers, clipsWaiting, over, pairing, open, onNewBoard, onAdd, onConnect, installed, onWhatsNew }: {
  view: View; go: (v: View) => void; boards: Board[]; shared: SharedBoard[]; covers: string[]; clipsWaiting: boolean; over: string | null;
  pairing: ReturnType<typeof usePairing>; open: boolean; onNewBoard: () => void; onAdd: () => void; onConnect: () => void;
  installed: string | null; onWhatsNew: (r: Release) => void;
}) {
  const c = useColors();
  const at = (k: View['kind']) => view.kind === k;
  const icon = (on: boolean) => (on ? c.textPrimary : c.textSecondary);
  // The sync ring opens the devices popover (D20); the gear opens Settings.
  const [devices, setDevices] = useState<DOMRect | null>(null);
  const [busy, setBusy] = useState(false);
  const sync = syncState(pairing, busy);
  const syncNowHere = () => { setBusy(true); syncNow().finally(() => setBusy(false)); };
  // Recent shows once there are enough boards that a list needs a shortcut, and two of them have been opened.
  const recent = boards.length + shared.length < 4 ? [] : recentKeys().flatMap((k) => {
    const [kind, id] = k.split(':') as ['board' | 'shared', string];
    const b = kind === 'board' ? boards.find((x) => x.id === id) : shared.find((x) => x.id === id);
    if (!b) return [];
    const cover = kind === 'board' ? (b.covers[0] ? shown({ media: b.covers[0] } as Item).media : null) : sharedMedia(b.covers[0] ?? null);
    return [{ kind, id, name: b.name, cover }];
  }).slice(0, 2);
  // Folding sections (E+, after Synara): Recent and Boards fold; boards not opened for 30 days sit in Earlier, folded.
  const [fold, setFold] = useState<Record<string, boolean>>(() => { try { return JSON.parse(pref.get('fold', '{"earlier":true}')); } catch { return { earlier: true }; } });
  const flip = (k: string) => setFold((f) => { const n = { ...f, [k]: !f[k] }; pref.set('fold', JSON.stringify(n)); return n; });
  const opened = boardOpened();
  const stale = (key: string, created: number) => Date.now() - Math.max(opened[key] ?? 0, created) > 30 * 86_400_000;
  const head = (k: string, label: string, end?: ReactNode) => (
    <span className="side-label side-head">
      <button className="fold press" aria-expanded={!fold[k]} onClick={() => flip(k)}>
        {label}{fold[k] ? <ChevronRight size={12} color={c.textTertiary} strokeWidth={1.5} /> : <ChevronDown size={12} color={c.textTertiary} strokeWidth={1.5} />}
      </button>
      {end}
    </span>
  );
  const sharedRow = (b: SharedBoard) => (
    <button key={b.id} className="row press" aria-current={view.kind === 'shared' && view.id === b.id ? 'page' : undefined} onClick={() => go({ kind: 'shared', id: b.id })}>
      <span className="thumb">{b.covers[0] && sharedMedia(b.covers[0]) ? <img src={sharedMedia(b.covers[0])!} alt="" /> : null}</span>
      <span className="ellipsis sb-grow">{b.name}</span>
      {b.fresh ? <span className="label tnum strong">{b.fresh}</span> : <Users14 />}
    </button>
  );
  const boardRow = (b: Board) => <BoardRow key={b.id} board={b} current={view.kind === 'board' && view.id === b.id} over={over === `board:${b.id}`} go={go} />;
  // A board that's open, or that has a card over it, never hides in Earlier.
  const isOld = (b: Board) => stale(`board:${b.id}`, b.created) && !(view.kind === 'board' && view.id === b.id) && over !== `board:${b.id}`;
  const fresh = boards.filter((b) => !isOld(b));
  const old = boards.filter(isOld);
  return (
    <>
      <div className="side-clip">
        <aside className="side" aria-label="Sidebar" inert={!open}>
          <nav className="tiles" aria-label="Places">
            <IconButton label="All items" pressed={at('all')} onClick={() => go({ kind: 'all' })}>
              <span className="mosaic" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i}>{covers[i] ? <img src={covers[i]} alt="" /> : null}</span>)}</span>
            </IconButton>
            <IconButton label="Clipboard" pressed={at('clipboard')} onClick={() => go({ kind: 'clipboard' })}>
              <Clipboard size={18} color={icon(at('clipboard'))} strokeWidth={1.75} />
              {clipsWaiting && !at('clipboard') ? <span className="dot rail-dot" style={{ background: c.accent }} aria-label="New clips" /> : null}
            </IconButton>
            <IconButton label="Trash" pressed={at('trash')} onClick={() => go({ kind: 'trash' })}><Trash2 size={18} color={icon(at('trash'))} strokeWidth={1.75} /></IconButton>
          </nav>
          <nav className="rows" aria-label="Boards">
            {recent.length === 2 ? (
              <>
                {head('recent', 'Recent')}
                {fold.recent ? null : (
                  <div className="recent">
                    {recent.map((r) => (
                      <button key={r.kind + r.id} className="rtile press" aria-current={view.kind === r.kind && view.id === r.id ? 'page' : undefined} onClick={() => go({ kind: r.kind, id: r.id })}>
                        <span className="rcover">{r.cover ? <img src={r.cover} alt="" /> : null}</span>
                        <span className="ellipsis">{r.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : null}
            {head('boards', 'Boards', <IconButton label="New board" onClick={onNewBoard}><Plus size={14} color={c.textSecondary} strokeWidth={1.5} /></IconButton>)}
            {fold.boards ? null : (
              <>
                {shared.map(sharedRow)}
                {fresh.map(boardRow)}
                {old.length ? (
                  <>
                    {head('earlier', 'Earlier')}
                    {fold.earlier ? null : old.map(boardRow)}
                  </>
                ) : null}
              </>
            )}
          </nav>
          <div className="side-foot">
            {tauri ? null : (
              <IconButton side="top" label="Get the apps" pressed={at('apps')} onClick={() => go({ kind: 'apps' })}><Download size={18} color={icon(at('apps'))} strokeWidth={1.75} /></IconButton>
            )}
            {tauri && installed ? <WhatsNewButton installed={installed} onOpen={onWhatsNew} /> : null}
            <UpdateButton />
            <span data-devices-trigger style={{ display: 'contents' }}>
              <IconButton side="top" label={sync.value ? `${sync.label}, ${sync.value}` : sync.label} pressed={!!devices} onClick={(e) => setDevices(devices ? null : e.currentTarget.getBoundingClientRect())}>
                <SyncIcon kind={sync.kind} />
              </IconButton>
            </span>
            <IconButton side="top" label="Settings" pressed={at('settings')} onClick={() => go({ kind: 'settings' })}><Cog size={18} color={icon(at('settings'))} strokeWidth={1.75} /></IconButton>
          </div>
        </aside>
      </div>
      {devices ? (
        <DevicesPopover anchor={devices} pairing={pairing} busy={busy} onClose={() => setDevices(null)} onSync={syncNowHere}
          onAdd={() => { setDevices(null); onAdd(); }} onConnect={() => { setDevices(null); onConnect(); }} />
      ) : null}
    </>
  );
}


/** A shared board's panel row ends in the people icon until something new arrives (then the count). */
function Users14() {
  const c = useColors();
  return <Users size={14} color={c.textTertiary} strokeWidth={1.75} />;
}

/** The sidebar's toggle, at the top bar's start: at the sidebar's edge when open, past the traffic lights when hidden. */
function SidebarToggle({ open, onClick }: { open: boolean; onClick: () => void }) {
  const c = useColors();
  return <IconButton label={open ? 'Hide sidebar' : 'Show sidebar'} onClick={onClick}><PanelLeft size={16} color={c.textSecondary} strokeWidth={1.75} /></IconButton>;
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

/** Empty states (brief: a spot illustration, one line, an action). The illustration rises 8px over
 *  300ms the first time each one shows, never again (motion-spec 2.7; FirstRise on the phone). */
function Empty({ id, art, line, action, children }: {
  id: string; art: ReactNode; line: ReactNode; action?: { label: string; onClick: () => void }; children?: ReactNode;
}) {
  const [first] = useState(() => pref.get(`seen.${id}`, '') !== '1');
  useEffect(() => { if (first) pref.set(`seen.${id}`, '1'); }, [first, id]);
  return (
    <div className="empty">
      <div className="illo" data-first={first}>{art}</div>
      {typeof line === 'string' ? <span className="empty-line">{line}</span> : line}
      {action ? <button className="btn btn-sunken press" onClick={action.onClick}>{action.label}</button> : null}
      {children}
    </div>
  );
}

/** D19 first run: the empty library and its four ways in. The extension has no store page yet, so no Get it. */
function FirstRun({ pair }: { pair: { label: string; onClick: () => void } }) {
  const c = useColors();
  const ways = [
    { icon: Clipboard, label: 'Paste a link', hint: '⌘V anywhere in Stash' },
    { icon: ImageUp, label: 'Drop images or files', hint: 'Onto this window' },
    { icon: Puzzle, label: 'Add the browser extension', hint: 'Right-click any image to save it' },
    { icon: Smartphone, label: 'Pair your phone', hint: 'Share from any app into Stash', action: pair },
  ];
  return (
    <Empty id="home" art={<IlloHome />} line={
      <div className="empty-text">
        <span className="title">Nothing saved yet</span>
        <span className="hint">Four ways in. Use whichever is closest.</span>
      </div>
    }>
      <div className="ways">
        {ways.map((w) => (
          <div key={w.label} className="way">
            <w.icon size={16} color={c.textSecondary} strokeWidth={1.75} />
            <span className="grow"><span className="strong ellipsis">{w.label}</span><span className="label ellipsis">{w.hint}</span></span>
            {w.action ? <button className="btn btn-line press" onClick={w.action.onClick}>{w.action.label}</button> : null}
          </div>
        ))}
      </div>
    </Empty>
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
/** Add to Stash (D10), a dialog: paste a link or write a note, or pick images. */
function AddDialog({ onClose, landed }: { onClose: () => void; landed: (ids: string[]) => void }) {
  const c = useColors();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const link = /^https?:\/\/\S+$/i.test(text.trim());
  const save = () => {
    const t = text.trim();
    if (!t || !open) return;
    let id: string | null = null;
    if (link) {
      id = saveText(t)?.id ?? null;
      if (!id) toast('Already saved');
    } else {
      // Typed here, it's a Note (A11b), not a copied Quote.
      const note: Item = { id: newId(), type: 'note', status: 'ready', url: null, title: null, text: t, author: null, handle: null, source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null, readMin: null, tags: [], note: null, created: Date.now(), deleted: null };
      insertItem(note);
      id = note.id;
    }
    if (id) landed([id]);
    setOpen(false);
  };
  return (
    <Dialog title="Add to Stash" open={open} onClose={onClose} actions={<>
      <Button onClick={() => file.current?.click()}>Choose images…</Button>
      <span className="spacer" />
      <Button data-variant="solid" disabled={!text.trim()} onClick={save}>{link ? 'Save link' : 'Save note'}</Button>
    </>}>
      <textarea autoFocus className="field" rows={link || !text ? 1 : 4} placeholder="Paste a link or write a note" value={text}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (link || e.metaKey)) { e.preventDefault(); save(); } }} />
      <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={async (e) => {
        const picked = [...(e.target.files ?? [])];
        const ids = await saveFiles(picked);
        if (picked.some((f) => f.size > MAX_FILE_BYTES)) toast(TOO_BIG, { error: !ids.length });
        landed(ids);
        setOpen(false);
      }} />
      <span className="label" style={{ color: c.textTertiary }}>Or drop files, links and text anywhere in the window.</span>
    </Dialog>
  );
}

/** D14 new board (and rename). */
function BoardDialog({ rename, onClose, onDone }: { rename?: Board; onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState(rename?.name ?? '');
  const [description, setDescription] = useState(rename?.description ?? '');
  const [open, setOpen] = useState(true);
  const ok = name.trim().length > 0;
  const submit = () => {
    if (!ok || !open) return;
    if (rename) updateBoard(rename.id, { name, description: description.trim() || null });
    const id = rename?.id ?? createBoard(name, description.trim() || null);
    setOpen(false);
    onDone(id);
  };
  return (
    <Dialog title={rename ? 'Rename board' : 'New board'} open={open} onClose={onClose} actions={<>
      <Close>Cancel</Close>
      <Button data-variant="solid" disabled={!ok} onClick={submit}>{rename ? 'Save' : 'Create'}</Button>
    </>}>
      <input autoFocus className="field" placeholder="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
      <textarea className="field" rows={2} placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
    </Dialog>
  );
}
