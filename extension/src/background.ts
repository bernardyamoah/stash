// Service worker: every save runs here so it finishes even after the popup closes.
// Toolbar (popup or toast), right-click items, the Alt+Shift+S shortcut, pairing, board and
// note edits, and the offline queue. API: stash/worker/API.md.
import { api, type Conn, statusOf } from './lib/api.ts';
import { cleanCode, formatCode } from './lib/code.ts';
import { amendSave, drain, enqueue, type Op, type Outcome, outcomeOf, type Pending, without } from './lib/queue.ts';
import { getDevice, getSettings, setSettings } from './lib/store.ts';
import type {
  Board, BoardsResult, Device, Edit, Glance, Item, MenuKind, Msg, PairResult, SaveBody, SaveHint, SaveRecord, ToastView,
} from './lib/types.ts';
import { blockReason, hostOf, libraryOrigin } from './lib/url.ts';

type SaveResponse = { status: 'saved' | 'duplicate'; item: Item };
type Contexts = [chrome.contextMenus.ContextType, ...chrome.contextMenus.ContextType[]];

const MENUS: Record<MenuKind, { title: string; contexts: Contexts }> = {
  image: { title: 'Save image to Stash', contexts: ['image'] },
  selection: { title: 'Save selection to Stash', contexts: ['selection'] },
  link: { title: 'Save link to Stash', contexts: ['link'] },
  page: { title: 'Save page to Stash', contexts: ['page'] },
};

// ---- one writer at a time for session records and the queue (read-modify-write in storage)

let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

const recKey = (id: string) => `save:${id}`;

async function getRec(id: string): Promise<SaveRecord | undefined> {
  return (await chrome.storage.session.get(recKey(id)))[recKey(id)] as SaveRecord | undefined;
}

async function putRec(rec: SaveRecord): Promise<SaveRecord> {
  await locked(() => chrome.storage.session.set({ [recKey(rec.id)]: rec }));
  void notify(rec);
  return rec;
}

async function patchRec(
  id: string,
  patch: Partial<SaveRecord> | ((r: SaveRecord) => Partial<SaveRecord>),
): Promise<SaveRecord | undefined> {
  const next = await locked(async () => {
    const r = await getRec(id);
    if (!r) return undefined;
    const n: SaveRecord = { ...r, ...(typeof patch === 'function' ? patch(r) : patch) };
    await chrome.storage.session.set({ [recKey(id)]: n });
    return n;
  });
  if (next) void notify(next); // outside the lock: notify may open the popup, which patches again
  return next;
}

async function getQueue(): Promise<Pending[]> {
  return ((await chrome.storage.local.get('queue')).queue as Pending[] | undefined) ?? [];
}

function editQueue(fn: (q: Pending[]) => Pending[]): Promise<Pending[]> {
  return locked(async () => {
    const q = fn(await getQueue());
    await chrome.storage.local.set({ queue: q });
    if (q.length) void chrome.alarms.create('flush', { periodInMinutes: 1 });
    else void chrome.alarms.clear('flush');
    return q;
  });
}

// ---- talking to the library

const conn = (d: Device): Conn => ({ baseUrl: d.baseUrl, key: d.key });

let draining = false;

async function call<T>(d: Device, method: string, path: string, body?: unknown): Promise<T> {
  try {
    const r = await api<T>(conn(d), method, path, body);
    if (!draining) void getQueue().then((q) => void (q.length && flush())); // it answers again: send what waited
    return r;
  } catch (e) {
    if (statusOf(e) === 401) await chrome.storage.local.remove('device'); // key revoked: pair again
    throw e;
  }
}

/** Every page of a `?since=` list (API.md: repeat until it comes back empty). */
async function pullAll<T>(d: Device, path: string, key: string, since: unknown = null) {
  const rows: T[] = [];
  let cursor = since;
  for (let i = 0; i < 40; i++) {
    const q = cursor != null ? `?since=${encodeURIComponent(String(cursor))}` : '';
    const r = await call<Record<string, unknown>>(d, 'GET', path + q);
    const page = (r[key] ?? r.items ?? []) as T[];
    if (!page.length) break;
    rows.push(...page);
    cursor = r.cursor;
  }
  return { rows, cursor };
}

async function sendOp(d: Device, p: Pending): Promise<Outcome> {
  try {
    const op = p.op;
    if (op.kind === 'items') await call(d, 'POST', '/v1/items', { items: op.items });
    else if (op.kind === 'boards') await call(d, 'POST', '/v1/boards', { boards: op.boards });
    else await landed(p.id, await call<SaveResponse>(d, 'POST', '/v1/save', op.body), true);
    return 'done';
  } catch (e) {
    const out = outcomeOf(statusOf(e));
    if (out === 'drop' && p.op.kind === 'save') await patchRec(p.id, { state: 'failed', error: (e as Error).message });
    return out;
  }
}

/** Sends now if it can, else queues it behind whatever already waits. */
async function sendOrQueue(op: Op): Promise<void> {
  const p: Pending = { id: crypto.randomUUID(), at: Date.now(), op };
  const d = await getDevice();
  if (d && !(await getQueue()).length && (await sendOp(d, p)) !== 'retry') return;
  await editQueue((q) => enqueue(q, p));
}

async function flush(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    // A save can queue its own follow-ups (note, boards) while draining, so go round again.
    for (let round = 0; round < 3; round++) {
      const d = await getDevice();
      const q = await getQueue();
      if (!d || !q.length) return;
      const { left, sent, dropped } = await drain(q, (p) => sendOp(d, p));
      const gone = new Set([...sent, ...dropped].map((p) => p.id));
      await editQueue((cur) => cur.filter((p) => !gone.has(p.id)));
      if (left.length) return; // still offline: the alarm tries again in a minute
    }
  } finally {
    draining = false;
  }
}

// ---- saving

const pageBody = (tab?: chrome.tabs.Tab): SaveBody => ({ url: tab?.url, title: tab?.title });

async function startSave(
  tab: chrome.tabs.Tab | undefined,
  body: SaveBody,
  opts: { toast: boolean; hint: SaveHint; thumb?: string },
): Promise<SaveRecord> {
  const s = await getSettings();
  const rec: SaveRecord = {
    id: crypto.randomUUID(),
    tabId: tab?.id ?? -1,
    at: Date.now(),
    toast: opts.toast,
    hint: opts.hint,
    state: 'saving',
    body,
    host: hostOf(body.pageUrl ?? body.url ?? tab?.url),
    thumb: opts.thumb,
    boards: [],
  };
  const blocked = blockReason(tab?.url, s.neverSave);
  if (blocked) return putRec({ ...rec, state: 'blocked', blocked });
  const target = body.imageUrl ?? body.url;
  if (target && !/^https?:\/\//i.test(target)) {
    return putRec({ ...rec, state: 'failed', error: body.imageUrl ? 'This image has no web address' : "This link can't be saved" });
  }
  const d = await getDevice(s);
  if (!d) return putRec({ ...rec, state: 'unpaired' });
  await putRec(rec);
  if (opts.hint === 'page' && !opts.thumb && rec.tabId >= 0) {
    void peekImage(rec.tabId).then((thumb) => void (thumb && patchRec(rec.id, { thumb })));
  }
  void run(rec, d);
  return rec;
}

async function run(rec: SaveRecord, d: Device): Promise<void> {
  try {
    await landed(rec.id, await call<SaveResponse>(d, 'POST', '/v1/save', rec.body));
  } catch (e) {
    const status = statusOf(e);
    if (status === 401) {
      await patchRec(rec.id, { state: 'unpaired' });
    } else if (outcomeOf(status) === 'retry') {
      const cur = await getRec(rec.id);
      if (cur?.undo) {
        await patchRec(rec.id, { state: 'removed' });
        return;
      }
      await editQueue((q) =>
        enqueue(q, { id: rec.id, at: rec.at, op: { kind: 'save', body: rec.body, note: cur?.extras?.note, tags: cur?.extras?.tags, boards: cur?.boards } }),
      );
      await patchRec(rec.id, { state: 'offline' });
    } else {
      await patchRec(rec.id, { state: 'failed', error: (e as Error).message });
    }
  }
}

/** The library has the item. Apply whatever was picked or typed while it was on its way. */
async function landed(id: string, r: SaveResponse, queued = false): Promise<void> {
  const state = r.status === 'duplicate' ? 'duplicate' : 'saved';
  // From this write on, edits from the popup go straight to the item.
  const rec = await patchRec(id, (x) => ({ state: x.undo && state === 'saved' ? 'removed' : state, item: r.item }));
  const op = queued ? (await getQueue()).find((p) => p.id === id)?.op : undefined;
  const extra = op?.kind === 'save' ? op : undefined;
  if (rec?.undo && state === 'saved') {
    await sendOrQueue({ kind: 'items', items: [{ ...r.item, deleted: Date.now(), updated: Date.now() }] });
    return;
  }
  const note = extra?.note ?? rec?.extras?.note;
  const tags = extra?.tags ?? rec?.extras?.tags;
  if (note !== undefined || tags) {
    const item: Item = { ...r.item, ...(note !== undefined && { note: note || null }), ...(tags && { tags }), updated: Date.now() };
    await patchRec(id, { item });
    await sendOrQueue({ kind: 'items', items: [item] });
  }
  const boards = [...new Set([...(rec?.boards ?? []), ...(extra?.boards ?? [])])];
  if (boards.length) await applyBoards(r.item.id, boards, true);
}

async function undo(id: string): Promise<void> {
  const rec = await getRec(id);
  if (!rec) return;
  if (rec.state === 'saving') {
    await patchRec(id, { undo: true });
  } else if (rec.state === 'offline') {
    await editQueue((q) => without(q, id));
    await patchRec(id, { state: 'removed' });
  } else if (rec.state === 'saved' && rec.item) {
    await patchRec(id, { state: 'removed' });
    await sendOrQueue({ kind: 'items', items: [{ ...rec.item, deleted: Date.now(), updated: Date.now() }] });
  }
}

async function edit(id: string, patch: Edit): Promise<void> {
  const rec = await getRec(id);
  if (!rec) return;
  if (rec.item) {
    const item: Item = { ...rec.item, ...patch, ...('note' in patch && { note: patch.note || null }), updated: Date.now() };
    await patchRec(id, { item });
    await sendOrQueue({ kind: 'items', items: [item] });
  } else if (rec.state === 'offline') {
    await editQueue((q) => amendSave(q, id, (op) => ({ ...op, ...patch })));
  } else {
    await patchRec(id, (r) => ({ extras: { ...r.extras, ...patch } }));
  }
}

// ---- boards

type BoardCache = { baseUrl: string; list: Board[] };

async function cachedBoards(d: Device | null): Promise<Board[]> {
  const { boards } = (await chrome.storage.local.get('boards')) as { boards?: BoardCache };
  return d && boards?.baseUrl === d.baseUrl ? boards.list : [];
}

async function saveBoards(d: Device, list: Board[]): Promise<void> {
  await chrome.storage.local.set({ boards: { baseUrl: d.baseUrl, list } satisfies BoardCache });
}

async function applyBoards(itemId: string, ids: string[], on: boolean): Promise<void> {
  const d = await getDevice();
  if (!d) return;
  const list = await cachedBoards(d);
  const changed: Board[] = [];
  for (const b of list) {
    if (!ids.includes(b.id) || b.items.includes(itemId) === on) continue;
    b.items = on ? [...b.items, itemId] : b.items.filter((x) => x !== itemId);
    b.updated = Date.now();
    changed.push(b);
  }
  if (!changed.length) return;
  await saveBoards(d, list);
  await sendOrQueue({ kind: 'boards', boards: changed });
}

async function toggleBoard(saveId: string, boardId: string, on: boolean): Promise<void> {
  const rec = await patchRec(saveId, (r) => ({
    boards: on ? [...new Set([...r.boards, boardId])] : r.boards.filter((x) => x !== boardId),
  }));
  if (!rec) return;
  if (rec.item) await applyBoards(rec.item.id, [boardId], on);
  else if (rec.state === 'offline') await editQueue((q) => amendSave(q, saveId, (op) => ({ ...op, boards: rec.boards })));
  // still saving: landed() applies rec.boards
}

async function newBoard(saveId: string, name: string): Promise<Board | null> {
  const d = await getDevice();
  if (!d) return null;
  const rec = await getRec(saveId);
  const now = Date.now();
  const board: Board = { id: crypto.randomUUID(), name, description: null, created: now, updated: now, deleted: null, items: [] };
  await saveBoards(d, [board, ...(await cachedBoards(d))]);
  await sendOrQueue({ kind: 'boards', boards: [board] });
  if (rec) await toggleBoard(saveId, board.id, true);
  return board;
}

/** Boards for the popup, most recently changed first, each with its latest item's picture. */
async function boardsAndCovers(): Promise<BoardsResult> {
  const d = await getDevice();
  if (!d) return { boards: [], covers: {} };
  let list = await cachedBoards(d);
  try {
    const byId = new Map(list.map((b) => [b.id, b]));
    for (const b of (await pullAll<Board>(d, '/v1/boards', 'boards')).rows) {
      const mine = byId.get(b.id);
      if (!mine || (b.updated ?? 0) >= (mine.updated ?? 0)) byId.set(b.id, b); // keep a newer local edit still queued
    }
    list = [...byId.values()];
    await saveBoards(d, list);
  } catch {
    // offline: the cached boards are good enough to pick from
  }
  const media = await syncCovers(d).catch(() => coverCache(d).then((c) => c.media));
  const live = list.filter((b) => !b.deleted).sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  const covers: Record<string, string> = {};
  for (const b of live) {
    for (let i = b.items.length - 1; i >= 0; i--) {
      const m = media[b.items[i]];
      if (m) {
        covers[b.id] = m;
        break;
      }
    }
  }
  return { boards: live, covers };
}

type CoverCache = { baseUrl: string; cursor: unknown; media: Record<string, string> };

async function coverCache(d: Device): Promise<CoverCache> {
  const { covers } = (await chrome.storage.local.get('covers')) as { covers?: CoverCache };
  return covers?.baseUrl === d.baseUrl ? covers : { baseUrl: d.baseUrl, cursor: null, media: {} };
}

// shortcut: board rows carry item ids, not pictures, so the popup keeps an id -> media map in sync
// through /v1/items?since; if libraries grow past a few thousand items, ask the Worker for covers.
async function syncCovers(d: Device): Promise<Record<string, string>> {
  const cache = await coverCache(d);
  const { rows, cursor } = await pullAll<Item>(d, '/v1/items', 'items', cache.cursor);
  for (const it of rows) {
    if (it.deleted || !it.media) delete cache.media[it.id];
    else cache.media[it.id] = it.media;
  }
  await chrome.storage.local.set({ covers: { ...cache, cursor } satisfies CoverCache });
  return cache.media;
}

// ---- pairing

/** Connected (E04 B): live saves and boards plus the four newest pictures. The full pull also seeds the cover cache. */
async function glanceAt(d: Device): Promise<Glance> {
  const [items, boards] = await Promise.all([pullAll<Item>(d, '/v1/items', 'items'), pullAll<Board>(d, '/v1/boards', 'boards')]);
  const live = items.rows.filter((it) => !it.deleted);
  const pictured = live.filter((it) => it.media).sort((a, b) => b.created - a.created);
  const media = Object.fromEntries(pictured.map((it) => [it.id, it.media as string]));
  await chrome.storage.local.set({ covers: { baseUrl: d.baseUrl, cursor: items.cursor, media } satisfies CoverCache });
  return { saves: live.length, boards: boards.rows.filter((b) => !b.deleted).length, recent: pictured.slice(0, 4).map((it) => it.media as string) };
}

function deviceName(): string {
  const ua = navigator.userAgent;
  const brands = ((navigator as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? []).map((b) => b.brand);
  const browser = brands.includes('Microsoft Edge') || /Edg\//.test(ua) ? 'Edge' : brands.includes('Brave') ? 'Brave' : /OPR\//.test(ua) ? 'Opera' : 'Chrome';
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'a computer';
  return `${browser} on ${os}`;
}

async function pair(code: string, linkBase?: string): Promise<PairResult> {
  const origin = linkBase ? libraryOrigin(linkBase) : null;
  if (origin) await setSettings({ baseUrl: origin }); // a pasted pairing link names its library
  const s = await getSettings();
  const name = deviceName();
  try {
    const r = await api<{ deviceKey: string; deviceId: string }>({ baseUrl: s.baseUrl, key: null }, 'POST', '/v1/pair/claim', {
      code: formatCode(cleanCode(code)),
      deviceName: name,
      kind: 'extension',
    });
    await chrome.storage.local.set({ device: { key: r.deviceKey, id: r.deviceId, name, baseUrl: s.baseUrl, since: Date.now() } satisfies Device });
    void flush();
    const device = await getDevice();
    return { ok: true, glance: device ? await glanceAt(device).catch(() => undefined) : undefined };
  } catch (e) {
    return { ok: false, status: statusOf(e), message: (e as Error).message };
  }
}

async function unpair(): Promise<void> {
  const d = await getDevice();
  if (d) await api(conn(d), 'DELETE', `/v1/devices/${encodeURIComponent(d.id)}`).catch(() => undefined);
  await chrome.storage.local.remove(['device', 'boards', 'covers']);
}

// ---- the page: toast, page picture, selection

async function peekImage(tabId: number): Promise<string | undefined> {
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const pick = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content;
        const src = pick('meta[property="og:image"]') ?? pick('meta[property="og:image:url"]') ?? pick('meta[name="twitter:image"]');
        try {
          return src ? new URL(src, location.href).href : undefined;
        } catch {
          return undefined;
        }
      },
    });
    const v = r?.result;
    return typeof v === 'string' && /^https?:\/\//.test(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** The selection with its line breaks (the menu's selectionText flattens them). */
async function selectedText(tab: chrome.tabs.Tab | undefined, info: chrome.contextMenus.OnClickData): Promise<string> {
  if (tab?.id != null) {
    try {
      const [r] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
        func: () => getSelection()?.toString() ?? '',
      });
      if (typeof r?.result === 'string' && r.result.trim()) return r.result;
    } catch {
      // fall through to what the menu gave
    }
  }
  return info.selectionText ?? '';
}

async function notify(rec: SaveRecord): Promise<void> {
  if (!rec.toast || rec.tabId < 0 || rec.fallback) return;
  const view: ToastView = {
    saveId: rec.id,
    state: rec.state,
    thumb: rec.thumb ?? (rec.item?.media?.startsWith('http') ? rec.item.media : undefined),
    type: rec.item?.type,
    tag: rec.item?.tags?.[0],
    host: rec.host,
    hint: rec.hint,
    error: rec.error,
  };
  try {
    await chrome.scripting.executeScript({ target: { tabId: rec.tabId }, files: ['toast.js'] }); // runs once per page
    await chrome.tabs.sendMessage(rec.tabId, { type: 'stash-toast', view });
  } catch {
    // Browser pages, PDFs and the Web Store take no scripts: show the outcome in the popup instead.
    if (rec.state === 'saving') return;
    const r = await patchRec(rec.id, { fallback: true });
    if (r) await openPopupFor(r);
  }
}

/** Opens the popup on an existing save (Add to board, or a page the toast can't reach). */
async function openPopupFor(rec: SaveRecord, focus?: 'boards'): Promise<void> {
  const s = await getSettings();
  if (s.toolbar === 'popup') {
    await chrome.storage.session.set({ open: { saveId: rec.id, focus, at: Date.now() } });
    try {
      await chrome.action.openPopup();
      return;
    } catch {
      await chrome.storage.session.remove('open');
    }
  }
  // No popup to open (toast mode, or an older Chrome): the same page in a small window, top right.
  const win = await chrome.windows.getLastFocused().catch(() => undefined);
  const width = 376;
  await chrome.windows.create({
    url: chrome.runtime.getURL(`popup.html?save=${rec.id}&win=1${focus ? `&focus=${focus}` : ''}`),
    type: 'popup',
    width,
    height: 560,
    focused: true,
    ...(win?.left != null && win.width != null && { left: win.left + win.width - width - 16, top: (win.top ?? 0) + 80 }),
  });
}

// ---- settings: toolbar behaviour and right-click items

let applying: Promise<void> = Promise.resolve();
function applySettings(menus = true): void {
  applying = applying
    .then(async () => {
      const s = await getSettings();
      await chrome.action.setPopup({ popup: s.toolbar === 'popup' ? 'popup.html' : '' });
      if (!menus) return;
      await chrome.contextMenus.removeAll();
      for (const [id, m] of Object.entries(MENUS) as [MenuKind, (typeof MENUS)[MenuKind]][]) {
        if (!s.menus[id]) continue;
        chrome.contextMenus.create(
          { id, title: m.title, contexts: m.contexts, documentUrlPatterns: ['http://*/*', 'https://*/*'] },
          () => void chrome.runtime.lastError,
        );
      }
    })
    .catch(() => undefined);
}

// ---- events

chrome.runtime.onInstalled.addListener(() => applySettings());
chrome.runtime.onStartup.addListener(() => {
  applySettings();
  void flush();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) applySettings();
  if (changes.device?.newValue) void flush();
});
chrome.alarms.onAlarm.addListener((a) => a.name === 'flush' && void flush());

chrome.action.onClicked.addListener((tab) => void startSave(tab, pageBody(tab), { toast: true, hint: 'page' })); // toast mode only

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'save-page') return;
  const t = tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  void startSave(t, pageBody(t), { toast: true, hint: 'page' }); // no popup, the toast only (brief C)
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const pageUrl = info.pageUrl ?? tab?.url;
  switch (info.menuItemId as MenuKind) {
    case 'image': {
      const thumb = info.srcUrl && /^https?:/.test(info.srcUrl) ? info.srcUrl : undefined;
      return void startSave(tab, { imageUrl: info.srcUrl, pageUrl, title: tab?.title }, { toast: true, hint: 'image', thumb });
    }
    case 'selection':
      // A Quote that keeps its page (brief C).
      return void startSave(tab, { text: await selectedText(tab, info), pageUrl, title: tab?.title }, { toast: true, hint: 'selection' });
    case 'link':
      return void startSave(tab, { url: info.linkUrl, pageUrl }, { toast: true, hint: 'link' });
    default:
      return void startSave(tab, pageBody(tab), { toast: true, hint: 'page' });
  }
});

// The toast (a content script) may only undo, open the board picker or open settings. Extension
// pages can sit in tabs too (options, the stand-in window), so tell them apart by their URL.
const FROM_PAGE = new Set<Msg['type']>(['undo', 'open-boards', 'options']);

chrome.runtime.onMessage.addListener((msg: Msg, sender, reply) => {
  const fromPage = !sender.url?.startsWith(chrome.runtime.getURL(''));
  if (sender.id !== chrome.runtime.id || (fromPage && !FROM_PAGE.has(msg.type))) return false;
  handle(msg).then(reply, (e) => reply({ error: String(e) }));
  return true; // reply comes later
});

async function handle(msg: Msg): Promise<unknown> {
  switch (msg.type) {
    case 'save-tab': {
      const tab = msg.tabId != null ? await chrome.tabs.get(msg.tabId).catch(() => undefined) : undefined;
      return (await startSave(tab, pageBody(tab), { toast: false, hint: 'page' })).id;
    }
    case 'undo':
      return undo(msg.saveId);
    case 'edit':
      return edit(msg.saveId, msg.patch);
    case 'board':
      return toggleBoard(msg.saveId, msg.boardId, msg.on);
    case 'new-board':
      return newBoard(msg.saveId, msg.name);
    case 'boards':
      return boardsAndCovers();
    case 'open-boards': {
      const rec = await getRec(msg.saveId);
      return rec && openPopupFor(rec, 'boards');
    }
    case 'options':
      return chrome.runtime.openOptionsPage();
    case 'pair':
      return pair(msg.code, msg.baseUrl);
    case 'unpair':
      return unpair();
    case 'allow-site': {
      const s = await getSettings();
      await setSettings({ neverSave: s.neverSave.filter((x) => msg.host !== x && !msg.host.endsWith(`.${x}`)) });
      const tab = await chrome.tabs.get(msg.tabId).catch(() => undefined);
      return (await startSave(tab, pageBody(tab), { toast: false, hint: 'page' })).id;
    }
    case 'flush':
      return flush();
  }
}

applySettings(false); // the popup setting may not outlive the worker; menus persist on their own
