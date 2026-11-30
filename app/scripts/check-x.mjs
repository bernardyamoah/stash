// Self-check for X posts: the syndication token and the answer-to-card mapping.
// Run: node --experimental-strip-types --no-warnings scripts/check-x.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fromSyndication, syndicationUrl, xPostId, xToken } from '../src/xpost.ts';

const s = JSON.parse(readFileSync(new URL('./x-samples.json', import.meta.url), 'utf8'));

// Tokens the live endpoint accepted (29 Nov 2026).
assert.equal(xToken('20'), '6dq1a2xwd93');
assert.equal(xToken('1683920951807971329'), '42y6zv7ufp');
assert.equal(syndicationUrl('20'), 'https://cdn.syndication.twimg.com/tweet-result?id=20&lang=en&token=6dq1a2xwd93');

assert.equal(xPostId('https://x.com/jack/status/20'), '20');
assert.equal(xPostId('https://twitter.com/i/web/status/1668408059125702661?s=20'), '1668408059125702661');
assert.equal(xPostId('https://x.com/jack'), undefined);

// Photo: first photo is the media, the pic link leaves the text, the avatar is the larger size.
assert.deepEqual(fromSyndication(s.photo), {
  author: 'The Ellen Show', handle: '@TheEllenShow',
  icon: s.photo.user.profile_image_url_https.replace('_normal.', '_200x200.'),
  title: undefined, text: "If only Bradley's arm was longer. Best photo ever. #oscars",
  image: 'https://pbs.twimg.com/media/BhxWutnCEAAtEQ6.jpg', w: 1920, h: 1080, video: undefined, duration: undefined,
});

// Video: poster as media, the highest-bitrate mp4 to play, a title for the Video card.
const v = fromSyndication(s.video);
assert.equal(v.image, 'https://pbs.twimg.com/ext_tw_video_thumb/1668388166598787079/pu/img/mA7mfmJyXKLcGmo_.jpg');
assert.equal(v.video, 'https://video.twimg.com/ext_tw_video/1668388166598787079/pu/vid/1280x720/cgF7yrTZB8KcydKN.mp4?tag=12');
assert.deepEqual([v.w, v.h, v.duration], [1920, 1080, 15749]);
assert.equal(v.handle, '@dillionverma');
assert.ok(v.text.endsWith('#buildinpublic @buildspace'), v.text);
assert.equal(v.title, v.text);

// A link post: t.co becomes the readable link, X's &lt; escapes are undone, no media.
const l = fromSyndication(s.link);
assert.ok(l.text.includes('the Twitter <iframe>'), l.text);
assert.ok(l.text.endsWith('vercel.com/blog/introduci…'), l.text);
assert.equal(l.image, undefined);
assert.equal(l.video, undefined);

// Text only.
assert.equal(fromSyndication(s.text).text, 'just setting up my twttr');
assert.equal(fromSyndication(s.text).author, 'jack');

// An X Article: the post is only a t.co link, so title, preview and cover come from the article.
const a = fromSyndication(s.article);
assert.equal(a.title, 'How to Make Your Product Unforgettable (The Most Ignored Skill in Design)');
assert.ok(a.text.startsWith('close your eyes and think of Netflix.'), a.text);
assert.deepEqual([a.image, a.w, a.h, a.ogType], ['https://pbs.twimg.com/media/HYPrLx8XUAAmUT5.jpg', 1813, 725, 'article']);
assert.equal(a.handle, '@' + s.article.user.screen_name);

// Deleted post or empty answer: null, so unfurl falls back to oEmbed.
assert.equal(fromSyndication(s.tombstone), null);
assert.equal(fromSyndication({}), null);
assert.equal(fromSyndication(null), null);

console.log('check-x: ok');
