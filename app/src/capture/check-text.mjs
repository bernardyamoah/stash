// Self-check for capture's text rules. Run: node --experimental-strip-types --no-warnings src/capture/check-text.mjs
import assert from 'node:assert/strict';
import { fingerprint, looksSecret, slug } from './text.ts';

assert.equal(slug('#Motion Design!'), 'motion-design');
assert.equal(slug('Motion Design'), 'motion-design');
assert.equal(slug('UI/UX'), 'ui-ux');
assert.equal(slug('##empty states'), 'empty-states');
assert.equal(slug('  --Fintech--  '), 'fintech');
assert.equal(slug('日本 デザイン'), '日本-デザイン');
assert.equal(slug('a very long tag name that keeps going'), 'a-very-long-tag-name-tha');
assert.equal(slug('abcdefghijklmnopqrstuvw xyz'), 'abcdefghijklmnopqrstuvw'); // no trailing dash after the cut
assert.equal(slug('#!!'), '');

for (const s of ['482913', 'Tr0ub4dor&3', 'sk_live_51HxQ2abc', 'eyJhbGciOi.eyJzdWIi.sig']) assert.ok(looksSecret(s), s);
for (const s of ['Good defaults beat good settings.', 'dribbble.com/shots/2384117', '#FFB199', 'v1.2.3', 'hello', 'https://x.com/a/status/1'])
  assert.ok(!looksSecret(s), s);

assert.equal(fingerprint('abc'), fingerprint('abc'));
assert.notEqual(fingerprint('abc'), fingerprint('abd'));
assert.notEqual(fingerprint('x'.repeat(100000)), fingerprint('x'.repeat(100001)));

console.log('capture text rules ok');
