// Turns a URL into card content. Public oEmbed endpoints first (no accounts),
// then the page's Open Graph tags.
//
// DUPLICATED from app/src/unfurl.ts and app/src/xpost.ts: keep the site handlers
// (YouTube, X, TikTok, Open Graph) in step with the phone. Server-only differences: every fetch goes
// through get(), which refuses private hosts and checks each redirect hop; page
// bodies are read up to a cap; there is no image sizing (expo-image only).
import { hostOf } from './classify';
import type { Env } from './index';

export type Unfurl = {
  title?: string;
  text?: string;
  author?: string;
  handle?: string;
  image?: string;
  w?: number;
  h?: number;
  icon?: string;
  ogType?: string;
  readMin?: number;
  video?: string; // a playable mp4 (X clips)
  duration?: number; // ms
};

/** The URL points at localhost, a private range or a non-web scheme. */
export class BlockedUrl extends Error {}

const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

// SSRF guard. On Cloudflare the edge also refuses hostnames that resolve to
// private IPs (error 1000); this covers literal hosts and redirect targets, and
// protects `wrangler dev`, where nothing else would.
export function assertPublic(raw: string, env: Env) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new BlockedUrl('not a URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new BlockedUrl('only http and https');
  if (env.ALLOW_PRIVATE_FETCH === '1') return;
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || /\.(localhost|local|internal|home\.arpa)$/.test(host)) throw new BlockedUrl('private host');
  // Every IPv6 literal is refused: nobody saves one, and it avoids parsing mapped forms.
  if (host.startsWith('[')) throw new BlockedUrl('IP literal');
  // The URL parser already turned 0x7f.1 and 2130706433 into dotted form.
  const ip = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  if (ip) {
    const [a, b] = ip;
    const reserved =
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && ip[2] === 0) || (a === 198 && (b === 18 || b === 19));
    if (reserved) throw new BlockedUrl('private address');
  }
}

/** fetch with a timeout that re-checks every redirect hop against assertPublic. */
export async function get(env: Env, url: string, ms: number): Promise<{ res: Response; url: string }> {
  for (let hop = 0; hop < 5; hop++) {
    assertPublic(url, env);
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(ms),
      headers: { 'User-Agent': UA, Accept: 'text/html,application/json' },
    });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) return { res, url };
    await res.body?.cancel();
    url = new URL(next, url).toString();
  }
  throw new Error('too many redirects');
}

/** Reads at most max characters, so a huge page can't exhaust the Worker's memory. */
async function readText(res: Response, max: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let out = '';
  while (out.length < max) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return out.slice(0, max);
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”',
  ldquo: '“', ndash: '–', mdash: '—', hellip: '…', middot: '·', copy: '©', reg: '®', trade: '™',
};
const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED[name.toLowerCase()] ?? m);

const strip = (html: string) => decode(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();

function absolute(src: string, page: string) {
  if (/^https?:\/\//i.test(src)) return src;
  const origin = page.match(/^https?:\/\/[^/?#]+/i)?.[0] ?? '';
  if (src.startsWith('//')) return 'https:' + src;
  if (src.startsWith('/')) return origin + src;
  return origin + '/' + src;
}

function meta(html: string, key: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
  return content ? decode(content).trim() : undefined;
}

async function json(env: Env, endpoint: string): Promise<any> {
  const { res } = await get(env, endpoint, 6000);
  return res.ok ? JSON.parse(await readText(res, 200_000)) : null;
}

async function youtube(env: Env, url: string): Promise<Unfurl | null> {
  const j = await json(env, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
  if (!j) return null;
  // Live streams get a thin answer (iframe only): take the title from the iframe and the
  // thumbnail from the video id, which i.ytimg.com always serves.
  const id = url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/)([\w-]{11})/)?.[1];
  const iframeTitle = String(j.html ?? '').match(/title="([^"]*)"/)?.[1];
  return {
    title: j.title ?? (iframeTitle ? decode(iframeTitle) : undefined),
    author: j.author_name,
    image: j.thumbnail_url ?? (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined),
    w: j.thumbnail_width,
    h: j.thumbnail_height,
  };
}

/** The endpoint wants a token derived from the post id (the same formula as Vercel's react-tweet). */
export const xToken = (id: string) => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');

type Variant = { content_type: string; url: string; bitrate?: number };

/** Card fields from a tweet-result answer; null for a deleted or protected post (a tombstone). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromSyndication(j: any): Unfurl | null {
  if (!j?.user?.screen_name || typeof j.text !== 'string') return null;
  let text: string = j.text;
  for (const u of j.entities?.urls ?? []) text = text.replace(u.url, u.display_url);
  // What's left on t.co is the media link; X escapes only these three entities.
  text = text.replace(/\s*https?:\/\/t\.co\/\S+/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
  const m = j.mediaDetails?.[0]; // a photo, or a video/GIF whose media_url_https is the poster
  const mp4 = ((m?.video_info?.variants ?? []) as Variant[])
    .filter((v) => v.content_type === 'video/mp4')
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  const who = {
    author: j.user.name,
    handle: '@' + j.user.screen_name,
    // The post's avatar rides in icon: X's logo on the meta line comes from SourceMark, not the favicon.
    icon: j.user.profile_image_url_https?.replace('_normal.', '_200x200.'),
  };
  // An X Article: the post itself is only its t.co link, so the card comes from the article.
  const a = j.article;
  if (a?.title) {
    const cover = a.cover_media?.media_info;
    return {
      ...who, title: a.title, text: a.preview_text?.trim() || undefined, ogType: 'article',
      image: cover?.original_img_url, w: cover?.original_img_width, h: cover?.original_img_height,
    };
  }
  return {
    ...who,
    // A clip is typed Video, whose card captions with the title (as TikTok's description does).
    title: mp4 && text ? text : undefined,
    text: text || undefined,
    image: m?.media_url_https,
    w: m?.original_info?.width,
    h: m?.original_info?.height,
    video: mp4?.url,
    duration: mp4 ? m.video_info.duration_millis : undefined,
  };
}

// X's syndication answer (what its own embeds read) has the media and avatar; oEmbed is the fallback.
async function x(env: Env, url: string): Promise<Unfurl | null> {
  const id = url.match(/\/status(?:es)?\/(\d+)/)?.[1];
  const j = id ? await json(env, `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${xToken(id)}`).catch((e) => { if (e instanceof BlockedUrl) throw e; return null; }) : null;
  return (j && fromSyndication(j)) ?? xOembed(env, url);
}

async function xOembed(env: Env, url: string): Promise<Unfurl | null> {
  const j = await json(env, `https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`);
  if (!j?.html) return null;
  // The post text is the embed's first <p>; drop the trailing pic/t.co links.
  const p = String(j.html).match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '';
  const handle = String(j.author_url ?? '').split('/').pop();
  return {
    author: j.author_name,
    handle: handle ? '@' + handle : undefined,
    text: strip(p).replace(/\s*(pic\.twitter\.com|https:\/\/t\.co)\/\S+/g, '').trim(),
  };
}

// TikTok's oEmbed stopped returning thumbnails (Nov 2026); the page's embedded JSON still has them.
async function tiktok(env: Env, url: string): Promise<Unfurl | null> {
  const { res } = await get(env, url, 8000);
  if (!res.ok) return null;
  const html = await readText(res, 3_000_000);
  const field = (k: string) => {
    const raw = html.match(new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`))?.[1];
    try { return raw ? (JSON.parse(`"${raw}"`) as string) : undefined; } catch { return undefined; }
  };
  const image = field('originCover') ?? field('cover');
  if (!image) return null;
  const handle = field('uniqueId');
  return { title: field('desc'), author: field('nickname'), handle: handle ? '@' + handle : undefined, image };
}

async function openGraph(env: Env, page: string): Promise<Unfurl> {
  const { res, url } = await get(env, page, 6000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await readText(res, 600_000);
  const image = meta(html, 'og:image') ?? meta(html, 'twitter:image');
  const iconHref = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i)?.[0]?.match(/href=["']([^"']+)["']/i)?.[1];
  const ogType = meta(html, 'og:type');
  let readMin: number | undefined;
  if (ogType === 'article') {
    const body = html.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, ' ');
    const words = strip(body).split(/\s+/).length;
    readMin = Math.max(1, Math.round(words / 230));
  }
  return {
    title: meta(html, 'og:title') ?? (strip(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') || undefined),
    text: meta(html, 'og:description'),
    image: image ? absolute(image, url) : undefined,
    icon: absolute(iconHref ?? '/favicon.ico', url),
    ogType,
    readMin,
  };
}

// Share links like vm.tiktok.com redirect; oEmbed wants the canonical page.
const SHORT = /^(vm\.tiktok\.com|vt\.tiktok\.com|t\.co|pin\.it)$/;

export async function unfurl(env: Env, shared: string): Promise<Unfurl> {
  assertPublic(shared, env);
  let url = shared;
  if (SHORT.test(hostOf(shared))) {
    const hop = await get(env, shared, 6000);
    await hop.res.body?.cancel();
    url = hop.url;
  }
  const host = hostOf(url);
  const special =
    host.endsWith('tiktok.com') ? tiktok :
    host.endsWith('youtube.com') || host === 'youtu.be' ? youtube :
    host === 'x.com' || host === 'twitter.com' ? x :
    null;
  const data = special && (await special(env, url).catch((e) => { if (e instanceof BlockedUrl) throw e; return null; }));
  return data ?? openGraph(env, url);
}
