// Local library. The share sheet and the app share one JS runtime (both activities
// sit on the app's ReactHost), so a plain listener set keeps every screen live when
// a save lands. Schema changes go through the numbered migrations below.
import { File } from 'expo-file-system';
import { openDatabaseSync } from 'expo-sqlite';
import { type ItemType, urlVariants } from './classify';

export type ItemStatus = 'processing' | 'ready' | 'failed';

export type Item = {
  id: string;
  type: ItemType;
  status: ItemStatus;
  url: string | null;
  title: string | null;
  text: string | null;
  author: string | null;
  handle: string | null;
  source: string | null; // host or app name, see sources.ts
  media: string | null; // the picture shown on the card: image, poster frame or cover art
  file: string | null; // a playable local file (shared video or audio)
  duration: number | null; // ms, for video and audio
  w: number | null;
  h: number | null;
  icon: string | null; // favicon url
  thumb: string | null; // ThumbHash of media (base64), painted while the picture loads
  readMin: number | null;
  tags: string[];
  note: string | null;
  created: number;
  deleted: number | null; // when it went to Trash
  /** What the library's AI saw in the picture, and the words it read there (worker/src/ai.ts). Pulled, never pushed. */
  seen?: string | null;
  seenText?: string | null;
  /** Where the library is in scanning and sorting this save, from the last pull (worker/src/ai.ts, index.ts): scan is
   *  'done' | 'pending' | 'failed'; sorted is 0 while Jev has yet to look at it, 1 once it has (or never will). */
  scan?: string | null;
  sorted?: number | null;
};

/** cover: the item pinned as the board's picture (covers is then just that one), or null for the latest four. */
export type Board = { id: string; name: string; description: string | null; created: number; count: number; covers: string[]; cover: string | null };

export const db = openDatabaseSync('stash.db');

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS items (
     id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL,
     url TEXT, title TEXT, text TEXT, author TEXT, handle TEXT, source TEXT,
     media TEXT, w INTEGER, h INTEGER, icon TEXT, readMin INTEGER,
     tags TEXT NOT NULL DEFAULT '[]', note TEXT, created INTEGER NOT NULL
   );
   CREATE INDEX IF NOT EXISTS items_url ON items(url);`,
  `ALTER TABLE items ADD COLUMN file TEXT;
   ALTER TABLE items ADD COLUMN duration INTEGER;
   ALTER TABLE items ADD COLUMN deleted INTEGER;
   CREATE TABLE boards (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, description TEXT, created INTEGER NOT NULL);
   CREATE TABLE board_items (
     board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
     item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
     added INTEGER NOT NULL, PRIMARY KEY (board_id, item_id)
   );`,
  // Sync (src/sync). Constant defaults keep ALTER cheap and safe on phones with saves; every existing
  // row starts dirty so the first sync uploads it, and takes its newest known time as updated.
  // Boards are tombstoned (deleted) instead of removed; a membership change re-dirties its board.
  // sync_media maps an uploaded or downloaded /v1/media/<id> path to the local file:// copy.
  `ALTER TABLE items ADD COLUMN updated INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE items ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
   UPDATE items SET updated = MAX(created, COALESCE(deleted, 0));
   ALTER TABLE boards ADD COLUMN updated INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE boards ADD COLUMN deleted INTEGER;
   ALTER TABLE boards ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
   UPDATE boards SET updated = MAX(created, COALESCE((SELECT MAX(added) FROM board_items WHERE board_id = boards.id), 0));
   CREATE TABLE sync_media (path TEXT PRIMARY KEY NOT NULL, uri TEXT NOT NULL);`,
  // ThumbHash of the card's picture (src/thumb.ts), the blur-up placeholder while the image loads.
  `ALTER TABLE items ADD COLUMN thumb TEXT;`,
  // Shared boards (src/sync/shared.ts). Each joined board syncs on its own with a member key (kept in kv-store).
  // shared_items keep the Worker's row as JSON; arrived is when this device first pulled it, and a board's seen
  // is when it was last opened, so arrived > seen marks a save as new. activity feeds Activity and notifications.
  `CREATE TABLE shared_boards (
     id TEXT PRIMARY KEY NOT NULL, base TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
     me TEXT NOT NULL, owner INTEGER NOT NULL DEFAULT 0, members TEXT NOT NULL DEFAULT '[]', invite TEXT,
     cursor TEXT, joined INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE shared_items (
     board TEXT NOT NULL, id TEXT NOT NULL, by TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL,
     arrived INTEGER NOT NULL, deleted INTEGER, dirty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (board, id)
   );
   CREATE TABLE activity (
     id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, board TEXT, board_name TEXT, who TEXT,
     count INTEGER NOT NULL DEFAULT 1, thumbs TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL,
     read INTEGER NOT NULL DEFAULT 0, invite TEXT
   );`,
  // Search by meaning: the AI's notes on an item arrive with pulls and feed word search and the detail rows.
  `ALTER TABLE items ADD COLUMN seen TEXT;
   ALTER TABLE items ADD COLUMN seenText TEXT;`,
  // Web and desktop drops used to sync without their picture (only file:// was uploaded). Push them again:
  // a newer updated so the library takes the row, dirty so the next sync uploads the file.
  `UPDATE items SET updated = updated + 1, dirty = 1
   WHERE media LIKE 'data:%' OR media LIKE 'stash-media:%' OR file LIKE 'stash-media:%';`,
  // A board can pin one of its items as its cover. Null keeps the latest four pictures.
  `ALTER TABLE boards ADD COLUMN cover TEXT;`,
  // Pulled, never pushed: how far scanning and sorting have got for a save, so a card can say it is being sorted.
  `ALTER TABLE items ADD COLUMN scan TEXT;
   ALTER TABLE items ADD COLUMN sorted INTEGER;`,
];

db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
{
  const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  // Installs from 0.1.x have the items table but user_version 0; migration 0 is idempotent.
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.withTransactionSync(() => {
      db.execSync(MIGRATIONS[v]);
      db.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export const notify = () => listeners.forEach((fn) => fn());

type Row = Omit<Item, 'tags'> & { tags: string };
const fromRow = (r: Row): Item => ({ ...r, tags: JSON.parse(r.tags) });
type Value = string | number | null;

// ── Items ────────────────────────────────────────────────────────────────

export function allItems(): Item[] {
  return db.getAllSync<Row>('SELECT * FROM items WHERE deleted IS NULL ORDER BY created DESC').map(fromRow);
}

export function getItem(id: string): Item | null {
  const r = db.getFirstSync<Row>('SELECT * FROM items WHERE id = ?', id);
  return r ? fromRow(r) : null;
}

export function findByUrl(url: string): Item | null {
  const v = urlVariants(url);
  const r = db.getFirstSync<Row>(`SELECT * FROM items WHERE url IN (${v.map(() => '?').join(',')}) AND deleted IS NULL`, ...v);
  return r ? fromRow(r) : null;
}

const COLUMNS = ['id', 'type', 'status', 'url', 'title', 'text', 'author', 'handle', 'source', 'media', 'file',
  'duration', 'w', 'h', 'icon', 'thumb', 'readMin', 'tags', 'note', 'created', 'deleted'] as const;

export function insertItem(item: Item) {
  const values = COLUMNS.map((k) => (k === 'tags' ? JSON.stringify(item.tags) : (item[k] ?? null))) as Value[];
  db.runSync(`INSERT INTO items (${COLUMNS.join(',')}, updated, dirty) VALUES (${COLUMNS.map(() => '?').join(',')}, ?, 1)`, ...values, Date.now());
  notify();
}

/** What the library's AI saw in a save. Not an edit: it leaves updated and dirty alone, as a pulled note does. */
export function setSeen(id: string, seen: string | null, seenText: string | null) {
  db.runSync('UPDATE items SET seen = ?, seenText = ? WHERE id = ?', seen, seenText, id);
  notify();
}

export function updateItem(id: string, patch: Partial<Omit<Item, 'id'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  const values = keys.map((k) => (k === 'tags' ? JSON.stringify(patch.tags) : (patch[k] ?? null))) as Value[];
  // updated/dirty last: SQLite keeps the rightmost assignment if a patch carries a row's own copies.
  db.runSync(`UPDATE items SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated = ?, dirty = 1 WHERE id = ?`, ...values, Date.now(), id);
  notify();
}

const inList = (ids: string[]) => `(${ids.map(() => '?').join(',')})`;

/** Move to Trash (A12c). Restorable until emptied. */
export function trashItems(ids: string[]) {
  if (!ids.length) return;
  const now = Date.now();
  db.runSync(`UPDATE items SET deleted = ?, updated = ?, dirty = 1 WHERE id IN ${inList(ids)}`, now, now, ...ids);
  notify();
}

export function restoreItems(ids: string[]) {
  if (!ids.length) return;
  db.runSync(`UPDATE items SET deleted = NULL, updated = ?, dirty = 1 WHERE id IN ${inList(ids)}`, Date.now(), ...ids);
  notify();
}

export function trashedItems(): Item[] {
  return db.getAllSync<Row>('SELECT * FROM items WHERE deleted IS NOT NULL ORDER BY deleted DESC').map(fromRow);
}

/** Permanent. Callers confirm first (A14b "Empty Trash"). Local only: the library keeps its trashed copy. */
export function purgeItems(ids: string[]) {
  if (!ids.length) return;
  const files = db.getAllSync<{ media: string | null; file: string | null }>(`SELECT media, file FROM items WHERE id IN ${inList(ids)}`, ...ids);
  // Rows first: a failed DELETE must not leave rows pointing at files already gone.
  db.runSync(`DELETE FROM items WHERE id IN ${inList(ids)}`, ...ids);
  for (const f of files) for (const uri of [f.media, f.file]) {
    // Only files Stash copied into its own storage; remote previews just drop out of the cache.
    if (uri?.startsWith('file://')) try { new File(uri).delete(); } catch {}
  }
  notify();
}

/** Plain substring search over everything a card shows. */
export function searchItems(q: string): Item[] {
  const like = `%${q.trim().replace(/[%_]/g, (m) => '\\' + m)}%`;
  return db
    .getAllSync<Row>(
      `SELECT * FROM items WHERE deleted IS NULL AND (
         title LIKE ?1 ESCAPE '\\' OR text LIKE ?1 ESCAPE '\\' OR url LIKE ?1 ESCAPE '\\'
         OR author LIKE ?1 ESCAPE '\\' OR note LIKE ?1 ESCAPE '\\' OR tags LIKE ?1 ESCAPE '\\' OR source LIKE ?1 ESCAPE '\\'
         OR seen LIKE ?1 ESCAPE '\\' OR seenText LIKE ?1 ESCAPE '\\'
       ) ORDER BY created DESC`,
      like,
    )
    .map(fromRow);
}

// ── Boards ───────────────────────────────────────────────────────────────

export function allBoards(): Board[] {
  const rows = db.getAllSync<Omit<Board, 'covers' | 'count'>>('SELECT * FROM boards WHERE deleted IS NULL ORDER BY created DESC');
  return rows.map((b) => ({ ...b, ...boardStats(b.id, b.cover) }));
}

export function getBoard(id: string): Board | null {
  const b = db.getFirstSync<Omit<Board, 'covers' | 'count'>>('SELECT * FROM boards WHERE id = ? AND deleted IS NULL', id);
  return b ? { ...b, ...boardStats(id, b.cover) } : null;
}

function boardStats(id: string, cover: string | null) {
  const count = db.getFirstSync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM board_items bi JOIN items i ON i.id = bi.item_id WHERE bi.board_id = ? AND i.deleted IS NULL', id,
  )?.n ?? 0;
  // A pinned cover shows alone, as long as it is still on the board with a picture; else the tile is a 2x2 of the latest four (brief, Board tile).
  const pinned = cover ? db.getFirstSync<{ media: string }>(
    `SELECT i.media FROM board_items bi JOIN items i ON i.id = bi.item_id
     WHERE bi.board_id = ? AND bi.item_id = ? AND i.deleted IS NULL AND i.media IS NOT NULL`, id, cover,
  ) : null;
  if (pinned) return { count, covers: [pinned.media] };
  const covers = db.getAllSync<{ media: string }>(
    `SELECT i.media FROM board_items bi JOIN items i ON i.id = bi.item_id
     WHERE bi.board_id = ? AND i.deleted IS NULL AND i.media IS NOT NULL ORDER BY bi.added DESC LIMIT 4`, id,
  ).map((r) => r.media);
  return { count, covers };
}

export function boardItems(id: string): Item[] {
  return db.getAllSync<Row>(
    `SELECT i.* FROM board_items bi JOIN items i ON i.id = bi.item_id
     WHERE bi.board_id = ? AND i.deleted IS NULL ORDER BY bi.added DESC`, id,
  ).map(fromRow);
}

export function itemBoards(itemId: string): Board[] {
  const ids = db.getAllSync<{ board_id: string }>('SELECT board_id FROM board_items WHERE item_id = ?', itemId);
  return ids.map((r) => getBoard(r.board_id)).filter((b): b is Board => !!b);
}

export function createBoard(name: string, description: string | null = null): string {
  const id = newId();
  const now = Date.now();
  db.runSync('INSERT INTO boards (id, name, description, created, updated, dirty) VALUES (?, ?, ?, ?, ?, 1)', id, name.trim(), description, now, now);
  notify();
  return id;
}

/** Membership syncs as part of its board's row, so any change to it re-dirties the board. */
const touchBoard = (id: string) => db.runSync('UPDATE boards SET updated = ?, dirty = 1 WHERE id = ?', Date.now(), id);

export function updateBoard(id: string, patch: { name?: string; description?: string | null }) {
  if (patch.name !== undefined) db.runSync('UPDATE boards SET name = ? WHERE id = ?', patch.name.trim(), id);
  if (patch.description !== undefined) db.runSync('UPDATE boards SET description = ? WHERE id = ?', patch.description, id);
  touchBoard(id);
  notify();
}

/** Pins an item as the board's cover, or null to go back to the latest pictures. Syncs with the board. */
export function setBoardCover(id: string, itemId: string | null) {
  db.runSync('UPDATE boards SET cover = ? WHERE id = ?', itemId, id);
  touchBoard(id);
  notify();
}

/** Deletes the board only; its items stay in the library (A08c). The row stays as a tombstone for sync. */
export function deleteBoard(id: string) {
  const now = Date.now();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM board_items WHERE board_id = ?', id);
    db.runSync('UPDATE boards SET deleted = ?, updated = ?, dirty = 1 WHERE id = ?', now, now, id);
  });
  notify();
}

export function addToBoard(boardId: string, itemIds: string[]) {
  const now = Date.now();
  db.withTransactionSync(() => {
    for (const id of itemIds) db.runSync('INSERT OR IGNORE INTO board_items (board_id, item_id, added) VALUES (?, ?, ?)', boardId, id, now);
    touchBoard(boardId);
  });
  notify();
}

export function removeFromBoard(boardId: string, itemIds: string[]) {
  if (!itemIds.length) return;
  db.runSync(`DELETE FROM board_items WHERE board_id = ? AND item_id IN ${inList(itemIds)}`, boardId, ...itemIds);
  touchBoard(boardId);
  notify();
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
