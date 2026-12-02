// Self-check for arrow-key focus over the grid (src/desktop/nav.ts).
// Run: node --experimental-strip-types --no-warnings scripts/check-nav.mjs
import assert from 'node:assert/strict';
import { nextCard } from '../src/desktop/nav.ts';

const box = (id, left, top, w = 240, h = 200) => ({ id, left, top, right: left + w, bottom: top + h });
// Masonry, three columns: heights differ, so rows don't line up.
const grid = [box('a', 0, 0, 240, 300), box('b', 256, 0, 240, 180), box('c', 512, 0, 240, 260),
  box('d', 0, 316, 240, 150), box('e', 256, 196, 240, 220), box('f', 512, 276, 240, 200)];
assert.equal(nextCard(grid, 'a', 'down'), 'd', 'down the same column');
assert.equal(nextCard(grid, 'b', 'down'), 'e');
assert.equal(nextCard(grid, 'a', 'right'), 'b', 'across to the neighbour');
assert.equal(nextCard(grid, 'b', 'left'), 'a');
assert.equal(nextCard(grid, 'e', 'up'), 'b');
assert.equal(nextCard(grid, 'c', 'right'), null, 'nothing past the last column');
assert.equal(nextCard(grid, 'a', 'up'), null, 'nothing above the first row');
assert.equal(nextCard(grid, 'd', 'down'), null, 'nothing below the last card of a column');
assert.equal(nextCard(grid, null, 'down'), 'a', 'no focus yet: the first card');
assert.equal(nextCard(grid, 'gone', 'left'), 'a', 'a card that left the view: the first card');
assert.equal(nextCard([], 'a', 'down'), null, 'no cards');

// A list: rows stacked, left and right go nowhere.
const list = [box('x', 0, 0, 800, 48), box('y', 0, 52, 800, 48), box('z', 0, 104, 800, 48)];
assert.equal(nextCard(list, 'x', 'down'), 'y');
assert.equal(nextCard(list, 'z', 'up'), 'y');
assert.equal(nextCard(list, 'y', 'left'), null);
console.log('nav: grid, list and edges ok');
