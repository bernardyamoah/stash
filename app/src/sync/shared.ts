// Shared boards on the client (worker/API.md, Shared boards). Each joined board syncs on its own with a
// member key, so a board on someone else's Worker works the same as one on ours, paired or not. Pulls also
// write Activity (saves by others, new people, invites), which the platform layer turns into notifications.
// Member keys live in kv-store and are never logged.
import { Directory, File, Paths } from 'expo-file-system';
import { Storage } from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import { type Item, boardItems, db, deleteBoard, getBoard, newId, notify } from '../db';
import { MEDIA, SyncError, batches, mimeFor, normalizeCode, normalizeUrl, request } from './engine';
import { call, isPaired, libraryUrl } from './index';

export type Member = { id: string; name: string; owner: boolean; joined: number };
export type SharedBoard = {
  id: string; base: string; name: string; description: string | null; me: string; owner: boolean;
  members: Member[]; invite: { code: string; expiresAt: number } | null; count: number; fresh: number; covers: string[];
};
export type SharedItem = Item & { by: string; byName: string; fresh: boolean };
export type Activity = {
  id: string; kind: 'saved' | 'joined' | 'invite'; board: string | null; boardName: string | null; who: string | null;
  count: number; thumbs: string[]; at: number; read: boolean; invite: { id: string; code: string | null; base: string } | null;
};
export type Preview = { board: { id: string; name: string; description: string | null }; people: string[]; covers: string[] };

const keyOf = (board: string) => `shared.key.${board}`;
const NAME = 'shared.myName';
const SHARED_MEDIA = /^\/v1\/shared\/[^/]+\/media\/[A-Za-z0-9_-]{1,64}$/;

// ── Calls ────────────────────────────────────────────────────────────────

/** A call with this board's member key. A 401 means we left, were removed, or the board was deleted: drop it. */
async function boardCall<T>(board: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const row = db.getFirstSync<{ base: string }>('SELECT base FROM shared_boards WHERE id = ?', board);
  const key = Storage.getItemSync(keyOf(board));
  if (!row || !key) throw new SyncError(401, 'unauthorized', 'Not in this board');
  try {
    return await request<T>(row.base, `/v1/shared/${board}${path}`, { ...init, key });
  } catch (e) {
    if (e instanceof SyncError && (e.status === 401 || e.status === 410)) dropLocally(board);
    throw e;
  }
}

function dropLocally(board: string) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM shared_items WHERE board = ?', board);
    db.runSync('DELETE FROM shared_boards WHERE id = ?', board);
    db.runSync('DELETE FROM activity WHERE board = ?', board); // its lines would lead nowhere
  });
  Storage.removeItemSync(keyOf(board));
  notify();
}

/** The name others see, asked for once and kept. */
export const myName = () => Storage.getItemSync(NAME) ?? '';
export const setMyName = (name: string) => Storage.setItemSync(NAME, name.trim().slice(0, 60));

// ── Links ────────────────────────────────────────────────────────────────

/** The link to send: the site's /j/<code> page for our own Worker, the app scheme otherwise. */
export function inviteLink(base: string, code: string) {
  const c = normalizeCode(code);
  const site = base.replace(/\/api$/, '');
  return base === libraryUrl() && /^https:/.test(site) ? `${site}/j/${c}` : `stash://join?u=${encodeURIComponent(base)}&c=${c}`;
}

/** Reads a pasted or opened invite: https://<site>/j/<code> or stash://join?u=<base>&c=<code>. */
export function readInvite(link: string): { base: string; code: string } | null {
  const s = link.trim();
  const site = s.match(/^https?:\/\/([^/]+)\/j\/([0-9A-Za-z-]{8,9})\/?$/);
  if (site) return { base: `https://${site[1]}/api`, code: normalizeCode(site[2]) };
  try {
    const u = new URL(s);
    const base = u.searchParams.get('u');
    const code = u.searchParams.get('c');
    if (u.protocol === 'stash:' && base && code) return { base: normalizeUrl(base), code: normalizeCode(code) };
  } catch {}
  return null;
}

// ── Join, make, leave ────────────────────────────────────────────────────

export const preview = (base: string, code: string) =>
  request<Preview>(base, `/v1/shared/preview?code=${normalizeCode(code)}`);

type Joined = { board: { id: string; name: string; description: string | null }; memberId: string; memberKey: string };

function adopt(base: string, r: Joined, owner: boolean, invite: SharedBoard['invite'] = null) {
  Storage.setItemSync(keyOf(r.board.id), r.memberKey);
  db.runSync(
    `INSERT OR REPLACE INTO shared_boards (id, base, name, description, me, owner, invite, joined, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.board.id, base, r.board.name, r.board.description, r.memberId, owner ? 1 : 0, invite ? JSON.stringify(invite) : null, Date.now(), Date.now(),
  );
  notify();
}

/** Joins with an invite code. A device paired with the same Worker sends its key, so others can invite it from the app later. */
export async function join(base: string, code: string, name: string): Promise<string> {
  setMyName(name);
  const body = { code: normalizeCode(code), name: name.trim() };
  const r = base === Storage.getItemSync('sync.url') && isPaired()
    ? await call<Joined>('/v1/shared/join', { method: 'POST', body })
    : await request<Joined>(base, '/v1/shared/join', { method: 'POST', body });
  adopt(base, r, false);
  db.runSync("DELETE FROM activity WHERE kind = 'invite' AND board = ?", r.board.id);
  void syncShared();
  return r.board.id;
}

/** Shares one of our boards: the Worker makes a shared board and our board's saves go in as copies. The
 *  private board is then deleted (its saves stay in the library), so the board lives on as the shared one. */
export async function shareBoard(localBoard: string, ownerName: string): Promise<string> {
  const b = getBoard(localBoard);
  if (!b) throw new Error('No such board');
  setMyName(ownerName);
  const r = await call<Joined & { invite: SharedBoard['invite'] }>('/v1/shared', {
    method: 'POST', body: { name: b.name, description: b.description, ownerName: ownerName.trim() },
  });
  adopt(Storage.getItemSync('sync.url')!, r, true, r.invite);
  addShared(r.board.id, boardItems(localBoard));
  deleteBoard(localBoard);
  void syncShared();
  return r.board.id;
}

export async function leave(board: string) {
  await boardCall(board, '/members/me', { method: 'DELETE' }).catch((e) => { if (!(e instanceof SyncError && e.status === 401)) throw e; });
  dropLocally(board);
}

export async function deleteShared(board: string) {
  await boardCall(board, '', { method: 'DELETE' });
  dropLocally(board);
}

export async function removeMember(board: string, member: string, withSaves: boolean) {
  await boardCall(board, `/members/${member}${withSaves ? '?saves=1' : ''}`, { method: 'DELETE' });
  await syncShared();
}

export async function newInviteLink(board: string) {
  const inv = await boardCall<{ code: string; expiresAt: number }>(board, '/invite', { method: 'POST' });
  db.runSync('UPDATE shared_boards SET invite = ? WHERE id = ?', JSON.stringify(inv), board);
  notify();
  return inv;
}

export async function turnOffLink(board: string) {
  await boardCall(board, '/invite', { method: 'DELETE' });
  db.runSync('UPDATE shared_boards SET invite = NULL WHERE id = ?', board);
  notify();
}

/** People from our other boards on this Worker, for in-app invites. Empty when not paired. */
export const people = async () => (isPaired() ? (await call<{ people: { id: string; name: string }[] }>('/v1/people')).people : []);

export const invitePerson = (board: string, person: string) => boardCall(board, '/invites', { method: 'POST', body: { person } });

/** Not now on an in-app invite. */
export async function declineInvite(activityId: string) {
  const a = db.getFirstSync<{ invite: string | null }>('SELECT invite FROM activity WHERE id = ?', activityId);
  const inv = a?.invite ? (JSON.parse(a.invite) as Activity['invite']) : null;
  db.runSync('DELETE FROM activity WHERE id = ?', activityId);
  notify();
  if (inv) await call(`/v1/invites/${inv.id}`, { method: 'DELETE' }).catch(() => {});
}

// ── Local reads ──────────────────────────────────────────────────────────

type BoardRow = { id: string; base: string; name: string; description: string | null; me: string; owner: number; members: string; invite: string | null; seen: number };

function toBoard(r: BoardRow): SharedBoard {
  const stats = db.getFirstSync<{ n: number; f: number }>(
    'SELECT COUNT(*) AS n, SUM(arrived > ?2 AND by != ?3) AS f FROM shared_items WHERE board = ?1 AND deleted IS NULL', r.id, r.seen, r.me,
  );
  const covers = db.getAllSync<{ data: string }>(
    "SELECT data FROM shared_items WHERE board = ? AND deleted IS NULL AND json_extract(data, '$.media') IS NOT NULL ORDER BY created DESC LIMIT 4", r.id,
  ).map((c) => (JSON.parse(c.data) as Item).media!);
  return {
    id: r.id, base: r.base, name: r.name, description: r.description, me: r.me, owner: !!r.owner,
    members: JSON.parse(r.members), invite: r.invite ? JSON.parse(r.invite) : null, count: stats?.n ?? 0, fresh: stats?.f ?? 0, covers,
  };
}

export const sharedBoards = (): SharedBoard[] => db.getAllSync<BoardRow>('SELECT * FROM shared_boards ORDER BY joined DESC').map(toBoard);

export function sharedBoard(id: string): SharedBoard | null {
  const r = db.getFirstSync<BoardRow>('SELECT * FROM shared_boards WHERE id = ?', id);
  return r ? toBoard(r) : null;
}

/** The board's saves, newest first, each with who added it and whether it arrived since the board was last opened. */
export function sharedItems(id: string): SharedItem[] {
  const b = sharedBoard(id);
  if (!b) return [];
  const names = new Map(b.members.map((m) => [m.id, m.id === b.me ? 'You' : m.name]));
  const seen = db.getFirstSync<{ seen: number }>('SELECT seen FROM shared_boards WHERE id = ?', id)?.seen ?? 0;
  return db.getAllSync<{ data: string; by: string; arrived: number }>(
    'SELECT data, by, arrived FROM shared_items WHERE board = ? AND deleted IS NULL ORDER BY created DESC', id,
  ).map((r) => ({ ...(JSON.parse(r.data) as Item), by: r.by, byName: names.get(r.by) ?? 'Someone', fresh: r.by !== b.me && r.arrived > seen }));
}

/** Opening a board marks its saves as seen. The caller keeps the old marks on screen until it leaves. */
export function markSeen(board: string) {
  db.runSync('UPDATE shared_boards SET seen = ? WHERE id = ?', Date.now(), board);
  db.runSync("UPDATE activity SET read = 1 WHERE board = ? AND kind != 'invite'", board);
  notify();
}

export function activity(): Activity[] {
  return db.getAllSync<Omit<Activity, 'thumbs' | 'read' | 'invite'> & { board_name: string | null; thumbs: string; read: number; invite: string | null }>(
    "SELECT * FROM activity ORDER BY kind = 'invite' DESC, at DESC LIMIT 200",
  ).map((a) => ({ ...a, boardName: a.board_name, thumbs: JSON.parse(a.thumbs), read: !!a.read, invite: a.invite ? JSON.parse(a.invite) : null }));
}

export const unread = () => db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM activity WHERE read = 0')?.n ?? 0;

export function markActivityRead() {
  db.runSync("UPDATE activity SET read = 1 WHERE kind != 'invite'");
  notify();
}

// ── Local writes ─────────────────────────────────────────────────────────

/** Adds copies of our saves to a shared board. They go up on the next sync; the note and tags stay ours. */
export function addShared(board: string, items: Item[]) {
  const b = db.getFirstSync<{ me: string }>('SELECT me FROM shared_boards WHERE id = ?', board);
  if (!b || !items.length) return;
  const now = Date.now();
  db.withTransactionSync(() => {
    for (const it of items) {
      const copy = { ...it, note: null, tags: [], updated: now, deleted: null };
      db.runSync(
        `INSERT INTO shared_items (board, id, by, data, created, arrived, dirty) VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (board, id) DO UPDATE SET data = excluded.data, deleted = NULL, dirty = 1`,
        board, it.id, b.me, JSON.stringify(copy), now, now,
      );
    }
  });
  notify();
  void syncShared();
}

/** Takes saves off a shared board (ours, or anyone's when we own it). */
export function removeShared(board: string, ids: string[]) {
  const now = Date.now();
  db.withTransactionSync(() => {
    for (const id of ids) {
      const r = db.getFirstSync<{ data: string }>('SELECT data FROM shared_items WHERE board = ? AND id = ?', board, id);
      if (!r) continue;
      const data = { ...JSON.parse(r.data), updated: now, deleted: now };
      db.runSync('UPDATE shared_items SET data = ?, deleted = ?, dirty = 1 WHERE board = ? AND id = ?', JSON.stringify(data), now, board, id);
    }
  });
  notify();
  void syncShared();
}

/** Saves a shared board's item into our own library, as a new save. */
export function keepInLibrary(it: SharedItem) {
  const { by: _by, byName: _n, fresh: _f, ...item } = it;
  const id = newId();
  db.runSync(
    `INSERT OR IGNORE INTO items (id, type, status, url, title, text, author, handle, source, media, file, duration, w, h, icon, thumb, readMin, tags, note, created, updated, dirty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', NULL, ?, ?, 1)`,
    id, item.type, item.status, item.url, item.title, item.text, item.author, item.handle, item.source,
    // shortcut: a picture that lives on the board stays a board path; it shows while we're in the board.
    item.media, item.file, item.duration, item.w, item.h, item.icon, item.thumb, item.readMin, Date.now(), Date.now(),
  );
  notify();
  return id;
}


// ── Sync ─────────────────────────────────────────────────────────────────

/** A media ref as the board should see it: web URLs and board paths stay; our own files and library paths are uploaded. */
async function boardRef(board: string, base: string, key: string, ref: string | null, field: 'media' | 'file', type: string): Promise<string | null> {
  if (!ref) return null;
  if (/^https?:\/\//.test(ref) || SHARED_MEDIA.test(ref)) return ref;
  const id = newId();
  const url = `${base}/v1/shared/${board}/media/${id}`;
  if (ref.startsWith('file://')) {
    const file = new File(ref);
    if (!file.exists) return null;
    const r = await file.upload(url, { httpMethod: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': mimeFor(ref, field, type) } });
    return r.status < 300 ? `/v1/shared/${board}/media/${id}` : null;
  }
  if (ref.startsWith(MEDIA)) {
    // A library picture (the web keeps these as paths): read it with the device key, put it on the board.
    const libBase = Storage.getItemSync('sync.url');
    const devKey = Storage.getItemSync('sync.key');
    if (!libBase || !devKey) return null;
    const got = await fetch(libBase + ref, { headers: { Authorization: `Bearer ${devKey}` } });
    if (!got.ok) return null;
    const bytes = await got.blob();
    const put = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': got.headers.get('content-type') ?? mimeFor(ref, field, type) }, body: bytes });
    return put.ok ? `/v1/shared/${board}/media/${id}` : null;
  }
  return null;
}

async function push(board: string, base: string, key: string) {
  const rows = db.getAllSync<{ id: string; data: string }>('SELECT id, data FROM shared_items WHERE board = ? AND dirty = 1', board);
  if (!rows.length) return;
  const out: Item[] = [];
  for (const r of rows) {
    const it = JSON.parse(r.data) as Item & { updated: number };
    const media = await boardRef(board, base, key, it.media, 'media', it.type);
    const file = await boardRef(board, base, key, it.file, 'file', it.type);
    const next = { ...it, media, file };
    db.runSync('UPDATE shared_items SET data = ? WHERE board = ? AND id = ?', JSON.stringify(next), board, r.id);
    out.push(next);
  }
  for (const batch of batches(out)) await boardCall(board, '/items', { method: 'POST', body: { items: batch } });
  db.runSync(`UPDATE shared_items SET dirty = 0 WHERE board = ? AND id IN (${rows.map(() => '?').join(',')})`, board, ...rows.map((r) => r.id));
}

type Described = { board: { name: string; description: string | null }; you: string; owner: boolean; members: Member[]; invite: SharedBoard['invite'] };

const activityId = () => `a${newId()}`;

/** One board: push ours, refresh its people and link, pull since our cursor, and note what others did. */
async function syncBoard(board: string): Promise<Activity[]> {
  const row = db.getFirstSync<BoardRow & { cursor: string | null }>('SELECT * FROM shared_boards WHERE id = ?', board);
  const key = Storage.getItemSync(keyOf(board));
  if (!row || !key) return [];
  await push(board, row.base, key);
  const d = await boardCall<Described>(board, '');
  const before = new Set((JSON.parse(row.members) as Member[]).map((m) => m.id));
  const first = row.cursor === null;
  const news: Activity[] = [];
  const now = Date.now();
  if (!first) {
    for (const m of d.members) if (!before.has(m.id) && m.id !== row.me) {
      news.push({ id: activityId(), kind: 'joined', board, boardName: d.board.name, who: m.name, count: 1, thumbs: [], at: now, read: false, invite: null });
    }
  }
  db.runSync('UPDATE shared_boards SET name = ?, description = ?, owner = ?, members = ?, invite = ? WHERE id = ?',
    d.board.name, d.board.description, d.owner ? 1 : 0, JSON.stringify(d.members), d.invite ? JSON.stringify(d.invite) : null, board);

  const names = new Map(d.members.map((m) => [m.id, m.name]));
  const added = new Map<string, Item[]>();
  let cursor = row.cursor;
  for (;;) {
    const page = await boardCall<{ items: (Item & { by: string; updated: number })[]; cursor: string }>(board, `/items${cursor ? `?since=${cursor}` : ''}`);
    if (!page.items.length) break;
    db.withTransactionSync(() => {
      for (const it of page.items) {
        const had = db.getFirstSync<{ data: string; dirty: number }>('SELECT data, dirty FROM shared_items WHERE board = ? AND id = ?', board, it.id);
        const local = had ? (JSON.parse(had.data) as { updated: number }) : null;
        if (local && (had!.dirty || it.updated <= local.updated)) continue; // ours is newer, or it's our own write coming back
        const { by, ...data } = it;
        db.runSync(
          `INSERT INTO shared_items (board, id, by, data, created, arrived, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (board, id) DO UPDATE SET data = excluded.data, deleted = excluded.deleted`,
          board, it.id, by, JSON.stringify(data), it.created, first ? 0 : now, it.deleted,
        );
        if (!had && !first && !it.deleted && by !== row.me) added.set(by, [...(added.get(by) ?? []), it as Item]);
      }
    });
    cursor = page.cursor;
    db.runSync('UPDATE shared_boards SET cursor = ? WHERE id = ?', cursor, board);
  }
  // An empty first pull still ends the first round, so later saves count as new.
  if (first && cursor === null) db.runSync("UPDATE shared_boards SET cursor = '0' WHERE id = ?", board);
  for (const [by, list] of added) {
    const thumbs = list.map((i) => i.media).filter((m): m is string => !!m).slice(0, 3);
    news.push({ id: activityId(), kind: 'saved', board, boardName: d.board.name, who: names.get(by) ?? 'Someone', count: list.length, thumbs, at: now, read: false, invite: null });
  }
  return news;
}

/** Saves from one person on one board fold into their unread line from the last hour. */
function record(news: Activity[]) {
  db.withTransactionSync(() => {
    for (const a of news) {
      const near = a.kind === 'saved'
        ? db.getFirstSync<{ id: string; count: number; thumbs: string }>(
          "SELECT id, count, thumbs FROM activity WHERE kind = 'saved' AND board = ? AND who = ? AND read = 0 AND at > ?", a.board, a.who, a.at - 3_600_000)
        : null;
      if (near) {
        const thumbs = [...a.thumbs, ...(JSON.parse(near.thumbs) as string[])].slice(0, 3);
        db.runSync('UPDATE activity SET count = ?, thumbs = ?, at = ? WHERE id = ?', near.count + a.count, JSON.stringify(thumbs), a.at, near.id);
        a.count += near.count;
      } else {
        db.runSync('INSERT INTO activity (id, kind, board, board_name, who, count, thumbs, at, read, invite) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)',
          a.id, a.kind, a.board, a.boardName, a.who, a.count, JSON.stringify(a.thumbs), a.at, a.invite ? JSON.stringify(a.invite) : null);
      }
    }
    // Activity is a recent list, not a log.
    db.runSync("DELETE FROM activity WHERE kind != 'invite' AND at < ?", Date.now() - 30 * 86_400_000);
  });
}

/** In-app invites waiting for this library. New ones become Activity; ones that went away are dropped. */
async function syncInvites(): Promise<Activity[]> {
  if (!isPaired()) return [];
  const base = Storage.getItemSync('sync.url')!;
  const { invites } = await call<{ invites: { id: string; created: number; from: string; board: { id: string; name: string }; code: string | null }[] }>('/v1/invites');
  const live = new Set(invites.map((i) => i.id));
  const news: Activity[] = [];
  const have = new Set(db.getAllSync<{ invite: string }>("SELECT invite FROM activity WHERE kind = 'invite'").map((a) => (JSON.parse(a.invite) as { id: string }).id));
  for (const a of db.getAllSync<{ id: string; invite: string }>("SELECT id, invite FROM activity WHERE kind = 'invite'")) {
    if (!live.has((JSON.parse(a.invite) as { id: string }).id)) db.runSync('DELETE FROM activity WHERE id = ?', a.id);
  }
  for (const i of invites) {
    if (have.has(i.id) || db.getFirstSync('SELECT 1 FROM shared_boards WHERE id = ?', i.board.id)) continue;
    news.push({ id: activityId(), kind: 'invite', board: i.board.id, boardName: i.board.name, who: i.from, count: 1, thumbs: [], at: i.created, read: false, invite: { id: i.id, code: i.code, base } });
  }
  return news;
}

/** A notification's text: "Ama added 3 saves" over the board's name, or one line for people and invites. */
export const notifyText = (a: Activity): { title: string; body?: string } =>
  a.kind === 'invite' ? { title: `${a.who} invited you to ${a.boardName}` }
    : a.kind === 'joined' ? { title: `${a.who} joined ${a.boardName}` }
      : { title: `${a.who} added ${a.count === 1 ? 'a save' : `${a.count} saves`}`, body: a.boardName ?? undefined };

const activityListeners = new Set<(a: Activity[]) => void>();
/** New Activity from a sync round, for system notifications. */
export function onActivity(l: (a: Activity[]) => void) {
  activityListeners.add(l);
  return () => void activityListeners.delete(l);
}

let running: Promise<void> | null = null;

/** Every joined board, then in-app invites. One failing board doesn't stop the others. */
export function syncShared(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const news: Activity[] = [];
    for (const { id } of db.getAllSync<{ id: string }>('SELECT id FROM shared_boards')) {
      try { news.push(...(await syncBoard(id))); } catch {}
    }
    try { news.push(...(await syncInvites())); } catch {}
    if (news.length) {
      record(news);
      activityListeners.forEach((l) => l(news));
    }
    notify();
  })().finally(() => { running = null; });
  return running;
}

// ── Media ────────────────────────────────────────────────────────────────

const shown = new Map<string, string | null>();
const sharedDir = () => {
  const d = new Directory(Paths.document, 'shared');
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

/** A displayable URL for a board's picture. Board paths load with the member key (web: a blob URL; phone: a
 *  downloaded file), null until then. Anything else is passed through. */
export function sharedMedia(uri: string | null, preview?: { base: string; code: string }): string | null {
  if (!uri || !SHARED_MEDIA.test(uri)) return uri;
  if (shown.has(uri)) return shown.get(uri) ?? null;
  shown.set(uri, null);
  const board = uri.split('/')[3];
  const row = db.getFirstSync<{ base: string }>('SELECT base FROM shared_boards WHERE id = ?', board);
  const base = row?.base ?? preview?.base;
  const key = Storage.getItemSync(keyOf(board));
  if (!base || (!key && !preview)) { shown.delete(uri); return null; }
  const url = base + uri + (key ? '' : `?code=${normalizeCode(preview!.code)}`);
  const headers: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};
  const done = (v: string) => { shown.set(uri, v); notify(); };
  if (Platform.OS === 'web') {
    fetch(url, { headers }).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => done(URL.createObjectURL(b))).catch(() => shown.delete(uri));
  } else {
    const dest = new File(sharedDir(), uri.split('/').slice(3).join('_').replace('_media_', '_'));
    if (dest.exists) { shown.set(uri, dest.uri); return dest.uri; }
    File.downloadFileAsync(url, dest, { headers, idempotent: true }).then((f) => done(f.uri)).catch(() => shown.delete(uri));
  }
  return null;
}
