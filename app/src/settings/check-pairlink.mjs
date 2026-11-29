// node --experimental-strip-types src/settings/check-pairlink.mjs
import assert from 'node:assert/strict';
import { friendlyName, parsePairLink } from './pairlink.ts';

const base = 'http://10.0.2.2:8787';
assert.deepEqual(parsePairLink(`stash://pair?u=${encodeURIComponent(base)}&c=K7P2Q9XM`), { url: base, code: 'K7P2Q9XM' });
assert.deepEqual(parsePairLink('stash://pair?u=https%3A%2F%2Fstash.example.com&c=k7p2-q9xm'), { url: 'https://stash.example.com', code: 'K7P2Q9XM' });
assert.equal(parsePairLink('stash://pair?u=javascript%3Aalert(1)&c=K7P2Q9XM'), null); // not http(s)
assert.equal(parsePairLink('stash://pair?u=file%3A%2F%2F%2Fetc&c=K7P2Q9XM'), null);
assert.equal(parsePairLink(`stash://pair?u=${encodeURIComponent(base)}&c=K7P2Q9X`), null); // 7 characters
assert.equal(parsePairLink(`stash://pair?u=${encodeURIComponent(base)}&c=K7P2Q9XU`), null); // U isn't Crockford
assert.equal(parsePairLink(`stash://item/abc`), null);
assert.equal(parsePairLink(`https://example.com/?u=${encodeURIComponent(base)}&c=K7P2Q9XM`), null);
assert.equal(parsePairLink('stash://pair?u=%E0%A4%A&c=K7P2Q9XM'), null); // bad escape
assert.equal(parsePairLink('stash://pair?u=http%3A%2F%2Fa%20b&c=K7P2Q9XM'), null); // whitespace

assert.equal(friendlyName('CPH2747', 'OnePlus', 'CPH2747'), 'OnePlus phone');
assert.equal(friendlyName('sdk_gphone64_arm64', 'google', 'sdk_gphone64_arm64'), 'Google phone');
assert.equal(friendlyName("Bernard's Pixel 8", 'google', 'Pixel 8'), "Bernard's Pixel 8");
assert.equal(friendlyName('Galaxy', 'samsung', 'SM-S918B'), 'Galaxy');
assert.equal(friendlyName(null, undefined, undefined), 'Android phone');
console.log('pairlink ok');
