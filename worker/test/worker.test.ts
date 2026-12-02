// Runs the Worker inside workerd with local D1 and R2 (Miniflare). The tests share
// one database and run in order: each builds on the devices made above it. Library A
// is the one key1 and key2 belong to; the last block adds others and checks isolation.
import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env, type Item } from '../src/index';
import { fromSyndication, xToken } from '../src/unfurl';
import samples from './x-samples.json';

const BASE = 'http://stash.test';
type Opts = { key?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string>; env?: Partial<Env> };

async function send(method: string, path: string, o: Opts = {}) {
  const headers = new Headers(o.headers);
  if (o.key) headers.set('authorization', `Bearer ${o.key}`);
  let body = o.raw;
  if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    headers.set('content-type', 'application/json');
  }
  return worker.fetch(new Request(BASE + path, { method, headers, body }), o.env ? { ...env, ...o.env } : env);
}

async function call(method: string, path: string, o: Opts = {}) {
  const res = await send(method, path, o);
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, text, headers: res.headers };
}

const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, type: 'link', status: 'ready', url: `https://example.com/${id}`, title: id, text: null, author: null,
  handle: null, source: 'example.com', media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null,
  readMin: null, tags: [], note: null, created: 1000, updated: 1000, deleted: null, ...over,
});

/** Mocks outbound fetch. Each route is a URL prefix; anything else fails the test. */
function web(routes: Record<string, (req: Request) => Response | Promise<Response>>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = new Request(input as RequestInfo, init);
    const hit = Object.keys(routes).sort((a, b) => b.length - a.length).find((k) => req.url.startsWith(k));
    if (!hit) throw new Error(`unexpected fetch ${req.url}`);
    return routes[hit](req);
  });
}
const html = (s: string, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/html' } });

afterEach(() => { vi.restoreAllMocks(); });

let recovery = '';
let key1 = '';
let id1 = '';
let key2 = '';
let id2 = '';
const head = async () => (await call('POST', '/v1/items', { key: key1, body: { items: [] } })).data.cursor as string;

describe('library and devices', () => {
  it('rejects a bad first-device body without creating the library', async () => {
    expect((await call('POST', '/v1/library', { body: { deviceName: 'Pixel', kind: 'toaster' } })).status).toBe(400);
    expect((await call('POST', '/v1/library', { body: { kind: 'phone' } })).status).toBe(400);
  });

  it('creates a library and stores only the key hash', async () => {
    const r = await call('POST', '/v1/library', { body: { deviceName: 'Pixel', kind: 'phone' } });
    expect(r.status).toBe(201);
    expect(r.data.deviceKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    key1 = r.data.deviceKey;
    id1 = r.data.deviceId;
    recovery = r.data.recoveryCode;
    expect(recovery).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/);
    const row = await env.DB.prepare('SELECT key_hash FROM devices WHERE id = ?').bind(id1).first<{ key_hash: string }>();
    expect(row!.key_hash).toBe(await sha256(key1));
    expect(JSON.stringify(row)).not.toContain(key1);

    // Starting fresh again makes a second, separate library (no more 409).
    const again = await call('POST', '/v1/library', { body: { deviceName: 'Other', kind: 'desktop' } });
    expect(again.status).toBe(201);
    const libs = await env.DB.prepare('SELECT library FROM devices WHERE id IN (?, ?)').bind(id1, again.data.deviceId).all<{ library: string }>();
    expect(new Set(libs.results.map((r) => r.library)).size).toBe(2);
  });

  it('requires a valid device key everywhere else', async () => {
    expect((await call('GET', '/v1/items')).status).toBe(401);
    expect((await call('GET', '/v1/items', { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
    expect((await call('GET', '/v1/items', { key: 'A'.repeat(43) })).status).toBe(401);
    expect((await call('POST', '/v1/pair')).status).toBe(401);
    expect((await call('PUT', '/v1/media/x', { raw: 'x', headers: { 'content-type': 'image/png' } })).status).toBe(401);
    expect((await call('POST', '/v1/save', { body: { text: 'hi' } })).status).toBe(401);
    const ok = await call('GET', '/v1/items', { key: key1 });
    expect(ok.status).toBe(200);
    expect(ok.data).toEqual({ items: [], cursor: '0' });
  });

  it('pairs a second device with a single-use code', async () => {
    const p = await call('POST', '/v1/pair', { key: key1 });
    expect(p.status).toBe(200);
    expect(p.data.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(p.data.expiresAt - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(p.data.expiresAt - Date.now()).toBeLessThanOrEqual(10 * 60_000);

    // Typed loosely: lower case, no dash.
    const typed = p.data.code.replace('-', '').toLowerCase();
    const c = await call('POST', '/v1/pair/claim', { body: { code: typed, deviceName: 'MacBook', kind: 'desktop' } });
    expect(c.status).toBe(200);
    key2 = c.data.deviceKey;
    id2 = c.data.deviceId;
    expect(key2).not.toBe(key1);

    const list = await call('GET', '/v1/devices', { key: key2 });
    expect(list.data.devices.map((d: { name: string }) => d.name)).toEqual(['Pixel', 'MacBook']);
    expect(list.data.devices.find((d: { current: boolean }) => d.current).id).toBe(id2);
    expect(list.data.devices[0]).toMatchObject({ kind: 'phone', created: expect.any(Number), lastSeen: expect.any(Number) });

    const reuse = await call('POST', '/v1/pair/claim', { body: { code: p.data.code, deviceName: 'Again', kind: 'extension' } });
    expect(reuse.status).toBe(410);
  });

  it('renames the calling device only', async () => {
    expect((await call('PATCH', '/v1/devices/me', { key: key2, body: { name: '  Studio Mac ' } })).data).toEqual({ name: 'Studio Mac' });
    const names = (await call('GET', '/v1/devices', { key: key1 })).data.devices.map((d: { name: string }) => d.name);
    expect(names).toEqual(['Pixel', 'Studio Mac']);
    expect((await call('PATCH', '/v1/devices/me', { key: key2, body: { name: ' ' } })).status).toBe(400);
    expect((await call('PATCH', '/v1/devices/me', { body: { name: 'x' } })).status).toBe(401);
    await call('PATCH', '/v1/devices/me', { key: key2, body: { name: 'MacBook' } });
  });

  it('refuses bad, malformed and expired codes', async () => {
    const claim = (code: string) => call('POST', '/v1/pair/claim', { body: { code, deviceName: 'X', kind: 'extension' } });
    expect((await claim('ABCD-EFGH')).status).toBe(404);
    expect((await claim('short')).status).toBe(400);
    const expired = 'ZZZZ9999';
    await env.DB.prepare('INSERT INTO pair_codes (code_hash, created_by, expires) VALUES (?, ?, ?)')
      .bind(await sha256(expired), id1, Date.now() - 1).run();
    const r = await claim('zzzz-9999');
    expect(r.status).toBe(410);
    expect(r.data.error).toBe('code_expired');
  });

  it('lets a device in with the recovery code until a new one replaces it', async () => {
    const lib = await env.DB.prepare('SELECT recovery_hash AS h FROM libraries WHERE id = (SELECT library FROM devices WHERE id = ?)')
      .bind(id1).first<{ h: string }>();
    expect(lib!.h).toBe(await sha256(recovery.replace(/-/g, '')));
    const claim = (code: string) => call('POST', '/v1/pair/claim', { body: { code, deviceName: 'Rescued', kind: 'desktop' } });
    const a = await claim(recovery.toLowerCase());
    expect(a.status).toBe(200);
    expect((await call('GET', '/v1/recovery', { key: a.data.deviceKey })).data.made).toEqual(expect.any(Number));
    expect((await call('POST', '/v1/recovery')).status).toBe(401);

    const n = await call('POST', '/v1/recovery', { key: a.data.deviceKey });
    expect(n.data.code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect((await claim(recovery)).status).toBe(404);
    const b = await claim(n.data.code);
    expect(b.status).toBe(200);
    recovery = n.data.code;
    for (const k of [a, b]) await call('DELETE', `/v1/devices/${k.data.deviceId}`, { key: key1 });
  });

  it('rate-limits wrong codes per IP', async () => {
    const headers = { 'cf-connecting-ip': '203.0.113.7' };
    for (let i = 0; i < 10; i++) {
      const r = await call('POST', '/v1/pair/claim', { headers, body: { code: `WRNG-${String(i).padStart(4, '0')}`, deviceName: 'X', kind: 'phone' } });
      expect(r.status).toBe(404);
    }
    const good = (await call('POST', '/v1/pair', { key: key1 })).data.code;
    const blocked = await call('POST', '/v1/pair/claim', { headers, body: { code: good, deviceName: 'X', kind: 'phone' } });
    expect(blocked.status).toBe(429);
    // Another IP is unaffected, and the code is still good.
    const other = await call('POST', '/v1/pair/claim', { headers: { 'cf-connecting-ip': '198.51.100.2' }, body: { code: good, deviceName: 'Chrome', kind: 'extension' } });
    expect(other.status).toBe(200);
    await call('DELETE', `/v1/devices/${other.data.deviceId}`, { key: key1 });
  });

  it('allows CORS only for the extension, Tauri, localhost and configured origins', async () => {
    const origin = async (o: string, extra?: Partial<Env>) =>
      (await send('OPTIONS', '/v1/items', { headers: { origin: o }, env: extra })).headers.get('access-control-allow-origin');
    expect(await origin('chrome-extension://abcdefghijklmnopabcdefghijklmnop')).toBe('chrome-extension://abcdefghijklmnopabcdefghijklmnop');
    expect(await origin('tauri://localhost')).toBe('tauri://localhost');
    expect(await origin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(await origin('https://evil.example')).toBeNull();
    expect(await origin('http://localhost.evil.example')).toBeNull();
    expect(await origin('https://stash.example.com', { ALLOWED_ORIGINS: 'https://stash.example.com' })).toBe('https://stash.example.com');
    const r = await send('GET', '/v1/items', { key: key1, headers: { origin: 'http://localhost:8081' } });
    expect(r.headers.get('access-control-allow-origin')).toBe('http://localhost:8081');
  });

  it('serves the same routes under /api, as deployed', async () => {
    expect((await call('GET', '/api/v1/devices', { key: key1 })).status).toBe(200);
    expect((await call('GET', '/api/v1/devices')).status).toBe(401);
    expect((await call('GET', '/apiv1/devices', { key: key1 })).status).toBe(404);
  });
});

describe('items and boards', () => {
  it('upserts with last write wins on updated', async () => {
    const start = await head();
    await call('POST', '/v1/items', { key: key1, body: { items: [item('lww', { title: 'first', updated: 1000 })] } });
    let r = await call('GET', `/v1/items?since=${start}`, { key: key2 });
    expect(r.data.items).toHaveLength(1);
    expect(r.data.items[0]).toMatchObject({ id: 'lww', title: 'first', updated: 1000, deleted: null });
    const afterFirst = r.data.cursor;

    // Older and equal writes lose, and don't show up as changes.
    await call('POST', '/v1/items', { key: key2, body: { items: [item('lww', { title: 'stale', updated: 900 })] } });
    await call('POST', '/v1/items', { key: key2, body: { items: [item('lww', { title: 'tie', updated: 1000 })] } });
    r = await call('GET', `/v1/items?since=${afterFirst}`, { key: key1 });
    expect(r.data.items).toEqual([]);
    expect(r.data.cursor).toBe(afterFirst);

    const w = await call('POST', '/v1/items', { key: key2, body: { items: [item('lww', { title: 'second', updated: 2000, tags: ['Motion', 'motion'] })] } });
    r = await call('GET', `/v1/items?since=${afterFirst}`, { key: key1 });
    expect(r.data.items.map((i: Item) => i.title)).toEqual(['second']);
    expect(r.data.items[0].tags).toEqual(['motion']);
    expect(w.data.cursor).toBe(r.data.cursor);
  });

  it('pages with the since cursor, oldest first, 500 at a time', async () => {
    const start = await head();
    const ids = Array.from({ length: 1001 }, (_, i) => `p${String(i).padStart(4, '0')}`);
    for (let i = 0; i < ids.length; i += 500) {
      const r = await call('POST', '/v1/items', { key: key1, body: { items: ids.slice(i, i + 500).map((id) => item(id)) } });
      expect(r.status).toBe(200);
    }
    const seen: string[] = [];
    let cursor = start;
    const sizes: number[] = [];
    for (;;) {
      const r = await call('GET', `/v1/items?since=${cursor}`, { key: key2 });
      sizes.push(r.data.items.length);
      if (!r.data.items.length) {
        expect(r.data.cursor).toBe(cursor);
        break;
      }
      seen.push(...r.data.items.map((i: Item) => i.id));
      cursor = r.data.cursor;
    }
    expect(sizes).toEqual([500, 500, 1, 0]);
    expect(seen).toEqual(ids);
    expect((await call('GET', '/v1/items?since=abc', { key: key1 })).status).toBe(400);
    expect((await call('POST', '/v1/items', { key: key1, body: { items: ids.concat('x').map((id) => item(id)) } })).status).toBe(400);
  });

  it('syncs tombstones', async () => {
    const start = await head();
    await call('POST', '/v1/items', { key: key2, body: { items: [item('lww', { title: 'second', updated: 3000, deleted: 3000 })] } });
    const r = await call('GET', `/v1/items?since=${start}`, { key: key1 });
    expect(r.data.items).toHaveLength(1);
    expect(r.data.items[0]).toMatchObject({ id: 'lww', deleted: 3000 });
  });

  it('validates item fields', async () => {
    const push = (it: unknown) => call('POST', '/v1/items', { key: key1, body: { items: [it] } });
    expect((await push(item('f1', { media: 'file:///data/user/0/app.stash/files/media/x.img' }))).status).toBe(400);
    expect((await push(item('f2', { file: 'javascript:alert(1)' }))).status).toBe(400);
    expect((await push(item('f3', { type: 'gif' as never }))).status).toBe(400);
    expect((await push(item('f4', { updated: Date.now() + 7 * 86_400_000 }))).status).toBe(400);
    expect((await push(item('bad id!')))).toMatchObject({ status: 400 });
    expect((await push({ ...item('f5'), tags: 'motion' })).status).toBe(400);
    expect((await call('POST', '/v1/items', { key: key1, body: { items: 'nope' } })).status).toBe(400);
    const ok = await push(item('f6', { media: '/v1/media/pic1', file: 'https://cdn.example.com/v.mp4' }));
    expect(ok.status).toBe(200);
  });

  it('keeps the ThumbHash with the item', async () => {
    const start = await head();
    const thumb = '3OcRJYB4d3h/iIeHeEh3eIhw+j2w';
    expect((await call('POST', '/v1/items', { key: key1, body: { items: [item('th1', { thumb, updated: 5000 })] } })).status).toBe(200);
    const r = await call('GET', `/v1/items?since=${start}`, { key: key2 });
    expect(r.data.items.find((i: Item) => i.id === 'th1')).toMatchObject({ thumb });
    expect((await call('POST', '/v1/items', { key: key1, body: { items: [item('th2', { thumb: 'x'.repeat(101) })] } })).status).toBe(400);
  });

  it('syncs boards the same way', async () => {
    const board = { id: 'b1', name: 'Paywalls', description: 'Upgrade screens', created: 1000, updated: 1000, deleted: null, cover: null, items: ['f6'] };
    const w = await call('POST', '/v1/boards', { key: key1, body: { boards: [board] } });
    expect(w.status).toBe(200);
    await call('POST', '/v1/boards', { key: key2, body: { boards: [{ ...board, name: 'Old', updated: 500 }] } });
    const r = await call('GET', '/v1/boards?since=0', { key: key2 });
    expect(r.data.boards).toEqual([board]);
    // A pinned cover is stored with the board; one that is not an id is refused.
    await call('POST', '/v1/boards', { key: key1, body: { boards: [{ ...board, cover: 'f6', updated: 2000 }] } });
    expect((await call('GET', '/v1/boards?since=0', { key: key2 })).data.boards[0].cover).toBe('f6');
    expect((await call('POST', '/v1/boards', { key: key1, body: { boards: [{ ...board, cover: 'no spaces', updated: 3000 }] } })).status).toBe(400);
    expect(r.data.cursor).toBe(w.data.cursor);
  });
});

describe('media', () => {
  it('stores and serves files from R2', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const put = await call('PUT', '/v1/media/pic1', { key: key1, raw: bytes, headers: { 'content-type': 'image/png' } });
    expect(put.status).toBe(200);
    expect(put.data).toEqual({ path: '/v1/media/pic1' });

    const res = await send('GET', '/v1/media/pic1', { key: key2 });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);

    expect((await call('PUT', '/v1/media/page', { key: key1, raw: '<script>', headers: { 'content-type': 'text/html' } })).status).toBe(400);
    expect((await call('PUT', '/v1/media/svg', { key: key1, raw: '<svg/>', headers: { 'content-type': 'image/svg+xml' } })).status).toBe(400);
    expect((await call('PUT', '/v1/media/a%2F..%2Fb', { key: key1, raw: 'x', headers: { 'content-type': 'image/png' } })).status).toBe(400);
    expect((await call('GET', '/v1/media/missing', { key: key1 })).status).toBe(404);
    expect((await call('GET', '/v1/media/pic1')).status).toBe(401);
  });
});

describe('saving', () => {
  const article = `<html><head>
    <meta property="og:title" content="Paywalls that don&#39;t annoy">
    <meta property="og:description" content="A guide to onboarding and paywall design">
    <meta property="og:type" content="article">
    <meta property="og:image" content="/cover.jpg">
    <link rel="icon" href="/favicon.png">
  </head><body><p>${'word '.repeat(460)}</p></body></html>`;

  it('unfurls, classifies and dedupes on the cleaned URL', async () => {
    const spy = web({ 'https://blog.example.com/': () => html(article) });
    const start = await head();
    const first = await call('POST', '/v1/save', { key: key1, body: { url: 'https://blog.example.com/post/1?id=7&utm_source=x&fbclid=abc', source: 'Chrome' } });
    expect(first.status).toBe(200);
    expect(first.data.status).toBe('saved');
    expect(first.data.item).toMatchObject({
      url: 'https://blog.example.com/post/1?id=7', type: 'article', status: 'ready', source: 'blog.example.com',
      title: "Paywalls that don't annoy", media: 'https://blog.example.com/cover.jpg', icon: 'https://blog.example.com/favicon.png', readMin: 2,
    });
    expect(first.data.item.tags).toEqual(['onboarding', 'paywall']);
    expect(first.data.classification.engine).toBe('rules');
    expect(spy.mock.calls[0][0]).toBe('https://blog.example.com/post/1?id=7');

    const again = await call('POST', '/v1/save', { key: key2, body: { url: 'https://blog.example.com/post/1?utm_medium=y&id=7' } });
    expect(again.data.status).toBe('duplicate');
    expect(again.data.item.id).toBe(first.data.item.id);
    expect(spy).toHaveBeenCalledTimes(1);

    // The saved item syncs like any other.
    const pulled = await call('GET', `/v1/items?since=${start}`, { key: key2 });
    expect(pulled.data.items.some((i: Item) => i.id === first.data.item.id)).toBe(true);

    // Once it's in Trash, saving it again makes a new item.
    await call('POST', '/v1/items', { key: key1, body: { items: [{ ...first.data.item, deleted: Date.now(), updated: Date.now() }] } });
    const fresh = await call('POST', '/v1/save', { key: key1, body: { url: 'https://blog.example.com/post/1?id=7' } });
    expect(fresh.data.status).toBe('saved');
    expect(fresh.data.item.id).not.toBe(first.data.item.id);
  });

  it('keeps a link whose page fails to load, marked failed', async () => {
    web({ 'https://down.example.com/': () => html('nope', 503) });
    const r = await call('POST', '/v1/save', { key: key1, body: { url: 'https://down.example.com/x', title: 'Tab title' } });
    expect(r.data.status).toBe('saved');
    expect(r.data.item).toMatchObject({ status: 'failed', type: 'link', title: 'Tab title', url: 'https://down.example.com/x' });
  });

  it('falls back to the rules for text, selections, images and TikTok', async () => {
    const spy = web({
      'https://www.tiktok.com/': () => html(`<script>{"desc":"Paywall animation idea","nickname":"Jo","uniqueId":"jo.design","originCover":"https:\\/\\/p16.tiktokcdn.com\\/cover.jpg"}</script>`),
    });
    const code = await call('POST', '/v1/save', { key: key1, body: { text: 'const add = (a, b) => {\n  return a + b;\n};', source: 'VS Code' } });
    expect(code.data.item).toMatchObject({ type: 'code', url: null, source: 'VS Code' });
    expect(code.data.classification).toEqual({ engine: 'rules', confidence: null, ask: null, board: null });

    const colour = await call('POST', '/v1/save', { key: key1, body: { text: '#ff6600' } });
    expect(colour.data.item.type).toBe('colour');

    const quote = await call('POST', '/v1/save', { key: key1, body: { text: 'Good onboarding gets out of the way.', pageUrl: 'https://essays.example.com/onboarding?utm_source=t', title: 'On onboarding' } });
    expect(quote.data.item).toMatchObject({ type: 'quote', url: 'https://essays.example.com/onboarding', source: 'essays.example.com', title: 'On onboarding' });
    expect(quote.data.item.tags).toEqual(['onboarding']);
    // A second quote from the same page is not a duplicate.
    const quote2 = await call('POST', '/v1/save', { key: key1, body: { text: 'Another line.', pageUrl: 'https://essays.example.com/onboarding' } });
    expect(quote2.data.status).toBe('saved');

    const image = await call('POST', '/v1/save', { key: key1, body: { imageUrl: 'https://cdn.example.com/a.jpg?si=1', pageUrl: 'https://dribbble.com/shots/1-fintech' } });
    expect(image.data.item).toMatchObject({ type: 'image', url: 'https://cdn.example.com/a.jpg', media: 'https://cdn.example.com/a.jpg?si=1', source: 'dribbble.com' });
    expect(image.data.item.tags).toEqual(['fintech']);
    expect((await call('POST', '/v1/save', { key: key1, body: { imageUrl: 'https://cdn.example.com/a.jpg' } })).data.status).toBe('duplicate');

    const tt = await call('POST', '/v1/save', { key: key1, body: { url: 'https://www.tiktok.com/@jo.design/video/123?_r=1&_t=abc' } });
    expect(tt.data.item).toMatchObject({
      type: 'video', url: 'https://www.tiktok.com/@jo.design/video/123', title: 'Paywall animation idea',
      author: 'Jo', handle: '@jo.design', media: 'https://p16.tiktokcdn.com/cover.jpg', source: 'tiktok.com',
    });
    expect(tt.data.item.tags).toEqual(['paywall', 'motion']);
    expect(spy).toHaveBeenCalledTimes(1); // only TikTok; text, quotes and images fetch nothing

    const re = await call('POST', `/v1/items/${code.data.item.id}/classify`, { key: key1 });
    expect(re.status).toBe(200);
    expect(re.data.classification.engine).toBe('rules');
    expect(re.data.item.type).toBe('code');
    expect(re.data.item.updated).toBeGreaterThan(code.data.item.updated);
    expect((await call('POST', '/v1/items/nope/classify', { key: key1 })).status).toBe(404);

    expect((await call('POST', '/v1/save', { key: key1, body: {} })).status).toBe(400);
    expect((await call('POST', '/v1/save', { key: key1, body: { url: 'javascript:alert(1)' } })).status).toBe(400);
  });

  it('uses Jev when TYPESAFE_API_KEY is set, and never leaks the key', async () => {
    const KEY = 'ts-test-secret-key';
    const jevEnv = { TYPESAFE_API_KEY: KEY };
    let answer: (questions: Record<string, { instructions: string }>) => Record<string, unknown> = () => ({});
    let seen: { auth: string | null; body: { model: string; state: unknown; questions: Record<string, { type: string; instructions: string; criteria?: Record<string, string> }> } } | null = null;
    web({
      'https://api.typesafe.ai/v1/systemone': async (req) => {
        const body = await req.json() as NonNullable<typeof seen>['body'];
        seen = { auth: req.headers.get('authorization'), body };
        return Response.json({ model: 'jev-1.14.0', answers: answer(body.questions), usage: { input_tokens: 1, output_tokens: 1 } });
      },
      'https://shots.example.com/': () => html('<meta property="og:title" content="Checkout screen">'),
    });
    const tagKey = (qs: Record<string, { instructions: string }>, word: string) => Object.keys(qs).find((k) => qs[k].instructions.includes(word))!;

    // Confident: Jev's type and tags replace the rules, and a board is suggested.
    answer = (qs) => ({
      type: { type: 'choice', choice: 'design', confidence: 0.92, probabilities: { design: 0.92, link: 0.05, image: 0.03 } },
      [tagKey(qs, 'checkout')]: { type: 'noul', noul: 0.95 },
      [tagKey(qs, 'fintech')]: { type: 'noul', noul: 0.71 },
      [tagKey(qs, 'motion')]: { type: 'noul', noul: 0.4 },
      board: { type: 'choice', choice: 'b1', confidence: 0.9, probabilities: { b1: 0.9, none: 0.1 } },
    });
    const r = await call('POST', '/v1/save', { key: key1, body: { url: 'https://shots.example.com/1' }, env: jevEnv });
    expect(r.data.item).toMatchObject({ type: 'design', tags: ['checkout', 'fintech'] });
    expect(r.data.classification).toEqual({ engine: 'jev', confidence: 0.92, ask: null, board: { id: 'b1', confidence: 0.9 } });
    expect(seen!.auth).toBe(`Bearer ${KEY}`);
    expect(seen!.body.model).toBe('jev-latest');
    expect(seen!.body.questions.type.type).toBe('choice');
    expect(Object.keys(seen!.body.questions.type.criteria!)).toContain('colour');
    expect(seen!.body.questions.board.criteria).toMatchObject({ none: expect.any(String), b1: 'Paywalls: Upgrade screens' });
    expect(Object.values(seen!.body.questions).filter((q) => q.type === 'noul').length).toBeGreaterThanOrEqual(18);
    expect(r.text).not.toContain(KEY);

    // Unsure: the sheet gets the top two to ask between.
    answer = () => ({ type: { type: 'choice', choice: 'post', confidence: 0.45, probabilities: { post: 0.5, video: 0.42, link: 0.08 } } });
    const unsure = await call('POST', `/v1/items/${r.data.item.id}/classify`, { key: key1, env: jevEnv });
    expect(unsure.data.item.type).toBe('post');
    expect(unsure.data.item.tags).toEqual(['checkout', 'fintech']); // kept: they may be the user's
    expect(unsure.data.classification).toMatchObject({ engine: 'jev', confidence: 0.45, ask: ['post', 'video'], board: null });

    // Text stays text whatever Jev says.
    answer = () => ({ type: { type: 'choice', choice: 'article', confidence: 0.9, probabilities: { article: 0.9, quote: 0.1 } } });
    const q = await call('POST', '/v1/save', { key: key1, body: { text: 'Less, but better.', pageUrl: 'https://essays.example.com/rams' }, env: jevEnv });
    expect(q.data.item.type).toBe('quote');
    expect(q.data.classification.ask).toBeNull();

    // Jev down: the rules answer, and the key still never appears.
    vi.restoreAllMocks();
    web({ 'https://api.typesafe.ai/': () => new Response(`bad key ${KEY}`, { status: 401 }) });
    const down = await call('POST', '/v1/save', { key: key1, body: { text: 'select * from items;\n  where id = 1;' }, env: jevEnv });
    expect(down.data.item.type).toBe('code');
    expect(down.data.classification.engine).toBe('rules');
    expect(down.text).not.toContain(KEY);
  });
});

describe('classifying app saves on sync', () => {
  it('asks Jev about a new save once, the first time it syncs ready, and leaves old items alone', async () => {
    const jevEnv = { TYPESAFE_API_KEY: 'ts-test-secret-key' };
    let calls = 0;
    web({
      'https://api.typesafe.ai/v1/systemone': async () => {
        calls++;
        return Response.json({ model: 'jev-1.14.0', answers: { type: { type: 'choice', choice: 'design', confidence: 0.9, probabilities: { design: 0.9, link: 0.1 } } } });
      },
    });
    const now = Date.now();
    const start = await head();

    // Still processing on the device: not asked yet.
    await call('POST', '/v1/items', { key: key1, body: { items: [item('sync1', { status: 'processing', created: now, updated: now })] }, env: jevEnv });
    expect(calls).toBe(0);

    // Ready: asked once, the user's tags stay, and the new type syncs to the other device.
    await call('POST', '/v1/items', { key: key1, body: { items: [item('sync1', { created: now, updated: now + 1, tags: ['mine'] })] }, env: jevEnv });
    expect(calls).toBe(1);
    const r = await call('GET', `/v1/items?since=${start}`, { key: key2 });
    expect(r.data.items.find((i: Item) => i.id === 'sync1')).toMatchObject({ type: 'design', tags: ['mine'] });

    // Pushed again: not asked again. An item older than a day (a library's first sync) is never asked.
    await call('POST', '/v1/items', { key: key1, body: { items: [item('sync1', { created: now, updated: now + 60_000 })] }, env: jevEnv });
    await call('POST', '/v1/items', { key: key1, body: { items: [item('old1', { created: now - 3 * 86_400_000, updated: now })] }, env: jevEnv });
    expect(calls).toBe(1);

    // A pulled item says whether Jev has sorted it: yes once asked, yes when Jev never will (old), no while it waits.
    await call('POST', '/v1/items', { key: key1, body: { items: [item('wait1', { url: 'https://wait.test/a', created: now, updated: now })] } });
    const states = Object.fromEntries((await call('GET', `/v1/items?since=${start}`, { key: key2, env: jevEnv })).data.items.map((i: Item & { sorted?: number }) => [i.id, i.sorted]));
    expect([states.sync1, states.old1, states.wait1]).toEqual([1, 1, 0]);
    expect((await call('GET', `/v1/items?since=${start}`, { key: key2 })).data.items[0]).not.toHaveProperty('sorted'); // no Jev key, nothing to say
  });

  it('marks a save with the board Jev is sure of, for the device to file it', async () => {
    const jevEnv = { TYPESAFE_API_KEY: 'ts-test-secret-key' };
    let sure = 0.9;
    web({
      'https://api.typesafe.ai/v1/systemone': async () => Response.json({ model: 'jev-1.14.0', answers: {
        type: { type: 'choice', choice: 'link', confidence: 0.9, probabilities: { link: 0.9 } },
        board: { type: 'choice', choice: 'pricing', confidence: sure, probabilities: { pricing: sure, none: 1 - sure } },
      } }),
    });
    const now = Date.now();
    const board = { id: 'pricing', name: 'Pricing', description: 'Pricing pages', created: now, updated: now, deleted: null, items: ['already'] };
    await call('POST', '/v1/boards', { key: key1, body: { boards: [board] } });
    const start = await head();

    await call('POST', '/v1/items', { key: key1, body: { items: [item('file1', { created: now, updated: now })] }, env: jevEnv });
    sure = 0.5;
    await call('POST', '/v1/items', { key: key1, body: { items: [item('file2', { created: now, updated: now })] }, env: jevEnv });
    sure = 0.9;
    await call('POST', '/v1/items', { key: key1, body: { items: [item('already', { created: now, updated: now })] }, env: jevEnv });

    const pulled = (await call('GET', `/v1/items?since=${start}`, { key: key2 })).data.items as Item[];
    const by = (id: string) => pulled.find((i) => i.id === id);
    expect(by('file1')?.filedTo).toBe('pricing');
    expect(by('file2')?.filedTo ?? null).toBeNull(); // not sure enough
    expect(by('already')?.filedTo ?? null).toBeNull(); // on the board already
  });

  it('asks nothing without TYPESAFE_API_KEY', async () => {
    let calls = 0;
    web({ 'https://api.typesafe.ai/v1/systemone': () => { calls++; return Response.json({}); } });
    const now = Date.now();
    await call('POST', '/v1/items', { key: key1, body: { items: [item('sync2', { created: now, updated: now })] } });
    expect(calls).toBe(0);
  });
});

describe('unfurl and SSRF', () => {
  it('returns card fields without storing anything', async () => {
    web({ 'https://www.youtube.com/oembed': () => Response.json({ title: 'Motion talk', author_name: 'Emil', thumbnail_url: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', thumbnail_width: 480, thumbnail_height: 360 }) });
    const before = await head();
    const r = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'https://www.youtube.com/watch?v=abcdefghijk&si=xyz' } });
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ title: 'Motion talk', author: 'Emil', image: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', w: 480, h: 360 });
    expect(await head()).toBe(before);
  });

  it('refuses localhost, private ranges and non-web schemes', async () => {
    const spy = web({});
    for (const url of ['http://127.0.0.1:8787/', 'http://localhost/', 'http://api.localhost/', 'http://[::1]/', 'http://2130706433/',
      'http://0x7f.1/', 'http://10.0.0.5/', 'http://172.20.1.1/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data', 'http://100.64.0.1/']) {
      const r = await call('POST', '/v1/unfurl', { key: key1, body: { url } });
      expect(r.status, url).toBe(400);
      expect(r.data.error, url).toBe('blocked_url');
    }
    expect((await call('POST', '/v1/unfurl', { key: key1, body: { url: 'file:///etc/passwd' } })).status).toBe(400);
    expect((await call('POST', '/v1/unfurl', { key: key1, body: { url: 'ftp://example.com/' } })).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('checks every redirect hop', async () => {
    const spy = web({ 'https://short.example.com/': () => new Response(null, { status: 302, headers: { location: 'http://192.168.1.1/admin' } }) });
    const r = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'https://short.example.com/x' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('blocked_url');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('reaches private hosts only with ALLOW_PRIVATE_FETCH=1', async () => {
    web({ 'http://127.0.0.1:3000/': () => html('<title>Local page</title>') });
    const r = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'http://127.0.0.1:3000/' }, env: { ALLOW_PRIVATE_FETCH: '1' } });
    expect(r.status).toBe(200);
    expect(r.data.title).toBe('Local page');
  });

  it('reads X posts from syndication, with oEmbed as the fallback', async () => {
    // Tokens the live endpoint accepted; the samples are real answers (test/x-samples.json).
    expect(xToken('20')).toBe('6dq1a2xwd93');
    expect(xToken('1683920951807971329')).toBe('42y6zv7ufp');
    expect(fromSyndication(samples.photo)).toMatchObject({
      author: 'The Ellen Show', handle: '@TheEllenShow', text: "If only Bradley's arm was longer. Best photo ever. #oscars",
      image: 'https://pbs.twimg.com/media/BhxWutnCEAAtEQ6.jpg', w: 1920, h: 1080,
      icon: expect.stringMatching(/^https:\/\/pbs\.twimg\.com\/profile_images\/.+_200x200\.jpg$/),
    });
    expect(fromSyndication(samples.link)?.text).toMatch(/the Twitter <iframe>[\s\S]*vercel\.com\/blog\/introduci…$/);
    expect(fromSyndication(samples.tombstone)).toBeNull();
    expect(fromSyndication(samples.article)).toMatchObject({
      title: 'How to Make Your Product Unforgettable (The Most Ignored Skill in Design)', ogType: 'article',
      image: 'https://pbs.twimg.com/media/HYPrLx8XUAAmUT5.jpg', w: 1813, h: 725,
    });

    const spy = web({
      'https://cdn.syndication.twimg.com/tweet-result?id=1668408059125702661&lang=en&token=': () => Response.json(samples.video),
      'https://cdn.syndication.twimg.com/tweet-result?id=1629307668568633344&': () => Response.json(samples.tombstone),
      'https://publish.twitter.com/oembed': () => Response.json({ author_name: 'Gone', author_url: 'https://twitter.com/gone', html: '<blockquote><p>Old text <a href="https://t.co/x">pic.twitter.com/x</a></p></blockquote>' }),
    });
    const clip = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'https://x.com/dillionverma/status/1668408059125702661?s=20' } });
    expect(clip.data).toMatchObject({
      handle: '@dillionverma', w: 1920, h: 1080, duration: 15749,
      image: 'https://pbs.twimg.com/ext_tw_video_thumb/1668388166598787079/pu/img/mA7mfmJyXKLcGmo_.jpg',
      video: 'https://video.twimg.com/ext_tw_video/1668388166598787079/pu/vid/1280x720/cgF7yrTZB8KcydKN.mp4?tag=12',
    });
    expect(clip.data.title).toBe(clip.data.text);

    const gone = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'https://twitter.com/gone/status/1629307668568633344' } });
    expect(gone.data).toEqual({ author: 'Gone', handle: '@gone', text: 'Old text' });

    // Saved, a clip is a Video that plays the mp4.
    const saved = await call('POST', '/v1/save', { key: key1, body: { url: 'https://x.com/dillionverma/status/1668408059125702661' } });
    expect(saved.data.item).toMatchObject({ type: 'video', source: 'x.com', file: clip.data.video, media: clip.data.image, duration: 15749 });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('says when a page cannot be read', async () => {
    web({ 'https://gone.example.com/': () => html('', 404) });
    const r = await call('POST', '/v1/unfurl', { key: key1, body: { url: 'https://gone.example.com/' } });
    expect(r.status).toBe(502);
  });
});

describe('forgetting devices', () => {
  it('revokes the key and its pairing codes, and keeps the last device', async () => {
    const code = (await call('POST', '/v1/pair', { key: key2 })).data.code;
    expect((await call('DELETE', `/v1/devices/${id2}`, { key: key1 })).status).toBe(204);
    expect((await call('GET', '/v1/items', { key: key2 })).status).toBe(401);
    expect((await call('POST', '/v1/pair/claim', { body: { code, deviceName: 'X', kind: 'phone' } })).status).toBe(404);
    expect((await call('DELETE', `/v1/devices/${id2}`, { key: key1 })).status).toBe(404);
    const last = await call('DELETE', `/v1/devices/${id1}`, { key: key1 });
    expect(last.status).toBe(409);
    expect(last.data.error).toBe('last_device');
  });
});

describe('one library per person', () => {
  let n = 0;
  /** A new library from its own IP, so the per-IP limit never gets in the way. */
  const newLibrary = async (deviceName = 'Phone') => {
    const r = await call('POST', '/v1/library', { headers: { 'cf-connecting-ip': `192.0.2.${++n}` }, body: { deviceName, kind: 'phone' } });
    expect(r.status).toBe(201);
    return r.data as { deviceKey: string; deviceId: string; recoveryCode: string };
  };
  const libraryOf = async (deviceId: string) =>
    (await env.DB.prepare('SELECT library FROM devices WHERE id = ?').bind(deviceId).first<{ library: string }>())!.library;
  const names = async (key: string) => (await call('GET', '/v1/devices', { key })).data.devices.map((d: { name: string }) => d.name);

  it('keeps items and boards apart, even under the same ids', async () => {
    const b = await newLibrary();
    const now = Date.now();
    const start = await head();
    await call('POST', '/v1/items', { key: key1, body: { items: [item('same', { title: 'A', created: now, updated: now })] } });
    // B pushes a newer row under A's id: it lands in B's library and A's row is untouched.
    const pushed = await call('POST', '/v1/items', { key: b.deviceKey, body: { items: [item('same', { title: 'B', created: now, updated: now + 5 })] } });
    expect(pushed.status).toBe(200);
    const aItems = (await call('GET', `/v1/items?since=${start}`, { key: key1 })).data.items as Item[];
    const bItems = (await call('GET', '/v1/items', { key: b.deviceKey })).data.items as Item[];
    expect(aItems.find((i) => i.id === 'same')!.title).toBe('A');
    expect(bItems.map((i) => [i.id, i.title])).toEqual([['same', 'B']]);

    // A's boards (made above) never reach B.
    expect((await call('GET', '/v1/boards', { key: b.deviceKey })).data.boards).toEqual([]);
    expect((await call('GET', '/v1/boards', { key: key1 })).data.boards.length).toBeGreaterThan(0);
  });

  it('keeps media apart under the same id', async () => {
    const b = await newLibrary();
    const put = (key: string, body: string) => call('PUT', '/v1/media/iso1', { key, raw: body, headers: { 'content-type': 'image/png', 'content-length': String(body.length) } });
    expect((await put(key1, 'aaa')).status).toBe(200);
    expect((await call('GET', '/v1/media/iso1', { key: b.deviceKey })).status).toBe(404);
    expect((await put(b.deviceKey, 'bbbb')).status).toBe(200);
    expect((await call('GET', '/v1/media/iso1', { key: key1 })).text).toBe('aaa');
    expect((await call('GET', '/v1/media/iso1', { key: b.deviceKey })).text).toBe('bbbb');
    const used = await env.DB.prepare('SELECT media_bytes AS n FROM libraries WHERE id = ?').bind(await libraryOf(b.deviceId)).first<{ n: number }>();
    expect(used!.n).toBe(4);
    // Overwriting counts the difference, not both files.
    await put(b.deviceKey, 'cc');
    expect((await env.DB.prepare('SELECT media_bytes AS n FROM libraries WHERE id = ?').bind(await libraryOf(b.deviceId)).first<{ n: number }>())!.n).toBe(2);
  });

  it("can't list, forget or reclassify another library's things, or match its saves", async () => {
    const b = await newLibrary('Bravo phone');
    expect(await names(b.deviceKey)).toEqual(['Bravo phone']);
    expect(await names(key1)).not.toContain('Bravo phone');
    const del = await call('DELETE', `/v1/devices/${id1}`, { key: b.deviceKey });
    expect(del.status).toBe(404);
    expect((await call('GET', '/v1/items', { key: key1 })).status).toBe(200);
    expect((await call('POST', '/v1/items/sync1/classify', { key: b.deviceKey })).status).toBe(404);

    const img = { imageUrl: 'https://cdn.example.com/iso.png' };
    expect((await call('POST', '/v1/save', { key: key1, body: img })).data.status).toBe('saved');
    expect((await call('POST', '/v1/save', { key: key1, body: img })).data.status).toBe('duplicate');
    expect((await call('POST', '/v1/save', { key: b.deviceKey, body: img })).data.status).toBe('saved');
  });

  it('pairing and recovery codes join the library that made them', async () => {
    const b = await newLibrary('Bravo phone');
    const code = (await call('POST', '/v1/pair', { key: b.deviceKey })).data.code;
    const paired = await call('POST', '/v1/pair/claim', { headers: { 'cf-connecting-ip': '192.0.2.200' }, body: { code, deviceName: 'Bravo Mac', kind: 'desktop' } });
    expect(paired.status).toBe(200);
    const rescued = await call('POST', '/v1/pair/claim', { headers: { 'cf-connecting-ip': '192.0.2.200' }, body: { code: b.recoveryCode, deviceName: 'Bravo rescued', kind: 'desktop' } });
    expect(rescued.status).toBe(200);
    expect(await names(b.deviceKey)).toEqual(['Bravo phone', 'Bravo Mac', 'Bravo rescued']);
    expect(await names(key1)).not.toContain('Bravo Mac');
    expect(await libraryOf(rescued.data.deviceId)).toBe(await libraryOf(b.deviceId));
    // A's recovery code still lets a device into A only.
    const intoA = await call('POST', '/v1/pair/claim', { headers: { 'cf-connecting-ip': '192.0.2.200' }, body: { code: recovery, deviceName: 'Alpha rescued', kind: 'desktop' } });
    expect(await libraryOf(intoA.data.deviceId)).toBe(await libraryOf(id1));
    await call('DELETE', `/v1/devices/${intoA.data.deviceId}`, { key: key1 });
  });

  it("asks Jev with this library's tags and boards only", async () => {
    const b = await newLibrary();
    const now = Date.now();
    await call('POST', '/v1/boards', { key: b.deviceKey, body: { boards: [{ id: 'bravo-board', name: 'Bravo', description: null, created: now, updated: now, deleted: null, items: [] }] } });
    await call('POST', '/v1/items', { key: b.deviceKey, body: { items: [item('tagged', { tags: ['bravo-only'] })] } });
    await call('POST', '/v1/items', { key: key1, body: { items: [item('alpha-tagged', { tags: ['alpha-only'], updated: now })] } });
    let sent = '';
    web({ 'https://api.typesafe.ai/v1/systemone': async (req) => { sent = await req.text(); return Response.json({ answers: {} }); } });
    await call('POST', '/v1/save', { key: b.deviceKey, body: { text: 'A quote to file' }, env: { TYPESAFE_API_KEY: 'ts-test-secret-key' } });
    expect(sent).toContain('bravo only');
    expect(sent).toContain('bravo-board');
    expect(sent).not.toContain('alpha only');
    expect(sent).not.toContain('Pricing pages'); // A's board
  });

  it('reads bare-key media for the legacy library only', async () => {
    const b = await newLibrary();
    const c = await newLibrary();
    await env.DB.prepare('UPDATE libraries SET legacy = 1 WHERE id = ?').bind(await libraryOf(b.deviceId)).run();
    await env.MEDIA.put('oldfile', 'from before libraries', { httpMetadata: { contentType: 'image/png' } });
    expect((await call('GET', '/v1/media/oldfile', { key: b.deviceKey })).text).toBe('from before libraries');
    expect((await call('GET', '/v1/media/oldfile', { key: c.deviceKey })).status).toBe(404);
  });
});

describe('limits', () => {
  const make = (ip: string) => call('POST', '/v1/library', { headers: { 'cf-connecting-ip': ip }, body: { deviceName: 'Phone', kind: 'phone' } });

  it('makes at most 3 libraries per IP per day, and 200 in all', async () => {
    for (let i = 0; i < 3; i++) expect((await make('198.51.100.50')).status).toBe(201);
    const fourth = await make('198.51.100.50');
    expect(fourth.status).toBe(429);
    expect(fourth.data.error).toBe('too_many_libraries');
    expect((await make('198.51.100.51')).status).toBe(201);

    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) INSERT INTO library_creations (ip, at) SELECT 'filler-' || i, ? FROM n`,
    ).bind(Date.now()).run();
    expect((await make('198.51.100.52')).status).toBe(429);
    await env.DB.prepare("DELETE FROM library_creations WHERE ip LIKE 'filler-%'").run();
  });

  it('refuses new rows past the cap but lets edits and deletes through', async () => {
    const lib = (await make('198.51.100.60')).data;
    const library = (await env.DB.prepare('SELECT library FROM devices WHERE id = ?').bind(lib.deviceId).first<{ library: string }>())!.library;
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10000)
       INSERT INTO items (library, id, seq, data) SELECT ?, 'f' || i, 50000000 + i, '{"updated":1}' FROM n`,
    ).bind(library).run();
    const add = await call('POST', '/v1/items', { key: lib.deviceKey, body: { items: [item('one-more')] } });
    expect(add.status).toBe(413);
    expect(add.data.error).toBe('library_full');
    expect((await call('POST', '/v1/items', { key: lib.deviceKey, body: { items: [item('f1', { updated: 2000, deleted: 2000 })] } })).status).toBe(200);
    expect((await call('POST', '/v1/save', { key: lib.deviceKey, body: { text: 'one more' } })).status).toBe(413);
    // The legacy library has no cap.
    await env.DB.prepare('UPDATE libraries SET legacy = 1 WHERE id = ?').bind(library).run();
    expect((await call('POST', '/v1/items', { key: lib.deviceKey, body: { items: [item('one-more')] } })).status).toBe(200);
  });

  it('caps media at 1 GB per library', async () => {
    const lib = (await make('198.51.100.61')).data;
    await env.DB.prepare('UPDATE libraries SET media_bytes = ? WHERE id = (SELECT library FROM devices WHERE id = ?)').bind(1024 ** 3 - 2, lib.deviceId).run();
    const put = (body: string) => call('PUT', '/v1/media/big', { key: lib.deviceKey, raw: body, headers: { 'content-type': 'image/png', 'content-length': String(body.length) } });
    const over = await put('abc');
    expect(over.status).toBe(413);
    expect(over.data.error).toBe('media_full');
    expect((await put('ab')).status).toBe(200);
  });

  it('falls back to the rules past the daily Jev caps', async () => {
    const lib = (await make('198.51.100.62')).data;
    const library = (await env.DB.prepare('SELECT library FROM devices WHERE id = ?').bind(lib.deviceId).first<{ library: string }>())!.library;
    const day = Math.floor(Date.now() / 86_400_000);
    let calls = 0;
    web({ 'https://api.typesafe.ai/v1/systemone': () => { calls++; return Response.json({ answers: { type: { type: 'choice', choice: 'quote', confidence: 0.9 } } }); } });
    const jevEnv = { TYPESAFE_API_KEY: 'ts-test-secret-key' };
    const save = () => call('POST', '/v1/save', { key: lib.deviceKey, body: { text: `Words ${Math.random()}` }, env: jevEnv });

    expect((await save()).data.classification.engine).toBe('jev');
    expect(calls).toBe(1);
    await env.DB.prepare('UPDATE jev_usage SET n = 100 WHERE library = ? AND day = ?').bind(library, day).run();
    expect((await save()).data.classification.engine).toBe('rules');
    expect(calls).toBe(1);

    // All libraries together: 2,000 a day.
    const other = (await make('198.51.100.63')).data;
    await env.DB.prepare("INSERT INTO jev_usage (library, day, n) VALUES ('filler', ?, 1900)").bind(day).run();
    expect((await call('POST', '/v1/save', { key: other.deviceKey, body: { text: 'more words' }, env: jevEnv })).data.classification.engine).toBe('rules');
    expect(calls).toBe(1);
    await env.DB.prepare("DELETE FROM jev_usage WHERE library = 'filler'").run();
  });
});
