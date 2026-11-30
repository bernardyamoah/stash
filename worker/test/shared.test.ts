// Shared boards (shared.ts): create, invite, join, sync, permissions, people and in-app invites.
// The tests run in order; each builds on the board and members made above it.
import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import worker, { type Item } from '../src/index';

const BASE = 'http://stash.test';
let ip = 0;

async function call(method: string, path: string, o: { key?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string> } = {}) {
  const headers = new Headers({ 'cf-connecting-ip': `198.18.0.${++ip % 250}`, ...o.headers });
  if (o.key) headers.set('authorization', `Bearer ${o.key}`);
  let body = o.raw;
  if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    headers.set('content-type', 'application/json');
  }
  const res = await worker.fetch(new Request(BASE + path, { method, headers, body }), env);
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, text };
}

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, type: 'link', status: 'ready', url: `https://example.com/${id}`, title: id, text: null, author: null,
  handle: null, source: 'example.com', media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null,
  readMin: null, tags: ['mine'], note: 'private', created: 1000, updated: 1000, deleted: null, ...over,
});

const library = async (deviceName: string) =>
  (await call('POST', '/v1/library', { headers: { 'cf-connecting-ip': `192.0.2.${++ip % 250}` }, body: { deviceName, kind: 'phone' } })).data.deviceKey as string;

let owner = '', ownerDevice = '', board = '', code = '';
let ama = '', amaId = '', amaDevice = '';
let kofi = '', kofiId = '';

describe('shared boards', () => {
  it('a device makes a board and gets an owner key and an invite', async () => {
    ownerDevice = await library('Bernard phone');
    expect((await call('POST', '/v1/shared', { body: { name: 'Trip', ownerName: 'Bernard' } })).status).toBe(401);
    const r = await call('POST', '/v1/shared', { key: ownerDevice, body: { name: 'Cape Coast trip', ownerName: 'Bernard' } });
    expect(r.status).toBe(201);
    owner = r.data.memberKey;
    board = r.data.board.id;
    code = r.data.invite.code;
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  });

  it('preview shows the board and its people to anyone with the code', async () => {
    const r = await call('GET', `/v1/shared/preview?code=${code.toLowerCase()}`);
    expect(r.status).toBe(200);
    expect(r.data.board.name).toBe('Cape Coast trip');
    expect(r.data.people).toEqual(['Bernard']);
    expect((await call('GET', '/v1/shared/preview?code=ZZZZ-ZZZZ')).status).toBe(404);
  });

  it('a friend joins by code, with or without a library here', async () => {
    amaDevice = await library('Ama phone');
    const a = await call('POST', '/v1/shared/join', { key: amaDevice, body: { code, name: 'Ama' } });
    expect(a.status).toBe(201);
    ama = a.data.memberKey;
    amaId = a.data.memberId;
    expect((await call('POST', '/v1/shared/join', { key: amaDevice, body: { code, name: 'Ama again' } })).status).toBe(409);
    const k = await call('POST', '/v1/shared/join', { body: { code, name: 'Kofi' } }); // no device key: a friend from elsewhere
    expect(k.status).toBe(201);
    kofi = k.data.memberKey;
    kofiId = k.data.memberId;
    const d = await call('GET', `/v1/shared/${board}`, { key: kofi });
    expect(d.data.members.map((m: { name: string }) => m.name)).toEqual(['Bernard', 'Ama', 'Kofi']);
    expect(d.data.owner).toBe(false);
  });

  it('a member key reaches only its own board', async () => {
    const other = (await call('POST', '/v1/shared', { key: ownerDevice, body: { name: 'Other', ownerName: 'Bernard' } })).data.board.id;
    expect((await call('GET', `/v1/shared/${other}/items`, { key: ama })).status).toBe(401);
    expect((await call('GET', '/v1/items', { key: ama })).status).toBe(401); // not a device key
  });

  it('saves sync between members as copies, with who added them', async () => {
    const p = await call('POST', `/v1/shared/${board}/items`, { key: ama, body: { items: [item('fort'), item('beach')] } });
    expect(p.status).toBe(200);
    const r = await call('GET', `/v1/shared/${board}/items`, { key: kofi });
    expect(r.data.items).toHaveLength(2);
    expect(r.data.items[0]).toMatchObject({ id: 'fort', by: amaId, note: null, tags: [] });
    const again = await call('GET', `/v1/shared/${board}/items?since=${r.data.cursor}`, { key: kofi });
    expect(again.data.items).toEqual([]);
  });

  it('members change only their own saves; the owner can change any', async () => {
    const mine = await call('POST', `/v1/shared/${board}/items`, { key: kofi, body: { items: [item('fort', { updated: 2000, deleted: 2000 })] } });
    expect(mine.status).toBe(403);
    expect(mine.data.error).toBe('not_yours');
    const own = await call('POST', `/v1/shared/${board}/items`, { key: owner, body: { items: [item('beach', { updated: 2000, title: 'Beach set' })] } });
    expect(own.status).toBe(200);
  });

  it('media goes under the board and opens with a member key or the invite code', async () => {
    const put = await call('PUT', `/v1/shared/${board}/media/pic1`, { key: ama, raw: 'png-bytes', headers: { 'content-type': 'image/png', 'content-length': '9' } });
    expect(put.data.path).toBe(`/v1/shared/${board}/media/pic1`);
    expect((await call('GET', `/v1/shared/${board}/media/pic1`, { key: kofi })).text).toBe('png-bytes');
    expect((await call('GET', `/v1/shared/${board}/media/pic1?code=${code}`)).text).toBe('png-bytes');
    expect((await call('GET', `/v1/shared/${board}/media/pic1`)).status).toBe(401);
    const mine = await call('POST', `/v1/shared/${board}/items`, { key: ama, body: { items: [item('pic', { type: 'image', media: '/v1/media/x' })] } });
    expect(mine.status).toBe(400);
  });

  it('only the owner removes people, with or without their saves', async () => {
    expect((await call('DELETE', `/v1/shared/${board}/members/${kofiId}`, { key: ama })).status).toBe(403);
    expect((await call('DELETE', `/v1/shared/${board}/members/${amaId}?saves=1`, { key: owner })).status).toBe(204);
    expect((await call('GET', `/v1/shared/${board}`, { key: ama })).status).toBe(401);
    const r = await call('GET', `/v1/shared/${board}/items`, { key: kofi });
    expect(r.data.items.find((i: Item) => i.id === 'fort').deleted).not.toBeNull();
  });

  it('a member leaves; the owner can not', async () => {
    expect((await call('DELETE', `/v1/shared/${board}/members/me`, { key: owner })).status).toBe(409);
    expect((await call('DELETE', `/v1/shared/${board}/members/me`, { key: kofi })).status).toBe(204);
    expect((await call('GET', `/v1/shared/${board}`, { key: kofi })).status).toBe(401);
  });

  it('turning the link off stops joins', async () => {
    expect((await call('DELETE', `/v1/shared/${board}/invite`, { key: owner })).status).toBe(204);
    expect((await call('POST', '/v1/shared/join', { body: { code, name: 'Esi' } })).status).toBe(404);
    const fresh = await call('POST', `/v1/shared/${board}/invite`, { key: owner });
    code = fresh.data.code;
    expect((await call('POST', '/v1/shared/join', { body: { code, name: 'Esi' } })).status).toBe(201);
  });

  it('people you share a board with can be invited from the app', async () => {
    // Ama was removed above; she joins a second board of Bernard's, so they share one again.
    const second = await call('POST', '/v1/shared', { key: ownerDevice, body: { name: 'Fits', ownerName: 'Bernard' } });
    await call('POST', '/v1/shared/join', { key: amaDevice, body: { code: second.data.invite.code, name: 'Ama' } });
    const ppl = await call('GET', '/v1/people', { key: ownerDevice });
    expect(ppl.data.people).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{16}$/), name: 'Ama' }]);
    const sent = await call('POST', `/v1/shared/${board}/invites`, { key: owner, body: { person: ppl.data.people[0].id } });
    expect(sent.status).toBe(201);
    const inbox = await call('GET', '/v1/invites', { key: amaDevice });
    expect(inbox.data.invites).toMatchObject([{ from: 'Bernard', board: { id: board, name: 'Cape Coast trip' }, code }]);
    const joined = await call('POST', '/v1/shared/join', { key: amaDevice, body: { code: inbox.data.invites[0].code, name: 'Ama' } });
    expect(joined.status).toBe(201);
    expect((await call('GET', '/v1/invites', { key: amaDevice })).data.invites).toEqual([]);
  });

  it('deleting the board ends every key', async () => {
    expect((await call('DELETE', `/v1/shared/${board}`, { key: owner })).status).toBe(204);
    const r = await call('GET', `/v1/shared/${board}`, { key: owner });
    expect(r.status).toBe(401);
    expect((await call('GET', `/v1/shared/preview?code=${code}`)).status).toBe(404);
  });
});
