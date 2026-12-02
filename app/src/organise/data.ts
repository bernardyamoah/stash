// Organise-only queries on top of db.ts (screen agents keep db.ts read-only).
import { db, getItem, notify, purgeItems } from '../db';

/** "1 item", "12 items": never "1 items". English only: Hermes ships no Intl.PluralRules. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** " · #paywall #pricing": the tags a save has, up to three, for the end of a "Filed in …" message; empty when it has none. */
export const tagLine = (id: string) => {
  const tags = getItem(id)?.tags.slice(0, 3) ?? [];
  return tags.length ? ` · ${tags.map((t) => `#${t}`).join(' ')}` : '';
};

/** Adds one tag to many items with a single notify. */
export function tagItems(ids: string[], tag: string) {
  db.withTransactionSync(() => {
    for (const id of ids) {
      const r = db.getFirstSync<{ tags: string }>('SELECT tags FROM items WHERE id = ?', id);
      const tags: string[] = r ? JSON.parse(r.tags) : [];
      if (r && !tags.includes(tag)) db.runSync('UPDATE items SET tags = ?, updated = ?, dirty = 1 WHERE id = ?', JSON.stringify([...tags, tag]), Date.now(), id);
    }
  });
  notify();
}

const KEEP = 30 * 86_400_000;
/** Trash keeps each item 30 days after it was trashed (A14b), then it goes for good. */
export function purgeExpired() {
  const old = db.getAllSync<{ id: string }>('SELECT id FROM items WHERE deleted IS NOT NULL AND deleted < ?', Date.now() - KEEP);
  purgeItems(old.map((r) => r.id));
}

/** When the board last got an item, for "updated 2h ago". */
export const boardUpdated = (id: string) =>
  db.getFirstSync<{ t: number | null }>('SELECT MAX(added) AS t FROM board_items WHERE board_id = ?', id)?.t ?? null;

/** The id of the row inserted last; saveShare inserts before its first await, so this is how a caller learns it at once. */
export const newestId = () => db.getFirstSync<{ id: string }>('SELECT id FROM items ORDER BY rowid DESC LIMIT 1')?.id ?? null;
