// Self-check for floating frames' sizes and snapping (src/desktop/snap.ts).
// Run: node --experimental-strip-types --no-warnings scripts/check-frames.mjs
import assert from 'node:assert/strict';
import { defaultWidth, isMedia, landing, project, ratioOf, snapRect } from '../src/desktop/snap.ts';

const card = (type, w = null, h = null, media = 'stash-media://localhost/a.png') => ({ type, media, file: null, w, h });
assert.equal(defaultWidth(card('image', 600, 900)), 280, 'portrait media');
assert.equal(defaultWidth(card('image', 1600, 900)), 360, 'landscape media');
assert.equal(defaultWidth(card('quote', null, null, null)), 320, 'text');
assert.equal(isMedia(card('link')), false, 'a link with a preview is still a text frame');
assert.equal(isMedia(card('image', 1, 1, null)), false, 'an image with nothing to show');
assert.equal(ratioOf({ w: 100, h: 1000 }), 3, 'very tall media is held to 3:1');
assert.equal(ratioOf({ w: null, h: 10 }), null);

const area = { x: 0, y: 25, w: 1440, h: 875 }; // below a 25pt menu bar
const f = (x, y, w = 280, h = 400) => ({ x, y, w, h });

// Near the right edge: lands 16pt in. Near the top: 16pt under the menu bar.
assert.deepEqual(snapRect(f(1440 - 280 - 30, 300), area, []), f(1440 - 280 - 16, 300));
assert.deepEqual(snapRect(f(500, 25 + 30), area, []), f(500, 41));
// Corner: both.
assert.deepEqual(snapRect(f(10, 30), area, []), f(16, 41));
// Mid-screen: nothing.
assert.equal(snapRect(f(500, 300), area, []), null);
// Another frame: 16pt to its right, but only when they share some height.
const other = f(100, 100);
assert.deepEqual(snapRect(f(100 + 280 + 30, 120), area, [other]), f(396, 100), 'beside it, tops aligned');
assert.equal(snapRect(f(100 + 280 + 30, 700), area, [other]), null, 'far below it');

// Throws: a fast flick right ends on the right edge; a slow release mid-screen stays.
assert.ok(project(1000) > 450 && project(1000) < 520);
assert.deepEqual(landing(f(600, 300), { x: 2000, y: 0 }, area, []), f(1440 - 280 - 16, 300));
assert.equal(landing(f(600, 300), { x: 50, y: 0 }, area, []), null);
// A gentle throw that stops mid-screen glides there.
const glide = landing(f(400, 300), { x: 500, y: 0 }, area, []);
assert.ok(glide && glide.x > 600 && glide.x < 1100 && glide.y === 300, JSON.stringify(glide));

console.log('frames: ok');
