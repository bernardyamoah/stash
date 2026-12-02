// Self-check for the no-Worker classification rules. Run: node --experimental-strip-types scripts/check-classify.mjs
import assert from 'node:assert/strict';
import { classify, cleanUrl, tagsFor, urlVariants } from '../src/classify.ts';

const cases = [
  [{ url: 'https://vm.tiktok.com/ZMabc/' }, 'video'],
  [{ url: 'https://www.youtube.com/shorts/abc' }, 'video'],
  [{ url: 'https://www.instagram.com/reel/abc/' }, 'video'],
  [{ url: 'https://www.instagram.com/p/abc/' }, 'image'],
  [{ url: 'https://x.com/rauchg/status/1' }, 'post'],
  [{ url: 'https://x.com/rauchg/status/1', ogType: 'article' }, 'article'],
  [{ url: 'https://x.com/rauchg/article/2' }, 'article'],
  [{ url: 'https://bsky.app/profile/a/post/1', ogType: 'article' }, 'post'],
  [{ url: 'https://mobbin.com/screens/abc' }, 'design'],
  [{ url: 'https://dribbble.com/shots/2384117' }, 'image'],
  [{ url: 'https://uxdesign.cc/quiet-interfaces' }, 'article'],
  [{ url: 'https://example.com/blog/empty-states' }, 'article'],
  [{ url: 'https://example.com/x', ogType: 'article' }, 'article'],
  [{ url: 'https://linear.app' }, 'link'],
  [{ mime: 'image/png' }, 'image'],
  [{ text: '#2B3FFF' }, 'colour'],
  [{ text: '.card:active {\n  scale: 0.97;\n}' }, 'code'],
  [{ text: 'const x = (a) => a + 1;' }, 'code'],
  [{ text: 'Good defaults beat good settings.' }, 'quote'],
  [{ text: 'Use this gradient for the paywall hero' }, 'quote'],
];
for (const [input, want] of cases) assert.equal(classify(input), want, JSON.stringify(input));

assert.deepEqual(tagsFor('Fintech onboarding flow', null), ['onboarding', 'fintech']);
assert.deepEqual(tagsFor('3 spacing rules every interface needs'), []);
assert.deepEqual(tagsFor('Motion and easing for paywall screens'), ['paywall', 'motion']);
assert.equal(cleanUrl('https://www.tiktok.com/@a/video/1?_r=1&_t=ZS-8'), 'https://www.tiktok.com/@a/video/1');
assert.equal(cleanUrl('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'https://youtu.be/dQw4w9WgXcQ');
assert.equal(cleanUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc&t=42'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42');
assert.equal(cleanUrl('https://youtu.be/dQw4w9WgXcQ?t=90'), 'https://youtu.be/dQw4w9WgXcQ?t=90');
assert.equal(cleanUrl('https://example.com/search?s=blue+sofa&utm_medium=x'), 'https://example.com/search?s=blue+sofa');
assert.equal(cleanUrl('https://twitter.com/jack/status/20?s=20&t=abc'), 'https://twitter.com/jack/status/20');
assert.equal(cleanUrl('https://x.com/jack/status/20?s=46&t=xyz'), 'https://x.com/jack/status/20');
assert.equal(cleanUrl('https://example.com/a?id=7&utm_source=nl#top'), 'https://example.com/a?id=7#top');
for (const u of ['http://example.com/a', 'https://www.example.com/a/', 'https://example.com/a/'])
  assert.ok(urlVariants(u).includes('https://example.com/a'), u);
assert.ok(urlVariants('https://example.com').includes('https://example.com/'));
assert.ok(urlVariants('https://example.com/a/?id=7#top').includes('https://example.com/a?id=7#top'));
assert.ok(!urlVariants('https://example.com/a').includes('https://example.com/b'));
console.log(`classify: ${cases.length} cases + cleanUrl ok`);
