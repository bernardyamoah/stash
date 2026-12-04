// Self-check for floating frames' sizes and snapping (src/desktop/snap.ts).
// Run: node --experimental-strip-types --no-warnings scripts/check-frames.mjs
import assert from 'node:assert/strict';
import { defaultWidth, dockState, docksOnThrow, edgesAt, fitTall, held, isMedia, landing, project, pull, ratioOf, resized, roomFor, sample, shapeOf, snapRect, velocity, within } from '../src/desktop/snap.ts';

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

// Drag to dock (docs/drag-to-dock.md): a 1200pt window at x 100, its panel column the right 440.
const win = { x: 100, y: 100, w: 1200, h: 800 };
const R = win.x + win.w;
const dk = { win, col: { x: R - 440, y: 128, w: 440, h: 772 } };
const mid = 500;
assert.equal(dockState('off', { x: R + 90, y: mid }, dk), 'near', 'off to near in the band outside');
assert.equal(dockState('off', { x: R + 100, y: mid }, dk), 'off', 'past the band');
assert.equal(dockState('near', { x: R - 30, y: mid }, dk), 'armed', 'near to armed inside the column');
assert.equal(dockState('near', { x: R - 10, y: mid }, dk), 'near', 'not yet 24pt in');
assert.equal(dockState('armed', { x: R + 5, y: mid }, dk), 'armed', 'holds 5pt back out');
assert.equal(dockState('armed', { x: R + 10, y: mid }, dk), 'near', 'leaves 10pt out');
assert.equal(dockState('armed', { x: dk.col.x - 20, y: mid }, dk), 'armed', 'holds 20pt left of the column');
assert.equal(dockState('armed', { x: dk.col.x - 30, y: mid }, dk), 'off', 'leaves 30pt left, over the grid');
assert.equal(dockState('off', { x: R + 40, y: win.y - 30 }, dk), 'off', 'above the window');
assert.equal(dockState('off', { x: R + 40, y: win.y + win.h + 30 }, dk), 'off', 'below the window');
assert.equal(dockState('off', { x: R + 40, y: win.y - 20 }, dk), 'near', 'within 24pt above');
// A throw from the band: one that lands in the column docks; past it over the grid, or short, doesn't.
assert.equal(docksOnThrow({ x: R + 60, y: mid }, { x: -400, y: 0 }, dk), true, 'into the column');
assert.equal(docksOnThrow({ x: R + 60, y: mid }, { x: -800, y: 0 }, dk), true, 'lands deep in the column');
assert.equal(docksOnThrow({ x: R + 60, y: mid }, { x: -2000, y: 0 }, dk), false, 'a fast flick through it, over the grid');
assert.equal(docksOnThrow({ x: R + 60, y: mid }, { x: -100, y: 0 }, dk), false, 'falls short');
assert.equal(docksOnThrow({ x: R + 60, y: mid }, { x: -400, y: -2000 }, dk), false, 'thrown up out of it');
assert.equal(roomFor(759), false);
assert.equal(roomFor(760), true);
// Pulling the panel by its bar: leftward only, the veil thins over 96pt, lifts at 64pt.
assert.deepEqual(pull(-32), { x: -32, veil: 1 - 32 / 96, lift: false });
assert.deepEqual(pull(-64), { x: -64, veil: 1 - 64 / 96, lift: true });
assert.deepEqual(pull(20), { x: 0, veil: 1, lift: false }, 'never right of its spot');

console.log('frames: ok');
