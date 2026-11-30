// Self-check for floating frames' sizes and snapping (src/desktop/snap.ts).
// Run: node --experimental-strip-types --no-warnings scripts/check-frames.mjs
import assert from 'node:assert/strict';
import { defaultWidth, edgesAt, fitTall, held, isMedia, landing, project, ratioOf, resized, sample, shapeOf, snapRect, velocity, within } from '../src/desktop/snap.ts';

const card = (type, w = null, h = null, media = 'stash-media://localhost/a.png') => ({ type, media, file: null, w, h });
assert.equal(defaultWidth(card('image', 600, 900)), 280, 'portrait media');
assert.equal(defaultWidth(card('image', 1600, 900)), 360, 'landscape media');
assert.equal(defaultWidth(card('quote', null, null, null)), 320, 'text');
assert.equal(isMedia(card('link')), false, 'a link with a preview is still a text frame');
assert.equal(isMedia(card('image', 1, 1, null)), false, 'an image with nothing to show');
assert.equal(ratioOf({ w: 100, h: 1000 }), 3, 'very tall media is held to 3:1');
assert.equal(ratioOf({ w: null, h: 10 }), null);
assert.equal(shapeOf(card('video', 1080, 1920)), 'tall', 'portrait video');
assert.equal(shapeOf(card('image', 1600, 900)), 'wide', 'landscape media');
assert.equal(shapeOf(card('quote', null, null, null)), 'text', 'text keeps its own width');
assert.deepEqual(fitTall(320, 569, 16 / 9, 700), { w: 320, h: 569 }, 'fits: unchanged');
assert.deepEqual(fitTall(320, 960, 3, 700), { w: 233, h: 700 }, 'too tall media narrows to keep its shape');
assert.deepEqual(fitTall(320, 900, null, 700), { w: 320, h: 700 }, 'text only shortens');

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

// Carried out of the window (F03): the pointer holds the frame where it held the card, never off it.
assert.deepEqual(held({ x: 0.25, y: 0.1 }, 280, 400), { x: 70, y: 40 });
assert.deepEqual(held({ x: 1.4, y: -0.2 }, 280, 400), { x: 280, y: 0 }, 'a grab outside the card stays on the frame');

// A carried frame let go hanging off the display comes back on, 16pt in; one on it stays.
assert.deepEqual(within(f(600, 700), area), f(600, 900 - 16 - 400));
assert.deepEqual(within(f(600, 300), area), f(600, 300));

// Resizing from the 8pt band: which edges, then the new rect with the opposite edges kept.
assert.deepEqual(edgesAt(279, 399, 280, 400), { l: false, r: true, t: false, b: true });
assert.equal(edgesAt(140, 200, 280, 400), null);
const big = { w: 1152, h: 700 };
const br = { l: false, r: true, t: false, b: true };
assert.deepEqual(resized(f(100, 100), br, 70, 0, 400 / 280, big), f(100, 100, 350, 500), 'media keeps its shape');
assert.deepEqual(resized(f(100, 100), br, 70, -100, null, big), f(100, 100, 350, 300), 'Shift frees it');
assert.deepEqual(resized(f(100, 100), { l: true, r: false, t: true, b: false }, -70, 0, 400 / 280, big), f(30, 0, 350, 500), 'from the top left, the bottom right stays');
assert.deepEqual(resized(f(100, 100), { l: false, r: false, t: false, b: true }, 0, 100, 400 / 280, big), f(100, 100, 350, 500), 'the bottom alone leads with the height');
assert.equal(resized(f(100, 100), br, -500, 0, 400 / 280, big).w, 160, 'never under 160pt wide');
assert.equal(resized(f(100, 100), br, 2000, 0, 400 / 280, big).h, 700, 'never past 80% of the display');

// Release speed: the last 100ms of the pointer, still once it rested 80ms.
const hist = [];
for (let t = 0; t <= 300; t += 16) sample(hist, t * 2, 100, t); // 2pt/ms to the right
assert.ok(hist.length >= 2 && hist[hist.length - 1].t - hist[0].t <= 100, 'keeps about 100ms');
const v = velocity(hist, 300);
assert.ok(Math.abs(v.x - 2000) < 1 && v.y === 0, JSON.stringify(v));
assert.deepEqual(velocity(hist, 400), { x: 0, y: 0 }, 'rested before letting go');
assert.deepEqual(velocity([], 0), { x: 0, y: 0 });

console.log('frames: ok');
