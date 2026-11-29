// Turns a URL into card content. Public oEmbed endpoints first (no accounts),
// then the page's Open Graph tags.
import { Image } from 'expo-image';
import { hostOf } from './classify';
import { decode } from './item/readable';
import { fromSyndication, syndicationUrl, xPostId } from './xpost';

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

export class OfflineError extends Error {}

const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

async function get(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,application/json' } });
  } catch (e) {
    // fetch rejects with a TypeError when there is no network; an abort is a slow site.
    if (e instanceof TypeError) throw new OfflineError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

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

async function json(endpoint: string) {
  const res = await get(endpoint, 6000);
  return res.ok ? res.json() : null;
}

async function youtube(url: string): Promise<Unfurl | null> {
  const j = await json(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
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

// X's syndication answer has the media and avatar; oEmbed (text and author only) is the fallback.
async function x(url: string): Promise<Unfurl | null> {
  const id = xPostId(url);
  const j = id ? await json(syndicationUrl(id)).catch((e) => { if (e instanceof OfflineError) throw e; return null; }) : null;
  return (j && fromSyndication(j)) ?? xOembed(url);
}

async function xOembed(url: string): Promise<Unfurl | null> {
  const j = await json(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`);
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
async function tiktok(url: string): Promise<Unfurl | null> {
  const res = await get(url, 8000);
  if (!res.ok) return null;
  const html = await res.text();
  const field = (k: string) => {
    const raw = html.match(new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`))?.[1];
    try { return raw ? (JSON.parse(`"${raw}"`) as string) : undefined; } catch { return undefined; }
  };
  const image = field('originCover') ?? field('cover');
  if (!image) return null;
  const handle = field('uniqueId');
  return { title: field('desc'), author: field('nickname'), handle: handle ? '@' + handle : undefined, image };
}

async function openGraph(url: string): Promise<Unfurl> {
  const res = await get(url, 6000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = (await res.text()).slice(0, 600_000);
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

export async function unfurl(shared: string): Promise<Unfurl> {
  const url = SHORT.test(hostOf(shared)) ? (await get(shared, 6000)).url || shared : shared;
  const host = hostOf(url);
  const special =
    host.endsWith('tiktok.com') ? tiktok :
    host.endsWith('youtube.com') || host === 'youtu.be' ? youtube :
    host === 'x.com' || host === 'twitter.com' ? x :
    null;
  const data = special && (await special(url).catch((e) => { if (e instanceof OfflineError) throw e; return null; }));
  return data ?? openGraph(url);
}

/** Image size, for the grid's aspect ratio before layout. Null if it won't load in 6s. */
export async function imageSize(uri: string): Promise<{ w: number; h: number } | null> {
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 6000));
  const ref = await Promise.race([Image.loadAsync(uri).catch(() => null), timeout]);
  return ref ? { w: ref.width, h: ref.height } : null;
}
