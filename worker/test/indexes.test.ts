// Query plans for what the routes run (EXPLAIN QUERY PLAN against the migrated D1). A plain "SCAN <table>" reads
// every row, and on D1 every row read is billed; each query here must search an index instead. The list is the
// queries in index.ts, shared.ts, ai.ts and jev.ts that touch a table that grows (copy a query here when you add one).
import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const Q: Record<string, string> = {
  'device by key hash': 'SELECT d.id, d.key_hash, d.last_seen, d.library, l.legacy FROM devices d JOIN libraries l ON l.id = d.library WHERE d.key_hash = ?',
  'devices in a library': 'SELECT id, name, kind, created, last_seen FROM devices WHERE library = ? ORDER BY created',
  'forget a device': 'DELETE FROM devices WHERE id = ?1 AND library = ?2 AND (SELECT COUNT(*) FROM devices WHERE library = ?2) > 1',
  'forget a device: its pair codes': 'DELETE FROM pair_codes WHERE created_by = ? AND NOT EXISTS (SELECT 1 FROM devices WHERE id = ?)',
  'pair codes: sweep expired': 'DELETE FROM pair_codes WHERE expires < ?',
  'pair codes: claim': 'UPDATE pair_codes SET used = ?1 WHERE code_hash = ?2 AND used IS NULL AND expires > ?1',
  'claim failures: count': 'SELECT COUNT(*) AS n FROM claim_failures WHERE ip = ? AND at > ?',
  'claim failures: sweep': 'DELETE FROM claim_failures WHERE at < ?',
  'library creations: count': 'SELECT COUNT(*) AS total, COALESCE(SUM(ip = ?), 0) AS mine FROM library_creations WHERE at > ?',
  'library creations: sweep': 'DELETE FROM library_creations WHERE at < ?',
  'library by recovery code': 'SELECT id FROM libraries WHERE recovery_hash = ?',
  'items: pull': 'SELECT t.seq, t.data, a.seen, a.seen_text FROM items t LEFT JOIN ai_notes a ON a.library = t.library AND a.id = t.id WHERE t.library = ? AND t.seq > ? ORDER BY t.seq LIMIT 500',
  'boards: pull': 'SELECT seq, data FROM boards WHERE library = ? AND seq > ? ORDER BY seq LIMIT 500',
  'items: head': 'SELECT COALESCE(MAX(seq), 0) AS head FROM items WHERE library = ?',
  'items: next seq': 'SELECT COALESCE(MAX(seq), 0) + 1 FROM items',
  'items: room': 'SELECT (SELECT COUNT(*) FROM items WHERE library = ?1) AS n, (SELECT COUNT(*) FROM items WHERE library = ?1 AND id IN (SELECT value FROM json_each(?2))) AS known',
  'items: by url': "SELECT data FROM items WHERE library = ? AND url = ? AND deleted IS NULL AND type NOT IN ('quote', 'note', 'code', 'colour') LIMIT 1",
  'items: by id': 'SELECT data FROM items WHERE library = ? AND id = ?',
  'classified: claim': 'INSERT OR IGNORE INTO classified (library, id, at) VALUES (?, ?, ?)',
  'jev: tag vocabulary': "SELECT DISTINCT t.value AS tag FROM items, json_each(items.data, '$.tags') t WHERE items.library = ? AND items.deleted IS NULL LIMIT 200",
  'jev: boards': 'SELECT data FROM boards WHERE library = ? AND deleted IS NULL LIMIT 200',
  'jev usage: today': 'SELECT COALESCE(SUM(n), 0) AS total, COALESCE(SUM(CASE WHEN library = ?1 THEN n END), 0) AS mine FROM jev_usage WHERE day = ?2',
  'jev usage: sweep': 'DELETE FROM jev_usage WHERE day < ?',
  'ai usage: today': 'SELECT COALESCE(SUM(neurons), 0) AS total, COALESCE(SUM(CASE WHEN library = ?1 THEN neurons END), 0) AS mine FROM ai_usage WHERE day = ?2',
  'ai usage: sweep': 'DELETE FROM ai_usage WHERE day < ?',
  'ai notes: by item': 'SELECT seen, seen_text, done, tries FROM ai_notes WHERE library = ? AND id = ?',
  'ai backfill (the cron)': "SELECT i.library, i.data, l.legacy FROM items i JOIN libraries l ON l.id = i.library LEFT JOIN ai_notes a ON a.library = i.library AND a.id = i.id WHERE json_extract(i.data, '$.status') = 'ready' AND (a.id IS NULL OR (a.done < i.updated AND a.tries < 3)) ORDER BY i.seq DESC LIMIT 8",
  'member by key hash': 'SELECT id, board, name, owner, library, key_hash, last_seen FROM members WHERE key_hash = ? AND gone IS NULL',
  'shared board by id': 'SELECT * FROM shared_boards WHERE id = ?',
  'shared board by invite': 'SELECT * FROM shared_boards WHERE invite_code = ?',
  'members of a board': 'SELECT id, name, owner, joined FROM members WHERE board = ? AND gone IS NULL ORDER BY owner DESC, joined',
  'is a library in a board': 'SELECT 1 FROM members WHERE board = ? AND library = ? AND gone IS NULL',
  'people you share with': 'SELECT o.library, o.name, MAX(o.joined) AS seen FROM members o WHERE o.gone IS NULL AND o.library IS NOT NULL AND o.library != ?1 AND o.board IN (SELECT board FROM members WHERE library = ?1 AND gone IS NULL) GROUP BY o.library ORDER BY seen DESC',
  'invites for a library': 'SELECT i.id, i.created, b.id AS board, b.name AS boardName, b.invite_code, b.invite_expires, m.name AS fromName FROM invites i JOIN shared_boards b ON b.id = i.board JOIN members m ON m.id = i.from_member WHERE i.to_library = ? AND i.done IS NULL AND b.deleted IS NULL ORDER BY i.created DESC',
  'invites: close for a board': 'UPDATE invites SET done = ? WHERE board = ? AND done IS NULL',
  'shared items: pull': 'SELECT seq, by, data FROM shared_items WHERE board = ? AND seq > ? ORDER BY seq LIMIT 500',
  'shared items: covers': "SELECT data FROM shared_items WHERE board = ? AND deleted IS NULL AND json_extract(data, '$.media') IS NOT NULL ORDER BY seq DESC LIMIT 3",
  'shared items: by member': 'SELECT data FROM shared_items WHERE board = ? AND by = ? AND deleted IS NULL',
  'shared items: owned by others': 'SELECT id FROM shared_items WHERE board = ? AND by != ? AND id IN (?, ?)',
  'shared items: next seq': 'SELECT COALESCE(MAX(seq), 0) AS head FROM shared_items',
};

const params = (sql: string) => Math.max(0, ...[...sql.matchAll(/\?(\d+)?/g)].map((m) => (m[1] ? Number(m[1]) : 0)), (sql.match(/\?(?!\d)/g) ?? []).length);
const plan = async (sql: string) =>
  ((await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...Array(params(sql)).fill(1)).all()).results as { detail: string }[]).map((r) => r.detail);

describe('query plans', () => {
  it('no route query reads a whole table', async () => {
    const scans: Record<string, string[]> = {};
    for (const [name, sql] of Object.entries(Q)) {
      const bad = (await plan(sql)).filter((d) => /^SCAN /.test(d) && !/USING (COVERING )?INDEX/.test(d) && !/CONSTANT ROW|VIRTUAL TABLE/.test(d));
      if (bad.length) scans[name] = bad;
    }
    expect(scans).toEqual({});
  });
});
