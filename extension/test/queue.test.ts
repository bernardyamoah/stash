import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amendSave, drain, enqueue, outcomeOf, type Outcome, type Pending, without } from '../src/lib/queue.ts';

const save = (id: string, url = `https://a.com/${id}`): Pending => ({ id, at: 0, op: { kind: 'save', body: { url } } });

test('enqueue appends and keeps one entry per id', () => {
  let q = enqueue([], save('a'));
  q = enqueue(q, save('b'));
  q = enqueue(q, save('a', 'https://a.com/new'));
  assert.deepEqual(q.map((p) => p.id), ['b', 'a']);
  assert.equal(q[1].op.kind === 'save' && q[1].op.body.url, 'https://a.com/new');
});

test('without removes one entry', () => {
  assert.deepEqual(without([save('a'), save('b')], 'a').map((p) => p.id), ['b']);
});

test('amendSave changes only that queued save', () => {
  const q = amendSave([save('a'), save('b')], 'b', (op) => ({ ...op, note: 'hi', boards: ['x'] }));
  assert.equal(q[0].op.kind === 'save' && q[0].op.note, undefined);
  assert.deepEqual(q[1].op.kind === 'save' && [q[1].op.note, q[1].op.boards], ['hi', ['x']]);
});

test('outcomeOf retries what can recover and drops what cannot', () => {
  assert.equal(outcomeOf(200), 'done');
  assert.equal(outcomeOf(201), 'done');
  for (const s of [0, 401, 408, 429, 500, 503]) assert.equal(outcomeOf(s), 'retry', String(s));
  for (const s of [400, 404, 409, 410]) assert.equal(outcomeOf(s), 'drop', String(s));
});

test('drain sends in order and stops at the first retry', async () => {
  const seen: string[] = [];
  const plan: Record<string, Outcome> = { a: 'done', b: 'drop', c: 'retry', d: 'done' };
  const r = await drain([save('a'), save('b'), save('c'), save('d')], async (p) => {
    seen.push(p.id);
    return plan[p.id];
  });
  assert.deepEqual(seen, ['a', 'b', 'c']); // d never jumps ahead of c
  assert.deepEqual(r.sent.map((p) => p.id), ['a']);
  assert.deepEqual(r.dropped.map((p) => p.id), ['b']);
  assert.deepEqual(r.left.map((p) => p.id), ['c', 'd']);
});

test('drain treats a thrown send as offline', async () => {
  const r = await drain([save('a')], async () => {
    throw new TypeError('Failed to fetch');
  });
  assert.deepEqual(r.left.map((p) => p.id), ['a']);
});

test('drain of an empty queue is a no-op', async () => {
  const r = await drain([], async () => 'done');
  assert.deepEqual(r, { left: [], sent: [], dropped: [] });
});
