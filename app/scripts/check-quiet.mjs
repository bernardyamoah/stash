// Self-check for the note "Send to Quiet" writes (src/desktop/quietNote.ts).
// Run: node --experimental-strip-types --no-warnings scripts/check-quiet.mjs
import assert from 'node:assert/strict';
import { quietNote } from '../src/desktop/quietNote.ts';

const save = (s) => ({ url: null, title: null, text: null, author: null, handle: null, note: null, tags: [], type: 'link', label: 'Link', source: null, picture: null, ...s });
const note = (...saves) => quietNote('Board', null, saves.map(save));

assert.equal(quietNote('Kitchen', 'Ideas for\nthe *new* one', [save({
  url: 'https://e.com/a', title: 'Oak', text: 'First.\n\nSecond.', author: 'Ann', handle: '@ann', source: 'Mobbin', tags: ['wood', 'light'], note: 'Ask Kofi', picture: '/tmp/0.png',
})]), `Ideas for

the \\*new\\* one

## [Oak](https://e.com/a)

![](</tmp/0.png>)

Ann · \\@ann · Mobbin · \\#wood \\#light

First\\.

Second\\.

**Note:** Ask Kofi`);
assert.equal(quietNote('Board', 'board', []), '', 'a description that repeats the name');

// Titles: the text's first line, then the source, then the type; nothing is said twice.
assert.equal(note({ type: 'note', text: 'Buy oak\nand nails' }), '## Buy oak\n\nand nails');
assert.equal(note({ title: 'Oak', text: ' oak ', author: 'Oak' }), '## Oak');
assert.equal(note({ source: 'Mobbin' }), '## Mobbin');
assert.equal(note({ label: 'Image' }), '## Image');
const long = note({ type: 'note', text: '😀'.repeat(100) });
assert.equal(long, `## ${'😀'.repeat(79)}…\n\n${'😀'.repeat(100)}`, 'a long first line is cut between characters and kept whole below');

// Quotes, posts and code.
assert.equal(note({ type: 'quote', title: 'Q', text: 'One\n\n# Two' }), '## Q\n\n> One\n>\n> \\# Two');
assert.equal(note({ type: 'code', title: 'C', text: 'a\n  b ````\n```\n![x](/s.png)' }), '## C\n\n`````\na\n  b ````\n```\n![x](/s.png)\n`````');

// Text from elsewhere can't become Markdown, wherever it lands.
const hostile = ['![x](/Users/me/secret.png)', '[a](file:///etc/passwd)', '[[Wiki]]', '<img src="/Users/me/secret.png">', '# Head', '- item', '1. item', '> quote', '```', '| a | b |', '\\![x](/a.png)', '&#33;[x](/a.png)', '===', 'https://evil.com', 'www.evil.com', 'a@evil.com'];
for (const h of hostile) {
  const md = quietNote(h, `${h}\n.`, [save({ type: 'note', title: `T ${h}`, text: `x\r${h}\u2028${h}`, author: h, handle: h, source: h, tags: [h], note: h })]);
  const bare = md.replace(/\\[!-/:-@[-`{-~]/g, '').replace(/^## |\*\*Note:\*\*/gm, '');
  assert.doesNotMatch(bare, /[!-/:-@[-`{-~]/, h);
}

// Only web links, with nothing in them that could end the link.
assert.equal(note({ title: 'T', url: 'https://e.com/a (b)?q=[1]\\<2>' }), '## [T](https://e.com/a%20%28b%29?q=%5B1%5D%5C%3C2%3E)');
for (const url of ['javascript:alert(1)', 'file:///etc/passwd', '/Users/me/secret.png', 'nonsense']) assert.equal(note({ title: 'T', url }), '## T', url);
console.log('quiet: note, titles, links and hostile text ok');
