// The sync engine: push dirty rows (uploading local media first), then pull from our own
// cursors, last write wins on `updated`. It imports nothing at runtime, so
// scripts/check-sync.mjs runs this same code in node against node:sqlite and the local Worker.
// Wiring (kv-store, expo-file-system, the loop) is in index.ts. Never log keys.
import type { Item } from '../db';

type Value = string | number | null;
/** The slice of expo-sqlite's sync API the engine uses (node:sqlite is adapted to it in the check). */
export type Db = {
  getAllSync<T>(sql: string, ...params: Value[]): T[];
  getFirstSync<T>(sql: string, ...params: Value[]): T | null;
  runSync(sql: string, ...params: Value[]): unknown;
  withTransactionSync(fn: () => void): void;
};
export type Media = {
  /** 'missing': no such local file; 'refused': the Worker won't take it (too big, wrong type). Throws when offline. */
  upload(uri: string, id: string, mime: string): Promise<'ok' | 'missing' | 'refused'>;
  /** Saves /v1/media/<id> locally and returns its file:// uri. Throws SyncError 404 when the library has no such file. */
  download(path: string): Promise<string>;
  exists(uri: string): boolean;
};
export type Deps = {
  db: Db;
  api: <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
  media: Media;
  cursor: { get(table: Table): string | null; set(table: Table, cursor: string): void };
  newId: () => string;
  onChange?: () => void; // pulled rows or downloaded media landed
  fileSaves?: () => boolean; // Settings: file new saves into the board Jev is sure of
  onFiled?: (filed: Filed[]) => void;
  marks?: Map<string, string>; // per round: item id to the board the Worker marked it for (filedTo)
};
export type Filed = { itemId: string; boardId: string; boardName: string };
export type Table = 'items' | 'boards';

export type ServerItem = Omit<Item, 'tags'> & { tags: string[]; updated: number; filedTo?: string | null };
export type ServerBoard = { id: string; name: string; description: string | null; created: number; updated: number; deleted: number | null; cover?: string | null; items: string[] };
type Row = Record<string, Value>;

export const MEDIA = '/v1/media/';
export const ID = /^[A-Za-z0-9_-]{1,64}$/;
// Mirrors the Worker's validation (worker/src/index.ts cleanItem), so one odd row can't 400 a whole batch.
const TYPES = ['image', 'video', 'audio', 'article', 'link', 'design', 'post', 'quote', 'note', 'code', 'colour'];
const STATUSES = ['processing', 'ready', 'failed'];
// The phone's local columns (db.ts COLUMNS) plus the sync pair.
const ITEM_COLS = ['id', 'type', 'status', 'url', 'title', 'text', 'author', 'handle', 'source', 'media', 'file',
  'duration', 'w', 'h', 'icon', 'thumb', 'readMin', 'tags', 'note', 'created', 'deleted', 'updated', 'dirty', 'seen', 'seenText', 'scan', 'sorted'] as const;

export class SyncError extends Error {
  status: number; // 0 when the library can't be reached
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message); // no parameter properties: node's strip-types runs this file in scripts/check-sync*.mjs
    this.status = status;
    this.code = code;
  }
}

// ── HTTP ─────────────────────────────────────────────────────────────────

export async function request<T>(base: string, path: string, init: { method?: string; body?: unknown; key?: string | null } = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(base + path, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : null),
        ...(init.key ? { Authorization: `Bearer ${init.key}` } : null),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal,
    });
  } catch {
    throw new SyncError(0, 'offline', "Can't reach the library");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new SyncError(res.status, data?.error ?? 'http', data?.message ?? `The library answered ${res.status}`);
  return data as T;
}

// ── Pure helpers ─────────────────────────────────────────────────────────

/** "192.168.1.20:8787/" → "http://192.168.1.20:8787". */
export function normalizeUrl(input: string): string {
  const s = input.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(s) ? s : `http://${s}`;
}

/** Crockford reading, like the Worker's: any case, no dash, O as 0, I and L as 1, other characters dropped. */
/** `max` is 8 for a pairing code, 16 for a recovery code. */
export const normalizeCode = (input: string, max = 8) =>
  input.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-HJKMNP-TV-Z]/g, '').slice(0, max);

/** Retry delay after `failures` failed rounds in a row: 5s, 10s, 20s… up to 5 minutes. */
export const backoff = (failures: number) => Math.min(300_000, 5_000 * 2 ** Math.max(0, failures - 1));

/** Last write wins: a pulled row replaces ours only if it's strictly newer. Our own pushes come back equal and are skipped. */
export const wins = (remote: { updated: number }, local: { updated: number } | null) => !local || remote.updated > local.updated;

export const isMediaType = (t: string | null | undefined): t is string => !!t && /^(image|video|audio)\/[a-z0-9.+-]+$/.test(t) && t !== 'image/svg+xml';

const EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
  heif: 'image/heif', avif: 'image/avif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  '3gp': 'video/3gpp', mkv: 'video/x-matroska', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg',
  opus: 'audio/opus', wav: 'audio/wav', flac: 'audio/flac',
};
/** Content-Type for an upload: by extension, else by field (media is always a picture; file plays). Decoders sniff anyway. */
export function mimeFor(uri: string, field: 'media' | 'file', type: Value): string {
  const ext = uri.split(/[?#]/)[0].split('/').pop()?.split('.').slice(1).pop()?.toLowerCase();
  return (ext && EXT[ext]) || (field === 'media' ? 'image/jpeg' : type === 'audio' ? 'audio/mpeg' : 'video/mp4');
}

const cut = (v: Value, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const whole = (v: Value) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
// A ThumbHash is short base64; anything else is dropped rather than refused.
const thumbOf = (v: Value) => (typeof v === 'string' && v.length <= 100 && /^[A-Za-z0-9+/=]+$/.test(v) ? v : null);
const web = (v: Value) => (typeof v === 'string' && v.length <= 2048 && /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(v) ? v : null);

/** The library copy of a local row, or null if it can't be represented. media/file are already server refs. */
export function toServerItem(r: Row, media: string | null, file: string | null): ServerItem | null {
  if (typeof r.id !== 'string' || !ID.test(r.id) || !TYPES.includes(r.type as string) || !STATUSES.includes(r.status as string)) return null;
  let tags: unknown = [];
  try { tags = JSON.parse(String(r.tags)); } catch {}
  const clean = Array.isArray(tags)
    ? [...new Set(tags.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 50).trim().toLowerCase()).filter(Boolean))].slice(0, 30)
    : [];
  return {
    id: r.id, type: r.type as Item['type'], status: r.status as Item['status'],
    url: web(r.url), title: cut(r.title, 1000), text: cut(r.text, 20_000), author: cut(r.author, 200),
    handle: cut(r.handle, 200), source: cut(r.source, 200), media, file, duration: whole(r.duration),
    w: whole(r.w), h: whole(r.h), icon: web(r.icon), thumb: thumbOf(r.thumb), readMin: whole(r.readMin), tags: clean, note: cut(r.note, 10_000),
    created: whole(r.created) ?? 0, updated: whole(r.updated) ?? 0, deleted: whole(r.deleted),
  };
}

export function toServerBoard(b: Row, items: string[]): ServerBoard | null {
  if (typeof b.id !== 'string' || !ID.test(b.id)) return null;
  return {
    id: b.id, name: cut(b.name, 100) || 'Untitled', description: cut(b.description, 1000),
    created: whole(b.created) ?? 0, updated: whole(b.updated) ?? 0, deleted: whole(b.deleted),
    cover: typeof b.cover === 'string' && ID.test(b.cover) ? b.cover : null,
    items: items.filter((i) => ID.test(i)).slice(0, 10_000),
  };
}

/** A media/file value as stored locally: a /v1/media path we already hold resolves to our file. */
export const localRef = (ref: string | null | undefined, lookup: (path: string) => string | null) =>
  ref && ref.startsWith(MEDIA) ? (lookup(ref) ?? ref) : (ref ?? null);

/** The local row for a pulled item, in ITEM_COLS order; it lands clean (dirty = 0). */
export function fromServerItem(it: ServerItem, lookup: (path: string) => string | null): Value[] {
  const row: Record<string, Value> = {
    ...(it as unknown as Row),
    media: localRef(it.media, lookup),
    file: localRef(it.file, lookup),
    tags: JSON.stringify(Array.isArray(it.tags) ? it.tags : []),
    dirty: 0,
  };
  return ITEM_COLS.map((k) => row[k] ?? null);
}

/** Splits rows into POST bodies under the Worker's 500-row and 5 MB limits (counting 3 bytes a char, the UTF-8 worst case). */
export function batches<T>(rows: T[], maxCount = 500, maxChars = 1_500_000): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length + 1;
    if (cur.length && (cur.length >= maxCount || size + n > maxChars)) { out.push(cur); cur = []; size = 0; }
    cur.push(r);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

// ── Push ─────────────────────────────────────────────────────────────────

/** A local media/file value as the library should see it, uploading a local file the first time. */
async function serverRef(d: Deps, ref: Value, field: 'media' | 'file', type: Value): Promise<string | null> {
  if (typeof ref !== 'string' || !ref) return null;
  if (ref.startsWith(MEDIA)) return ID.test(ref.slice(MEDIA.length)) ? ref : null;
  // Local copies: a phone file, a web drop kept inline (data:), a desktop drop in the app's media folder.
  if (!/^(file|data|stash-media):/.test(ref)) return web(ref);
  const known = d.db.getFirstSync<{ path: string }>('SELECT path FROM sync_media WHERE uri = ?', ref);
  if (known) return known.path;
  const id = d.newId();
  // A file the Worker refuses (over 100 MB) or that's gone stays local; the library copy goes without it.
  if ((await d.media.upload(ref, id, mimeFor(ref, field, type))) !== 'ok') return null;
  d.db.runSync('INSERT OR REPLACE INTO sync_media (path, uri) VALUES (?, ?)', MEDIA + id, ref);
  return MEDIA + id;
}

/** Clears dirty only where the row hasn't changed since we read it; a write mid-push stays dirty for the next round. */
function markClean(d: Deps, table: Table, rows: { id: string; updated: number }[]) {
  d.db.withTransactionSync(() => {
    for (const r of rows) d.db.runSync(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated = ?`, r.id, r.updated);
  });
}

export async function pushItems(d: Deps): Promise<number> {
  const rows = d.db.getAllSync<Row>('SELECT * FROM items WHERE dirty = 1 ORDER BY updated');
  let n = 0;
  // In chunks, so a first sync with many pictures lands rows as it goes rather than after every upload.
  for (let i = 0; i < rows.length; i += 50) {
    const out: ServerItem[] = [];
    for (const r of rows.slice(i, i + 50)) {
      const s = toServerItem(r, await serverRef(d, r.media, 'media', r.type), await serverRef(d, r.file, 'file', r.type));
      if (s) out.push(s); // shortcut: an unrepresentable row (bad id or type) stays dirty and is skipped each round
    }
    for (const b of batches(out)) {
      await d.api('/v1/items', { method: 'POST', body: { items: b } });
      markClean(d, 'items', b);
      n += b.length;
    }
  }
  return n;
}

export async function pushBoards(d: Deps): Promise<number> {
  const out: ServerBoard[] = [];
  for (const b of d.db.getAllSync<Row>('SELECT * FROM boards WHERE dirty = 1 ORDER BY updated')) {
    // Oldest first, so a device that's new to the board can rebuild the order (applyBoard).
    const items = d.db.getAllSync<{ item_id: string }>('SELECT item_id FROM board_items WHERE board_id = ? ORDER BY added', b.id as string);
    const s = toServerBoard(b, items.map((r) => r.item_id));
    if (s) out.push(s);
  }
  for (const b of batches(out)) {
    await d.api('/v1/boards', { method: 'POST', body: { boards: b } });
    markClean(d, 'boards', b);
  }
  return out.length;
}

// ── Pull ─────────────────────────────────────────────────────────────────

function lookup(d: Deps) {
  return (path: string) => {
    const r = d.db.getFirstSync<{ uri: string }>('SELECT uri FROM sync_media WHERE path = ?', path);
    return r && d.media.exists(r.uri) ? r.uri : null;
  };
}

export function applyItem(d: Deps, it: ServerItem): boolean {
  if (!wins(it, d.db.getFirstSync<{ updated: number }>('SELECT updated FROM items WHERE id = ?', it.id))) {
    // The AI's notes, and how far scanning and sorting have got, arrive on an unchanged row (same updated); they land
    // without touching dirty or updated. A row with no notes keeps the notes it has.
    if (!it.seen && !it.seenText && it.scan == null && it.sorted == null) return false;
    const [seen, seenText, scan, sorted] = [cut(it.seen ?? null, 200), cut(it.seenText ?? null, 300), it.scan ?? null, it.sorted ?? null];
    const r = d.db.runSync(
      `UPDATE items SET seen = COALESCE(?1, seen), seenText = COALESCE(?2, seenText), scan = ?3, sorted = ?4 WHERE id = ?5
       AND (seen IS NOT COALESCE(?1, seen) OR seenText IS NOT COALESCE(?2, seenText) OR scan IS NOT ?3 OR sorted IS NOT ?4)`,
      seen, seenText, scan, sorted, it.id);
    return (r as { changes?: number } | undefined)?.changes !== 0;
  }
  // Upsert, never REPLACE: REPLACE deletes first, and the delete would cascade to the item's board memberships.
  d.db.runSync(
    `INSERT INTO items (${ITEM_COLS.join(',')}) VALUES (${ITEM_COLS.map(() => '?').join(',')})
     ON CONFLICT(id) DO UPDATE SET ${ITEM_COLS.filter((k) => k !== 'id').map((k) => `${k} = excluded.${k}`).join(', ')}`,
    ...fromServerItem(it, lookup(d)),
  );
  if (it.filedTo && !it.deleted) d.marks?.set(it.id, it.filedTo);
  return true;
}

/** Files each marked item into its board, if that board is here and the item isn't on it yet. Both rows go dirty:
 *  the board carries the new member, and the item's push drops the mark, so other devices don't file it again. */
export function fileMarked(d: Deps, marks: Map<string, string>): Filed[] {
  if (!marks.size || !d.fileSaves?.()) return [];
  const filed: Filed[] = [];
  const now = Date.now();
  d.db.withTransactionSync(() => {
    for (const [itemId, boardId] of marks) {
      const b = d.db.getFirstSync<{ name: string }>(
        `SELECT b.name FROM boards b JOIN items i ON i.id = ? WHERE b.id = ? AND b.deleted IS NULL AND i.deleted IS NULL
           AND NOT EXISTS (SELECT 1 FROM board_items WHERE board_id = b.id AND item_id = i.id)`, itemId, boardId);
      if (!b) continue;
      d.db.runSync('INSERT INTO board_items (board_id, item_id, added) VALUES (?, ?, ?)', boardId, itemId, now);
      d.db.runSync('UPDATE boards SET updated = MAX(?, updated + 1), dirty = 1 WHERE id = ?', now, boardId);
      d.db.runSync('UPDATE items SET updated = MAX(?, updated + 1), dirty = 1 WHERE id = ?', now, itemId);
      filed.push({ itemId, boardId, boardName: b.name });
    }
  });
  return filed;
}

export function applyBoard(d: Deps, b: ServerBoard): boolean {
  if (!wins(b, d.db.getFirstSync<{ updated: number }>('SELECT updated FROM boards WHERE id = ?', b.id))) return false;
  d.db.runSync(
    `INSERT INTO boards (id, name, description, created, updated, deleted, cover, dirty) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, created = excluded.created,
       updated = excluded.updated, deleted = excluded.deleted, cover = excluded.cover, dirty = 0`,
    b.id, b.name, b.description ?? null, b.created, b.updated, b.deleted ?? null, b.cover ?? null,
  );
  const keep = b.deleted ? [] : (b.items ?? []);
  d.db.runSync('DELETE FROM board_items WHERE board_id = ? AND item_id NOT IN (SELECT value FROM json_each(?))', b.id, JSON.stringify(keep));
  // New members get times just under the board's, in list order; items this device doesn't hold are left out (the FK).
  keep.forEach((id, i) => d.db.runSync(
    'INSERT OR IGNORE INTO board_items (board_id, item_id, added) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM items WHERE id = ?)',
    b.id, id, b.updated - keep.length + i, id,
  ));
  return true;
}

/** Pulls from our own cursor until a page comes back empty (API.md "Cursors"). Returns how many rows changed here. */
async function pull<T extends { id: string; updated: number }>(d: Deps, table: Table, apply: (d: Deps, row: T) => boolean): Promise<number> {
  let n = 0;
  for (;;) {
    const since = d.cursor.get(table);
    const res = await d.api<Record<string, unknown>>(`/v1/${table}${since ? `?since=${encodeURIComponent(since)}` : ''}`);
    const rows = res[table] as T[];
    if (!rows.length) return n;
    let changed = 0;
    d.db.withTransactionSync(() => { for (const r of rows) if (apply(d, r)) changed++; });
    d.cursor.set(table, String(res.cursor));
    if (changed) d.onChange?.();
    n += changed;
  }
}

export const pullItems = (d: Deps) => pull<ServerItem>(d, 'items', applyItem);
export const pullBoards = (d: Deps) => pull<ServerBoard>(d, 'boards', applyBoard);

/** One round: ours up first, then everyone's down. Items before boards, so memberships find their items,
 *  and filing after both, so a marked item finds a board that arrived in the same round. */
export async function syncOnce(d: Deps) {
  const pushed = (await pushItems(d)) + (await pushBoards(d));
  const marks = new Map<string, string>();
  const run = { ...d, marks };
  const pulled = (await pullItems(run)) + (await pullBoards(run));
  // shortcut: two devices that pull a marked item before either pushes both file it; fine unless Undo races that window
  const filed = fileMarked(d, marks);
  if (filed.length) { d.onChange?.(); d.onFiled?.(filed); }
  return { pushed, pulled, filed: filed.length };
}

// ── Media from other devices ─────────────────────────────────────────────

export const pendingMedia = (db: Db) =>
  db.getAllSync<{ p: string }>(
    `SELECT media AS p FROM items WHERE media LIKE '/v1/media/%' UNION SELECT file FROM items WHERE file LIKE '/v1/media/%'`,
  ).map((r) => r.p);

/** Downloads library media into local files, one at a time. `gone` remembers 404s for this session. Stops at the first other failure. */
export async function fetchMedia(d: Deps, gone: Set<string>): Promise<number> {
  let n = 0;
  for (const path of pendingMedia(d.db)) {
    if (gone.has(path)) continue;
    let uri: string;
    try {
      uri = await d.media.download(path);
    } catch (e) {
      if (e instanceof SyncError && e.status === 404) { gone.add(path); continue; }
      break; // offline: the next round tries again
    }
    // Local representation only: updated and dirty stay as they are, so this never syncs back.
    d.db.withTransactionSync(() => {
      d.db.runSync('INSERT OR REPLACE INTO sync_media (path, uri) VALUES (?, ?)', path, uri);
      d.db.runSync('UPDATE items SET media = ? WHERE media = ?', uri, path);
      d.db.runSync('UPDATE items SET file = ? WHERE file = ?', uri, path);
    });
    n++;
    d.onChange?.();
  }
  return n;
}
