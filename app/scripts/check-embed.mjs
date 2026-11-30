// Self-check for the media embeds, the duration clock and the reader's text pass.
// Run: node --experimental-strip-types --no-warnings scripts/check-embed.mjs
import assert from 'node:assert/strict';
import { embedFor, needsResolve } from '../src/item/embed.ts';
import { clock } from '../src/item/clock.ts';
import { decode, enough, readable } from '../src/item/readable.ts';

const yt = (id) => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&autoplay=1`;
const cases = [
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', yt('dQw4w9WgXcQ')],
  ['https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ', 'youtube', yt('dQw4w9WgXcQ')],
  ['https://youtu.be/dQw4w9WgXcQ', 'youtube', yt('dQw4w9WgXcQ')],
  ['https://www.youtube.com/shorts/aBcDeFgHiJk', 'youtube', yt('aBcDeFgHiJk')],
  ['https://www.youtube.com/live/aBcDeFgHiJk', 'youtube', yt('aBcDeFgHiJk')],
  ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', yt('dQw4w9WgXcQ')],
  ['https://www.tiktok.com/@design.tips/video/7301234567890123456', 'tiktok', 'https://www.tiktok.com/player/v1/7301234567890123456?autoplay=1'],
  ['https://vimeo.com/76979871', 'vimeo', 'https://player.vimeo.com/video/76979871?autoplay=1'],
  ['https://vimeo.com/channels/staffpicks/76979871', 'vimeo', 'https://player.vimeo.com/video/76979871?autoplay=1'],
  ['https://www.instagram.com/reel/C1a2b3c4d5e/', 'instagram', 'https://www.instagram.com/reel/C1a2b3c4d5e/embed'],
  ['https://www.instagram.com/reels/C1a2b3c4d5e/', 'instagram', 'https://www.instagram.com/reel/C1a2b3c4d5e/embed'],
  ['https://www.instagram.com/p/C1a2b3c4d5e/', 'instagram', 'https://www.instagram.com/p/C1a2b3c4d5e/embed'],
];
for (const [url, site, src] of cases) {
  const e = embedFor(url);
  assert.equal(e?.site, site, url);
  assert.equal(e?.src, src, url);
}
assert.ok(embedFor('https://www.youtube.com/shorts/aBcDeFgHiJk').ratio > 1, 'shorts are portrait');
assert.ok(embedFor('https://youtu.be/dQw4w9WgXcQ').ratio < 1, 'watch is landscape');
for (const url of [null, '', 'https://www.youtube.com/', 'https://www.youtube.com/@channel', 'https://vimeo.com/about',
  'https://www.instagram.com/someone/', 'https://vm.tiktok.com/ZMabc/', 'https://www.tiktok.com/@someone', 'https://example.com/watch?v=dQw4w9WgXcQ']) {
  assert.equal(embedFor(url), null, String(url));
}
assert.equal(needsResolve('https://vm.tiktok.com/ZMabc/'), true);
assert.equal(needsResolve('https://www.tiktok.com/@a/video/1'), false);

assert.equal(clock(0), '0:00');
assert.equal(clock(48_000), '0:48');
assert.equal(clock(605_400), '10:05');
assert.equal(clock(3_723_000), '1:02:03');

const page = `<html><body><nav><ul><li>Home</li><li>About</li></ul></nav>
<article><header><h1>Title</h1></header>
<p>Most products are <em>loud</em> by default.<br>Every surface competes.</p>
<script>var p = "<p>not this</p>";</script>
<h2>Quiet &amp; calm</h2><blockquote><p>A quiet interface steps back.</p></blockquote>
<ul><li>One loud thing</li></ul><figure><img src="x"><figcaption><p>caption</p></figcaption></figure>
<p> </p></article><footer><p>© 2026</p></footer></body></html>`;
const flat = (bs) => bs.map((b) => ('text' in b ? { kind: b.kind, text: b.text } : b));
assert.deepEqual(flat(readable(page)), [
  { kind: 'p', text: 'Most products are loud by default. Every surface competes.' },
  { kind: 'h2', text: 'Quiet & calm' },
  { kind: 'quote', text: 'A quiet interface steps back.' },
  { kind: 'li', text: 'One loud thing' },
]);
assert.deepEqual(readable(page)[0].runs, [{ text: 'Most products are ' }, { text: 'loud', i: true }, { text: ' by default. Every surface competes.' }]);

// Formatting and media: runs, links made absolute, numbered lists, figures, code, dividers, lazy images, no icons.
const rich = readable(`<article><h1>Title</h1>
<p>Has a <strong>sound <em>world</em></strong>, <a href="/study">read it</a> or <a href="javascript:x">not</a>, <code>play()</code>.</p>
<ol><li>first</li><li>second <b>one</b></li></ol>
<figure><img data-src="img/a.jpg" src="data:image/gif;base64,R0"><figcaption>The <em>location</em> matters.</figcaption></figure>
<hr><pre><code>play('confirm')
  .then(done)</code></pre>
<p>Logo <img src="https://cdn.x.com/i.png" width="16"> inline <img src="//cdn.x.com/b.png"></p><hr></article>`, 'https://site.com/blog/post?x=1');
assert.deepEqual(rich[0].runs, [
  { text: 'Has a ' }, { text: 'sound ', b: true }, { text: 'world', b: true, i: true }, { text: ', ' },
  { text: 'read it', href: 'https://site.com/study' }, { text: ' or not, ' }, { text: 'play()', code: true }, { text: '.' },
]);
assert.deepEqual(rich.slice(1, 3).map((b) => [b.kind, b.n, b.text]), [['li', 1, 'first'], ['li', 2, 'second one']]);
assert.deepEqual(rich[3], { kind: 'img', src: 'https://site.com/blog/img/a.jpg', caption: 'The location matters.' });
assert.deepEqual(rich[4], { kind: 'hr' });
assert.deepEqual(rich[5], { kind: 'pre', text: "play('confirm')\n  .then(done)" });
assert.equal(rich[6].text, 'Logo inline');
assert.deepEqual(rich[7], { kind: 'img', src: 'https://cdn.x.com/b.png' });
assert.equal(rich.length, 8, 'the leading h1 and the trailing hr are dropped');
// Author photos and the cover above the text stay out; an image in the body stays in.
assert.deepEqual(readable(`<article><img src="https://s.com/cover.jpg"><div class="byline"><img class="author-avatar" src="https://s.com/me.jpg"> Tobi</div>
<p>First paragraph of the piece.</p><img alt="Tobi's profile photo" src="https://s.com/t.jpg"><img src="https://cdn.s.com/u/avatar/1.png"><img src="https://s.com/body.jpg" width="1200"></article>`)
  .filter((b) => b.kind === 'img').map((b) => b.src), ['https://s.com/body.jpg']);
assert.deepEqual(readable('<p>Words <img src="./a.png"> <img src="../b/c.png"></p>', 'https://s.com/x/y/post/').filter((b) => b.kind === 'img').map((b) => b.src), ['https://s.com/x/y/post/a.png', 'https://s.com/x/y/b/c.png']);
assert.equal(enough(readable(page)), false);
assert.equal(enough([{ kind: 'p', text: 'x'.repeat(500) }]), true);
assert.deepEqual(readable('<body><div id="root"></div></body>'), []);
assert.equal(decode('&#x110000; &#9999999999; &amp; &#233; &#x2014; &bogus;'), '&#x110000; &#9999999999; & é — &bogus;'); // out of range stays as written

console.log(`embed: ${cases.length} links + clock + reader ok`);
