import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCode, formatCode, isComplete, linkBaseUrl, pairFail } from '../src/lib/code.ts';

test('cleanCode ignores case, dashes and spaces', () => {
  assert.equal(cleanCode('abcd-efgh'), 'ABCDEFGH');
  assert.equal(cleanCode(' ab cd  ef gh '), 'ABCDEFGH');
});

test('cleanCode reads look-alikes the Crockford way', () => {
  assert.equal(cleanCode('IL0O'), '1100');
});

test('cleanCode drops letters outside the alphabet and stops at 8', () => {
  assert.equal(cleanCode('U-ABCD-EFGH-JKMN'), 'ABCDEFGH');
  assert.equal(cleanCode('#!?'), '');
});

test('cleanCode takes the code out of a pasted pairing link', () => {
  assert.equal(cleanCode('stash://pair?u=http%3A%2F%2Flocalhost%3A8787&c=7K2M-9QXR'), '7K2M9QXR');
  assert.equal(linkBaseUrl('stash://pair?u=http%3A%2F%2Flocalhost%3A8787&c=7K2M-9QXR'), 'http://localhost:8787');
  assert.equal(linkBaseUrl('7K2M-9QXR'), null);
});

test('formatCode splits into two groups of four', () => {
  assert.equal(formatCode('ABCDEFGH'), 'ABCD-EFGH');
  assert.equal(formatCode('ABCDE'), 'ABCD-E');
  assert.equal(formatCode('ABCD'), 'ABCD');
  assert.equal(formatCode(''), '');
});

test('isComplete wants all 8', () => {
  assert.equal(isComplete('ABCDEFGH'), true);
  assert.equal(isComplete('ABCDEFG'), false);
});

test('pairFail words each failed claim the way FLOW.md does', () => {
  assert.deepEqual(pairFail(0, undefined, false), { kind: 'offline', text: 'No internet.' });
  assert.deepEqual(pairFail(0, undefined, true), { kind: 'unreachable', text: "Can't reach your library." });
  assert.deepEqual(pairFail(410), { kind: 'expired', text: 'This code expired. Ask for a new one.' });
  assert.equal(pairFail(404).kind, 'invalid');
  assert.equal(pairFail(400).text, "That's not a Stash code.");
  assert.equal(pairFail(500, 'Boom').text, 'Boom');
  assert.equal(pairFail(500).text, "Couldn't connect.");
});
