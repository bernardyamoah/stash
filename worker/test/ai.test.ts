// Search by meaning (ai.ts) with stand-in AI and Vectorize: pictures get described, notes sync back on pull,
// search finds by meaning within the library only, deletes drop the vector, and the budget holds.
import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import worker, { type Item } from '../src/index';
import { parseSeen } from '../src/ai';

type Vec = { id: string; values: number[]; namespace?: string; metadata?: Record<string, unknown> };
const store = new Map<string, Vec>();
let visionCalls = 0;
// Embeds by which of a few words the text has, so "cup" queries land on the cup.
const WORDS = ['cup', 'poster', 'jar', 'table'];
const vec = (t: string) => WORDS.map((w) => (t.toLowerCase().includes(w) ? 1 : 0.01));
const fakeAI = {
  async run(model: string, input: { text?: string[] }) {
    if (model.includes('bge')) return { data: input.text!.map(vec) };
    visionCalls++;
    return { response: 'SEEN: Blue glazed cup on a wooden table\nTEXT: NONE' };
  },
};
const fakeVectors = {
  async upsert(v: Vec[]) { for (const x of v) store.set(x.id, x); return { mutationId: '1' }; },
  async deleteByIds(ids: string[]) { for (const i of ids) store.delete(i); return { mutationId: '1' }; },
  async query(values: number[], o: { topK: number; namespace: string }) {
    const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b);
    const matches = [...store.values()].filter((v) => v.namespace === o.namespace)
      .map((v) => ({ id: v.id, score: cos(values, v.values), metadata: v.metadata })).sort((a, b) => b.score - a.score).slice(0, o.topK);
    return { matches, count: matches.length };
  },
};
const aiEnv = { ...env, AI_OFF: undefined, AI: fakeAI, VECTORS: fakeVectors } as unknown as typeof env;

let ip = 0;
async function call(method: string, path: string, key: string, body?: unknown, e = aiEnv) {
  const headers = new Headers({ 'cf-connecting-ip': `203.0.113.${++ip % 250}`, authorization: `Bearer ${key}` });
  if (body !== undefined) headers.set('content-type', 'application/json');
  const res = await worker.fetch(new Request('http://stash.test' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), e);
  return { status: res.status, data: await res.json().catch(() => null) as any };
}
const newLibrary = async () => {
  const headers = { 'cf-connecting-ip': `198.51.100.${++ip % 250}`, 'content-type': 'application/json' };
  const res = await worker.fetch(new Request('http://stash.test/v1/library', { method: 'POST', headers, body: JSON.stringify({ deviceName: 'p', kind: 'phone' }) }), aiEnv);
  return ((await res.json()) as { deviceKey: string }).deviceKey;
};
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, type: 'link', status: 'ready', url: null, title: null, text: null, author: null, handle: null, source: null,
  media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null, readMin: null, tags: [], note: null,
  created: Date.now(), updated: Date.now(), deleted: null, ...over,
});
// 1x1 PNG
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

describe('search by meaning', () => {
  let key = '', other = '';

  it('reads the two lines the vision model answers', () => {
    expect(parseSeen('SEEN: A green jar of coins\nTEXT: Save · Grow')).toEqual({ seen: 'A green jar of coins', text: 'Save · Grow' });
    expect(parseSeen('**SEEN:** "Poster"\nTEXT: none')).toEqual({ seen: 'Poster', text: null });
  });

  it('describes a pushed picture and sends the notes back on pull', async () => {
    key = await newLibrary();
    const put = await worker.fetch(new Request('http://stash.test/v1/media/m1', {
      method: 'PUT', headers: { authorization: `Bearer ${key}`, 'content-type': 'image/png', 'content-length': String(PNG.length) }, body: PNG,
    }), aiEnv);
    expect(put.status).toBe(200);
    const r = await call('POST', '/v1/items', key, { items: [item('cup', { type: 'image', media: '/v1/media/m1' }), item('poster', { title: 'Swiss poster' })] });
    expect(r.status).toBe(200);
    expect(visionCalls).toBe(1);
    const pulled = await call('GET', '/v1/items', key);
    const cup = pulled.data.items.find((i: Item) => i.id === 'cup');
    expect(cup.seen).toBe('Blue glazed cup on a wooden table');
    expect(cup.seenText).toBeNull();
    expect(cup.scan).toBe('done'); // the pulled row says it is scanned
    // A client push without the notes doesn't erase them, and the picture isn't described twice.
    await call('POST', '/v1/items', key, { items: [{ ...item('cup', { type: 'image', media: '/v1/media/m1' }), updated: Date.now() + 5 }] });
    expect(visionCalls).toBe(1);
    expect((await call('GET', '/v1/items', key)).data.items.find((i: Item) => i.id === 'cup').seen).toBe('Blue glazed cup on a wooden table');
  });

  it('finds by meaning, inside the library only', async () => {
    const r = await call('POST', '/v1/search', key, { q: 'a cup' });
    expect(r.status).toBe(200);
    expect(r.data.results[0].id).toBe('cup');
    other = await newLibrary();
    expect((await call('POST', '/v1/search', other, { q: 'a cup' })).data.results).toEqual([]);
    expect((await call('POST', '/v1/search', key, { q: '' })).status).toBe(400);
  });

  it('a deleted save leaves the index', async () => {
    await call('POST', '/v1/items', key, { items: [item('poster', { title: 'Swiss poster', deleted: Date.now(), updated: Date.now() + 10 })] });
    const ids = (await call('POST', '/v1/search', key, { q: 'poster' })).data.results.map((x: { id: string }) => x.id);
    expect(ids).not.toContain('poster');
  });

  it('says whether a save is scanned, and scans it on request', async () => {
    const off = { ...aiEnv, AI_OFF: '1' } as typeof env;
    // pushed while scanning is off, so it waits
    await call('POST', '/v1/items', key, { items: [item('jar', { title: 'Jar of coins' })] }, off);
    expect((await call('POST', '/v1/scan', key, { ids: ['jar', 'cup', 'nope'] })).data.items.map((x: { id: string; state: string }) => [x.id, x.state]))
      .toEqual([['jar', 'pending'], ['cup', 'done'], ['nope', 'unsynced']]);
    const now = await call('POST', '/v1/scan', key, { ids: ['jar'], now: true });
    expect(now.data).toMatchObject({ rested: false, items: [{ id: 'jar', state: 'done' }] });
    expect((await call('POST', '/v1/search', key, { q: 'jar' })).data.results[0].id).toBe('jar');
    // the scanned notes come back with the answer, and another library cannot ask about this one
    expect((await call('POST', '/v1/scan', key, { ids: ['cup'] })).data.items[0].seen).toBe('Blue glazed cup on a wooden table');
    expect((await call('POST', '/v1/scan', other, { ids: ['cup'] })).data.items[0].state).toBe('unsynced');
    expect((await call('POST', '/v1/scan', key, { ids: [] })).status).toBe(400);
    expect((await call('POST', '/v1/scan', key, { ids: ['a', 'b', 'c', 'd', 'e', 'f'] })).status).toBe(400);
    expect((await call('POST', '/v1/scan', key, { ids: ['jar'] }, off)).data.error).toBe('ai_off');
  });

  it('says ai_off when switched off or over budget, so clients use word search', async () => {
    expect((await call('POST', '/v1/search', key, { q: 'cup' }, { ...aiEnv, AI_OFF: '1' } as typeof env)).data.error).toBe('ai_off');
    const day = Math.floor(Date.now() / 86_400_000);
    await env.DB.prepare('INSERT INTO ai_usage (library, day, neurons) VALUES (?, ?, 8000)').bind('everyone-else', day).run();
    expect((await call('POST', '/v1/search', key, { q: 'cup' })).status).toBe(503);
  });
});
