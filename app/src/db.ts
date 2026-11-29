// Local library. The share sheet and the app share one JS runtime (both activities
// sit on the app's ReactHost), so a plain listener set keeps every screen live when
// a save lands. Schema changes go through the numbered migrations below.
import { File } from 'expo-file-system';
import { openDatabaseSync } from 'expo-sqlite';
import type { ItemType } from './classify';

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
  readMin: number | null;
  tags: string[];
  note: string | null;
  created: number;
  deleted: number | null; // when it went to Trash
};

export type Board = { id: string; name: string; description: string | null; created: number; count: number; covers: string[] };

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
  const r = db.getFirstSync<Row>('SELECT * FROM items WHERE url = ? AND deleted IS NULL', url);
  return r ? fromRow(r) : null;
}

const COLUMNS = ['id', 'type', 'status', 'url', 'title', 'text', 'author', 'handle', 'source', 'media', 'file',
  'duration', 'w', 'h', 'icon', 'readMin', 'tags', 'note', 'created', 'deleted'] as const;

export function insertItem(item: Item) {
  const values = COLUMNS.map((k) => (k === 'tags' ? JSON.stringify(item.tags) : (item[k] ?? null))) as Value[];
  db.runSync(`INSERT INTO items (${COLUMNS.join(',')}) VALUES (${COLUMNS.map(() => '?').join(',')})`, ...values);
  notify();
}

export function updateItem(id: string, patch: Partial<Omit<Item, 'id'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  const values = keys.map((k) => (k === 'tags' ? JSON.stringify(patch.tags) : (patch[k] ?? null))) as Value[];
  db.runSync(`UPDATE items SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...values, id);
  notify();
}

const inList = (ids: string[]) => `(${ids.map(() => '?').join(',')})`;

/** Move to Trash (A12c). Restorable until emptied. */
export function trashItems(ids: string[]) {
  if (!ids.length) return;
  db.runSync(`UPDATE items SET deleted = ? WHERE id IN ${inList(ids)}`, Date.now(), ...ids);
  notify();
}

export function restoreItems(ids: string[]) {
  if (!ids.length) return;
  db.runSync(`UPDATE items SET deleted = NULL WHERE id IN ${inList(ids)}`, ...ids);
  notify();
}

export function trashedItems(): Item[] {
  return db.getAllSync<Row>('SELECT * FROM items WHERE deleted IS NOT NULL ORDER BY deleted DESC').map(fromRow);
}

/** Permanent. Callers confirm first (A14b "Empty Trash"). */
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
       ) ORDER BY created DESC`,
      like,
    )
    .map(fromRow);
}

// ── Boards ───────────────────────────────────────────────────────────────

export function allBoards(): Board[] {
  const rows = db.getAllSync<Omit<Board, 'covers' | 'count'>>('SELECT * FROM boards ORDER BY created DESC');
  return rows.map((b) => ({ ...b, ...boardStats(b.id) }));
}

export function getBoard(id: string): Board | null {
  const b = db.getFirstSync<Omit<Board, 'covers' | 'count'>>('SELECT * FROM boards WHERE id = ?', id);
  return b ? { ...b, ...boardStats(id) } : null;
}

function boardStats(id: string) {
  const count = db.getFirstSync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM board_items bi JOIN items i ON i.id = bi.item_id WHERE bi.board_id = ? AND i.deleted IS NULL', id,
  )?.n ?? 0;
  // The board tile is a 2x2 of its latest four pictures (brief, Board tile).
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
  db.runSync('INSERT INTO boards (id, name, description, created) VALUES (?, ?, ?, ?)', id, name.trim(), description, Date.now());
  notify();
  return id;
}

export function updateBoard(id: string, patch: { name?: string; description?: string | null }) {
  if (patch.name !== undefined) db.runSync('UPDATE boards SET name = ? WHERE id = ?', patch.name.trim(), id);
  if (patch.description !== undefined) db.runSync('UPDATE boards SET description = ? WHERE id = ?', patch.description, id);
  notify();
}

/** Deletes the board only; its items stay in the library (A08c). */
export function deleteBoard(id: string) {
  db.runSync('DELETE FROM boards WHERE id = ?', id);
  notify();
}

export function addToBoard(boardId: string, itemIds: string[]) {
  const now = Date.now();
  db.withTransactionSync(() => {
    for (const id of itemIds) db.runSync('INSERT OR IGNORE INTO board_items (board_id, item_id, added) VALUES (?, ?, ?)', boardId, id, now);
  });
  notify();
}

export function removeFromBoard(boardId: string, itemIds: string[]) {
  if (!itemIds.length) return;
  db.runSync(`DELETE FROM board_items WHERE board_id = ? AND item_id IN ${inList(itemIds)}`, boardId, ...itemIds);
  notify();
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
