// Self-check for the sync engine (src/sync/engine.ts), run against node:sqlite with db.ts's own migrations.
//   node --experimental-strip-types --no-warnings scripts/check-sync.mjs         pure logic, no Worker (npm run check)
//   node --experimental-strip-types --no-warnings scripts/check-sync.mjs --e2e   + two fake devices against a local
//     Worker that this script starts on a spare port with throwaway state (npm run check:sync). Never deploys.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as E from '../src/sync/engine.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// ── A phone's database, built by db.ts's real migrations ─────────────────

const dbSource = readFileSync(here('../src/db.ts'), 'utf8');
const MIGRATIONS = eval(dbSource.slice(dbSource.indexOf('const MIGRATIONS = [') + 'const MIGRATIONS = '.length, dbSource.indexOf('];', dbSource.indexOf('const MIGRATIONS = [')) + 1));

function openDb(upTo = MIGRATIONS.length) {
  const d = new DatabaseSync(':memory:');
  d.exec('PRAGMA foreign_keys = ON');
  for (let v = 0; v < upTo; v++) d.exec(MIGRATIONS[v]);
  const db = {
    raw: d,
    getAllSync: (sql, ...p) => d.prepare(sql).all(...p).map((r) => ({ ...r })),
    getFirstSync: (sql, ...p) => { const r = d.prepare(sql).get(...p); return r ? { ...r } : null; },
    runSync: (sql, ...p) => d.prepare(sql).run(...p),
    withTransactionSync: (fn) => { d.exec('BEGIN'); try { fn(); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; } },
  };
  return db;
}

// The same writes db.ts makes (insertItem, updateItem, trashItems, createBoard, addToBoard, deleteBoard).
const COLS = ['id', 'type', 'status', 'url', 'title', 'text', 'author', 'handle', 'source', 'media', 'file', 'duration', 'w', 'h', 'icon', 'readMin', 'tags', 'note', 'created', 'deleted'];
const local = {
  insert(db, item, now = Date.now()) {
    const row = { type: 'link', status: 'ready', tags: [], created: now, ...item };
    db.runSync(`INSERT INTO items (${COLS},updated,dirty) VALUES (${COLS.map(() => '?')},?,1)`,
      ...COLS.map((k) => (k === 'tags' ? JSON.stringify(row.tags) : (row[k] ?? null))), now);
  },
  update: (db, id, patch, now = Date.now()) => db.runSync(
    `UPDATE items SET ${Object.keys(patch).map((k) => `${k} = ?`).join(', ')}, updated = ?, dirty = 1 WHERE id = ?`, ...Object.values(patch), now, id),
  trash: (db, id, now = Date.now()) => db.runSync('UPDATE items SET deleted = ?, updated = ?, dirty = 1 WHERE id = ?', now, now, id),
  board: (db, id, name, now = Date.now()) => db.runSync('INSERT INTO boards (id, name, description, created, updated, dirty) VALUES (?, ?, NULL, ?, ?, 1)', id, name, now, now),
  add(db, boardId, itemId, now = Date.now()) {
    db.runSync('INSERT OR IGNORE INTO board_items (board_id, item_id, added) VALUES (?, ?, ?)', boardId, itemId, now);
    db.runSync('UPDATE boards SET updated = ?, dirty = 1 WHERE id = ?', now, boardId);
  },
  deleteBoard(db, id, now = Date.now()) {
    db.runSync('DELETE FROM board_items WHERE board_id = ?', id);
    db.runSync('UPDATE boards SET deleted = ?, updated = ?, dirty = 1 WHERE id = ?', now, now, id);
  },
};
const item = (db, id) => db.getFirstSync('SELECT * FROM items WHERE id = ?', id);
const members = (db, boardId) => db.getAllSync('SELECT item_id FROM board_items WHERE board_id = ? ORDER BY added', boardId).map((r) => r.item_id);

// ── Pure helpers ─────────────────────────────────────────────────────────

assert.equal(E.normalizeUrl(' 192.168.1.20:8787/ '), 'http://192.168.1.20:8787');
assert.equal(E.normalizeUrl('https://stash.example.workers.dev//'), 'https://stash.example.workers.dev');
assert.equal(E.normalizeCode('abcd-efgh'), 'ABCDEFGH');
assert.equal(E.normalizeCode('o1Il zz'), '0111ZZ');
assert.equal(E.normalizeCode('ABCD EFGH JK'), 'ABCDEFGH');
assert.equal(E.normalizeCode('uUuA'), 'A'); // U isn't Crockford
assert.deepEqual([0, 1, 2, 3, 7, 30].map(E.backoff), [5000, 5000, 10000, 20000, 300000, 300000]);

assert.equal(E.wins({ updated: 5 }, null), true);
assert.equal(E.wins({ updated: 5 }, { updated: 5 }), false, 'our own push comes back equal and is skipped');
assert.equal(E.wins({ updated: 4 }, { updated: 5 }), false);
assert.equal(E.wins({ updated: 6 }, { updated: 5 }), true);

assert.equal(E.mimeFor('file:///data/media/abc.img', 'media', 'link'), 'image/jpeg');
assert.equal(E.mimeFor('file:///data/media/abc-poster.jpg', 'media', 'video'), 'image/jpeg');
assert.equal(E.mimeFor('file:///data/media/abc.MP4', 'file', 'video'), 'video/mp4');
assert.equal(E.mimeFor('file:///data/media/abc.m4a', 'file', 'audio'), 'audio/mp4');
assert.equal(E.mimeFor('file:///data/m.edia/abc', 'file', 'audio'), 'audio/mpeg');
assert.equal(E.isMediaType('image/svg+xml'), false);
assert.equal(E.isMediaType(''), false);
assert.equal(E.isMediaType('video/mp4'), true);

{
  const row = {
    id: 'mabc123', type: 'image', status: 'ready', url: 'content://x', title: 'T'.repeat(1200), text: null, author: null,
    handle: null, source: 'Instagram', media: 'file:///x.jpg', file: null, duration: -3, w: 12.6, h: 800, icon: 'https://x.com/i.png',
    readMin: null, tags: '["Motion","motion"," UI ","","' + 'x'.repeat(60) + '"]', note: null, created: 1, deleted: null, updated: 2, dirty: 1,
  };
  const s = E.toServerItem(row, '/v1/media/m1', null);
  assert.equal(s.url, null, 'content:// is not a web URL');
  assert.equal(s.title.length, 1000);
  assert.deepEqual(s.tags, ['motion', 'ui', 'x'.repeat(50)]);
  assert.equal(s.duration, null);
  assert.equal(s.w, 13);
  assert.equal(s.media, '/v1/media/m1', 'the server copy carries the library path, never file://');
  assert.equal('dirty' in s, false);
  assert.equal(E.toServerItem({ ...row, type: 'pdf' }, null, null), null);
  assert.equal(E.toServerItem({ ...row, id: 'a b' }, null, null), null);
  assert.deepEqual(E.toServerBoard({ id: 'b1', name: '', description: null, created: 1, updated: 2, deleted: null }, ['ok', 'bad id']).items, ['ok']);
  assert.equal(E.toServerBoard({ id: 'b1', name: '', created: 1, updated: 2 }, []).name, 'Untitled');
  assert.equal(E.toServerBoard({ id: 'b1', name: 'x', created: 1, updated: 2, cover: 'bad id' }, []).cover, null, 'a cover that is not an id is dropped');
  assert.equal(E.toServerBoard({ id: 'b1', name: 'x', created: 1, updated: 2 }, []).cover, null);
}

assert.equal(E.localRef('/v1/media/m1', () => 'file:///mine.jpg'), 'file:///mine.jpg');
assert.equal(E.localRef('/v1/media/m1', () => null), '/v1/media/m1', 'kept as the library path until downloaded');
assert.equal(E.localRef('https://cdn/x.jpg', () => 'nope'), 'https://cdn/x.jpg');
assert.equal(E.localRef(null, () => 'nope'), null);

assert.deepEqual(E.batches(Array.from({ length: 1200 }, (_, i) => ({ i }))).map((b) => b.length), [500, 500, 200]);
assert.deepEqual(E.batches([{ t: 'x'.repeat(900) }, { t: 'x'.repeat(900) }, { t: 'y' }], 500, 1000).map((b) => b.length), [1, 2]);

// ── Migration on a phone that already has saves (schema as of 0.2.2) ────

{
  const db = openDb(2);
  db.runSync(`INSERT INTO items (id, type, status, tags, created, deleted, media) VALUES ('old1', 'image', 'ready', '["a"]', 100, NULL, 'file:///m/old1.img'), ('old2', 'quote', 'ready', '[]', 200, 900, NULL)`);
  db.runSync(`INSERT INTO boards (id, name, created) VALUES ('b', 'Refs', 50)`);
  db.runSync(`INSERT INTO board_items (board_id, item_id, added) VALUES ('b', 'old1', 300)`);
  db.raw.exec(MIGRATIONS[2]);
  assert.deepEqual({ ...item(db, 'old1') }, { ...item(db, 'old1'), updated: 100, dirty: 1, media: 'file:///m/old1.img', tags: '["a"]' });
  assert.equal(item(db, 'old2').updated, 900, 'a trashed row takes its trash time');
  assert.deepEqual(db.getFirstSync('SELECT updated, deleted, dirty FROM boards'), { updated: 300, deleted: null, dirty: 1 });
  assert.deepEqual(members(db, 'b'), ['old1']);
}

// ── Push rewrites local media; pull applies last-write-wins; cursors ─────

function fakeDeps(db, pages = {}) {
  const posted = { items: [], boards: [] };
  const uploads = [];
  const cursors = {};
  const asked = [];
  let n = 0;
  const d = {
    db,
    newId: () => `up${++n}`,
    cursor: { get: (t) => cursors[t] ?? null, set: (t, c) => { cursors[t] = c; } },
    media: {
      exists: (uri) => uri !== 'file:///gone.jpg',
      async upload(uri, id, mime) { if (uri === 'file:///gone.jpg') return 'missing'; uploads.push({ uri, id, mime }); return 'ok'; },
      async download(path) { return `file:///dl/${path.slice(E.MEDIA.length)}`; },
    },
    async api(path, init = {}) {
      if (init.method === 'POST') { posted[path.slice(4)].push(...init.body[path.slice(4)]); return { cursor: '99' }; }
      asked.push(path);
      const [table, since] = path.slice(4).split('?since=');
      const list = pages[table] ?? [];
      const at = list.findIndex((p) => p.after === (since ?? null));
      return at < 0 ? { [table]: [], cursor: since ?? '0' } : { [table]: list[at].rows, cursor: list[at].cursor };
    },
  };
  return { d, posted, uploads, cursors, asked };
}

// Web and desktop drops: a data: URL and a stash-media:// file upload like a phone's file:// (they once went up without media).
{
  const db = openDb();
  local.insert(db, { id: 'w1', type: 'image', media: 'data:image/jpeg;base64,AAAA' }, 1000);
  local.insert(db, { id: 'w2', type: 'image', media: 'stash-media://localhost/a1.png' }, 1001);
  const f = fakeDeps(db);
  await E.pushItems(f.d);
  assert.deepEqual(f.uploads.map((u) => u.uri), ['data:image/jpeg;base64,AAAA', 'stash-media://localhost/a1.png']);
  const sent = Object.fromEntries(f.posted.items.map((x) => [x.id, x]));
  assert.ok(sent.w1.media?.startsWith('/v1/media/') && sent.w2.media?.startsWith('/v1/media/'));
}

{
  const db = openDb();
  local.insert(db, { id: 'i1', type: 'image', media: 'file:///m/i1.img' }, 1000);
  local.insert(db, { id: 'i2', type: 'video', media: 'file:///m/i2-poster.jpg', file: 'file:///m/i2.mp4' }, 1001);
  local.insert(db, { id: 'i3', type: 'image', media: 'file:///gone.jpg' }, 1002);
  local.insert(db, { id: 'i4', type: 'link', url: 'https://a.com', media: 'https://cdn.a.com/og.png' }, 1003);
  local.board(db, 'b1', 'Refs', 1004);
  local.add(db, 'b1', 'i2', 1005);
  local.add(db, 'b1', 'i1', 1006);
  db.runSync("UPDATE boards SET cover = 'i1' WHERE id = 'b1'");
  const f = fakeDeps(db);
  await E.pushItems(f.d);
  await E.pushBoards(f.d);
  assert.deepEqual(f.uploads.map((u) => [u.uri, u.mime]), [
    ['file:///m/i1.img', 'image/jpeg'], ['file:///m/i2-poster.jpg', 'image/jpeg'], ['file:///m/i2.mp4', 'video/mp4'],
  ]);
  const sent = Object.fromEntries(f.posted.items.map((s) => [s.id, s]));
  assert.equal(sent.i1.media, '/v1/media/up1');
  assert.deepEqual([sent.i2.media, sent.i2.file], ['/v1/media/up2', '/v1/media/up3']);
  assert.equal(sent.i3.media, null, 'a missing local file goes up without media');
  assert.equal(sent.i4.media, 'https://cdn.a.com/og.png');
  assert.equal(item(db, 'i1').media, 'file:///m/i1.img', 'the local row keeps its file');
  assert.equal(db.getFirstSync('SELECT COUNT(*) AS n FROM items WHERE dirty = 1').n, 0);
  assert.deepEqual(f.posted.boards[0].items, ['i2', 'i1'], 'members oldest first');
  assert.equal(f.posted.boards[0].cover, 'i1', 'a pinned cover goes up with its board');
  // An edit re-dirties; the next push reuses the upload.
  local.update(db, 'i1', { title: 'New' }, 2000);
  await E.pushItems(f.d);
  assert.equal(f.uploads.length, 3);
  assert.equal(f.posted.items.at(-1).media, '/v1/media/up1');

  // Pull, two pages then empty, from our own cursor.
  const remote = (id, updated, extra = {}) => ({ id, type: 'image', status: 'ready', url: null, title: null, text: null, author: null, handle: null,
    source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, readMin: null, tags: [], note: null, created: 1, updated, deleted: null, ...extra });
  local.update(db, 'i4', { title: 'mine, newer' }, 5000);
  const g = fakeDeps(db, {
    items: [
      { after: null, cursor: '2', rows: [remote('i1', 1500, { title: 'older' }), remote('i1', 2000, { title: 'New', media: '/v1/media/up1' })] },
      { after: '2', cursor: '4', rows: [remote('i4', 4000, { title: 'theirs, older' }), remote('r1', 3000, { media: '/v1/media/zz', tags: ['x'] })] },
    ],
    boards: [{ after: null, cursor: '7', rows: [
      { id: 'b2', name: 'From desktop', description: null, created: 1, updated: 3000, deleted: null, cover: 'r1', items: ['r1', 'unknown', 'i1'] },
      { id: 'b1', name: 'Refs', description: null, created: 1004, updated: 9000, deleted: 9000, items: [] },
    ] }],
  });
  const changed = await E.pullItems(g.d);
  assert.equal(changed, 1, 'only r1 is new: i1 came back equal, i4 is older than ours');
  assert.deepEqual(g.asked, ['/v1/items', '/v1/items?since=2', '/v1/items?since=4']);
  assert.equal(g.cursors.items, '4');
  assert.equal(item(db, 'i1').media, 'file:///m/i1.img');
  assert.equal(item(db, 'i4').title, 'mine, newer');
  // The same version of i1 comes back again with the library's progress on it: scan and sorted land, nothing else moves.
  assert.equal(E.applyItem(g.d, { ...remote('i1', 2000, { title: 'New', media: '/v1/media/up1' }), scan: 'pending', sorted: 0 }), true);
  assert.deepEqual(db.getFirstSync("SELECT scan, sorted, title, dirty FROM items WHERE id = 'i1'"), { scan: 'pending', sorted: 0, title: 'New', dirty: 0 });
  assert.equal(E.applyItem(g.d, { ...remote('i1', 2000, { title: 'New', media: '/v1/media/up1' }), scan: 'done', sorted: 1, seen: 'A lake' }), true);
  assert.equal(E.applyItem(g.d, { ...remote('i1', 2000, { title: 'New', media: '/v1/media/up1' }), scan: 'done', sorted: 1 }), false, 'nothing new: no change, and the notes it has stay');
  assert.deepEqual(db.getFirstSync("SELECT scan, sorted, seen FROM items WHERE id = 'i1'"), { scan: 'done', sorted: 1, seen: 'A lake' });
  assert.equal(item(db, 'i4').dirty, 1, 'still ours to push');
  assert.deepEqual([item(db, 'r1').media, item(db, 'r1').dirty, item(db, 'r1').tags], ['/v1/media/zz', 0, '["x"]']);
  await E.pullBoards(g.d);
  assert.deepEqual(members(db, 'b2'), ['r1', 'i1'], 'members this device lacks are left out');
  assert.equal(db.getFirstSync("SELECT cover FROM boards WHERE id = 'b2'").cover, 'r1', 'a pulled board keeps its pinned cover');
  assert.equal(db.getFirstSync("SELECT deleted FROM boards WHERE id = 'b1'").deleted, 9000);
  assert.deepEqual(members(db, 'b1'), [], 'a board tombstone drops its memberships');
  assert.equal(item(db, 'i2').id, 'i2', 'items outlive their deleted board');
  // A newer remote row wins over a dirty local one.
  const h = fakeDeps(db, { items: [{ after: '4', cursor: '5', rows: [remote('i4', 6000, { title: 'theirs, newer' })] }] });
  h.cursors.items = '4';
  await E.pullItems(h.d);
  assert.deepEqual([item(db, 'i4').title, item(db, 'i4').dirty], ['theirs, newer', 0]);
  // Library media fills in locally without re-dirtying.
  assert.deepEqual(E.pendingMedia(db), ['/v1/media/zz']);
  await E.fetchMedia(h.d, new Set());
  assert.deepEqual([item(db, 'r1').media, item(db, 'r1').dirty], ['file:///dl/zz', 0]);
  assert.equal(db.getFirstSync("SELECT uri FROM sync_media WHERE path = '/v1/media/zz'").uri, 'file:///dl/zz');
}
// ── Jev's board marks: the device files the item, once, and only with the switch on ─────

{
  const db = openDb();
  local.insert(db, { id: 'i1' }, 1000);
  local.insert(db, { id: 'i2' }, 1000);
  local.insert(db, { id: 'i3' }, 1000);
  db.runSync('UPDATE items SET dirty = 0');
  const srv = (id, filedTo, extra = {}) => ({ id, type: 'link', status: 'ready', tags: [], created: 1000, updated: 5000, deleted: null, filedTo, ...extra });
  const pages = {
    items: [{ after: null, cursor: '1', rows: [srv('i1', 'b1'), srv('i2', 'gone'), srv('i3', 'b1', { deleted: 4000 })] }],
    boards: [{ after: null, cursor: '1', rows: [{ id: 'b1', name: 'Pricing', description: null, created: 900, updated: 900, deleted: null, items: [] }] }],
  };
  const off = fakeDeps(openDb(), pages);
  local.insert(off.d.db, { id: 'i1' }, 1000);
  off.d.fileSaves = () => false;
  assert.equal((await E.syncOnce(off.d)).filed, 0, 'switch off: nothing filed');

  const f = fakeDeps(db, pages);
  let shown = null;
  f.d.fileSaves = () => true;
  f.d.onFiled = (x) => { shown = x; };
  const r = await E.syncOnce(f.d);
  assert.equal(r.filed, 1, 'board that arrived in the same round is found; unknown board and trashed item skipped');
  assert.deepEqual(shown, [{ itemId: 'i1', boardId: 'b1', boardName: 'Pricing' }]);
  assert.deepEqual(members(db, 'b1'), ['i1']);
  assert.equal(db.getFirstSync('SELECT dirty FROM boards WHERE id = ?', 'b1').dirty, 1, 'the board pushes its new member');
  assert.equal(item(db, 'i1').dirty, 1, "the item pushes too, which drops the Worker's mark");
  assert.ok(item(db, 'i1').updated > 5000);

  assert.deepEqual(E.fileMarked(f.d, new Map([['i1', 'b1']])), [], 'already on the board: not filed twice');
}

console.log('sync: pure logic, migration, push/pull/media, filing ok');

// ── End to end: two fake devices against a local Worker ──────────────────

if (process.argv.includes('--e2e')) await e2e();

async function e2e() {
  const worker = here('../../worker');
  const state = mkdtempSync(join(tmpdir(), 'stash-sync-'));
  const port = 8790 + Math.floor(Math.random() * 200);
  const base = `http://localhost:${port}`;
  const wrangler = join(worker, 'node_modules/.bin/wrangler');
  const mig = spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { cwd: worker, env: { ...process.env, CI: '1' }, encoding: 'utf8' });
  assert.equal(mig.status, 0, mig.stderr);
  const proc = spawn(wrangler, ['dev', '--local', '--port', String(port), '--persist-to', state, '--show-interactive-dev-session=false'], { cwd: worker, stdio: 'ignore' });
  try {
    for (let t = 0; ; t++) {
      if (await fetch(`${base}/v1/devices`).then(() => true, () => false)) break;
      if (t > 120) throw new Error('local Worker did not start');
      await new Promise((r) => setTimeout(r, 500));
    }
    await devices(base, state);
    console.log(`sync e2e: two devices against the local Worker (${base}) ok`);
  } finally {
    proc.kill();
    rmSync(state, { recursive: true, force: true });
  }
}

async function devices(base, state) {
  const device = (key, name) => {
    const db = openDb();
    const dir = join(state, name);
    spawnSync('mkdir', ['-p', dir]);
    const cursors = {};
    let n = 0;
    return {
      db, dir, key,
      deps: {
        db,
        newId: () => `${name}${Date.now().toString(36)}${++n}`,
        api: (path, init) => E.request(base, path, { ...init, key }),
        cursor: { get: (t) => cursors[t] ?? null, set: (t, c) => { cursors[t] = c; } },
        media: {
          exists: (uri) => existsSync(fileURLToPath(uri)),
          async upload(uri, id, mime) {
            const res = await fetch(`${base}${E.MEDIA}${id}`, { method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': mime }, body: readFileSync(fileURLToPath(uri)) });
            return res.ok ? 'ok' : 'refused';
          },
          async download(path) {
            const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${key}` } });
            if (res.status === 404) throw new E.SyncError(404, 'not_found', '');
            const file = join(dir, path.slice(E.MEDIA.length));
            writeFileSync(file, Buffer.from(await res.arrayBuffer()));
            return pathToFileURL(file).href;
          },
        },
      },
    };
  };

  // Pairing: the first device makes the library, the second claims a code from it.
  const first = await E.request(base, '/v1/library', { method: 'POST', body: { deviceName: 'Phone', kind: 'phone' } });
  const { code } = await E.request(base, '/v1/pair', { method: 'POST', key: first.deviceKey });
  const second = await E.request(base, '/v1/pair/claim', { method: 'POST', body: { code: code.toLowerCase(), deviceName: 'Desk', kind: 'desktop' } });
  await assert.rejects(E.request(base, '/v1/pair/claim', { method: 'POST', body: { code, deviceName: 'X', kind: 'desktop' } }), (e) => e.status === 410);
  const A = device(first.deviceKey, 'a');
  const B = device(second.deviceKey, 'b');

  // A saves a picture into a board.
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a3c80000000049454e44ae426082', 'hex');
  writeFileSync(join(A.dir, 'p1.img'), png);
  const t0 = Date.now() - 10_000;
  local.insert(A.db, { id: 'p1', type: 'image', media: pathToFileURL(join(A.dir, 'p1.img')).href, tags: ['Refs'] }, t0);
  local.board(A.db, 'bd', 'Moodboard', t0);
  local.add(A.db, 'bd', 'p1', t0 + 1);
  assert.deepEqual(await E.syncOnce(A.deps), { pushed: 2, pulled: 0, filed: 0 }, 'A\'s own rows come back once and are skipped');

  const onServer = (await E.request(base, '/v1/items', { key: A.key })).items[0];
  assert.match(onServer.media, /^\/v1\/media\/a/, 'the library copy points at the upload');
  assert.equal(item(A.db, 'p1').media.startsWith('file://'), true, 'A keeps its file');

  // B pulls it, the board and its membership, then downloads the picture.
  assert.deepEqual(await E.syncOnce(B.deps), { pushed: 0, pulled: 2, filed: 0 });
  assert.equal(item(B.db, 'p1').media, onServer.media);
  assert.deepEqual(members(B.db, 'bd'), ['p1']);
  assert.equal(await E.fetchMedia(B.deps, new Set()), 1);
  assert.deepEqual(readFileSync(fileURLToPath(item(B.db, 'p1').media)), png);

  // Last write wins on updated, whichever device syncs first.
  local.update(A.db, 'p1', { title: 'A, older' }, t0 + 100);
  local.update(B.db, 'p1', { title: 'B, newer' }, t0 + 200);
  await E.syncOnce(B.deps);
  await E.syncOnce(A.deps);
  assert.equal(item(A.db, 'p1').title, 'B, newer');
  local.update(A.db, 'p1', { title: 'A, newest' }, t0 + 300);
  await E.syncOnce(A.deps);
  await E.syncOnce(B.deps);
  assert.equal(item(B.db, 'p1').title, 'A, newest');
  assert.equal(item(B.db, 'p1').media.startsWith('file://'), true, 'B keeps its downloaded file across edits');
  const pushedByB = (await E.request(base, '/v1/items', { key: B.key })).items.find((i) => i.id === 'p1');
  assert.equal(pushedByB.media, onServer.media);

  // Trash and board deletes travel as tombstones.
  local.trash(B.db, 'p1', t0 + 400);
  await E.syncOnce(B.deps);
  await E.syncOnce(A.deps);
  assert.equal(item(A.db, 'p1').deleted, t0 + 400);
  local.deleteBoard(A.db, 'bd', t0 + 500);
  await E.syncOnce(A.deps);
  await E.syncOnce(B.deps);
  assert.deepEqual(B.db.getFirstSync("SELECT deleted FROM boards WHERE id = 'bd'"), { deleted: t0 + 500 });
  assert.deepEqual(members(B.db, 'bd'), []);

  // Forgetting B revokes its key.
  await E.request(base, `/v1/devices/${second.deviceId}`, { method: 'DELETE', key: A.key });
  await assert.rejects(E.syncOnce(B.deps), (e) => e.status === 401);
  const list = (await E.request(base, '/v1/devices', { key: A.key })).devices;
  assert.deepEqual(list.map((d) => [d.name, d.current]), [['Phone', true]]);
}
