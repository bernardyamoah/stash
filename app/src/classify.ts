// Type and tag rules for a phone with no sync Worker (brief A2). With a Worker,
// Jev (TypeSafe) classifies on the server and replaces these answers; keep this
// the single entry point so that swap touches nothing else.

export type ItemType =
  | 'image' | 'video' | 'audio' | 'article' | 'link' | 'design' | 'post' | 'quote' | 'note' | 'code' | 'colour';

export type ClassifyInput = {
  url?: string | null;
  mime?: string | null;
  text?: string | null;
  ogType?: string | null;
};

export const hostOf = (url: string) =>
  (url.match(/^https?:\/\/([^/?#]+)/i)?.[1] ?? '').toLowerCase().replace(/^(www|m|mobile)\./, '');

// Share links carry per-share tracking params (TikTok _r/_t, YouTube si, Instagram igsh, utm_*);
// without stripping them the same post shared twice is never "Already saved".
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|mc_eid|si|igsh|igshid|_r|_t|ref_src|ref_url)$/i;
// X puts a bare s and t on its share links; elsewhere they are a search term and a YouTube timestamp.
const X_SHARE = /^(s|t)$/i;
const isX = (url: string) => /^(x|twitter)\.com$/.test(hostOf(url));
export function cleanUrl(url: string): string {
  const [base, hash] = url.split('#');
  const [path, query] = base.split('?');
  const x = isX(base);
  const keep = (query ?? '').split('&').filter((kv) => {
    const k = kv.split('=')[0];
    return kv && !TRACKING.test(k) && !(x && X_SHARE.test(k));
  });
  return path + (keep.length ? '?' + keep.join('&') : '') + (hash ? '#' + hash : '');
}

/** The same page as http or https, with or without www and a trailing slash, so "Already saved" finds it. */
export function urlVariants(url: string): string[] {
  const m = url.match(/^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)(.*)$/i);
  if (!m) return [url];
  const [, host, path, rest] = m;
  const p = path.replace(/\/+$/, '');
  const out = new Set([url]);
  for (const scheme of ['https', 'http']) for (const www of ['', 'www.']) for (const slash of ['', '/']) out.add(`${scheme}://${www}${host}${p}${slash}${rest}`);
  return [...out];
}

const is = (host: string, ...domains: string[]) =>
  domains.some((d) => host === d || host.endsWith('.' + d));

export function classify({ url, mime, text, ogType }: ClassifyInput): ItemType {
  if (mime?.startsWith('image/')) return 'image';
  if (mime?.startsWith('video/')) return 'video';
  if (mime?.startsWith('audio/')) return 'audio';
  if (url) {
    const host = hostOf(url);
    const path = url.replace(/^https?:\/\/[^/?#]+/i, '').toLowerCase();
    if (is(host, 'tiktok.com', 'youtube.com', 'youtu.be', 'vimeo.com')) return 'video';
    if (is(host, 'instagram.com')) return /^\/(reels?|tv)\//.test(path) ? 'video' : 'image';
    if (is(host, 'x.com', 'twitter.com')) return ogType === 'article' || path.includes('/article/') ? 'article' : 'post';
    if (is(host, 'threads.net', 'threads.com', 'bsky.app')) return 'post';
    if (is(host, 'mobbin.com', 'screenlane.com', 'pageflows.com')) return 'design';
    if (is(host, 'dribbble.com', 'behance.net', 'pinterest.com', 'pin.it')) return 'image';
    if (/\.(png|jpe?g|webp|gif|avif)(\?|$)/.test(path)) return 'image';
    if (ogType === 'article') return 'article';
    if (is(host, 'medium.com', 'substack.com', 'uxdesign.cc', 'smashingmagazine.com')) return 'article';
    if (/\/(blog|posts?|articles?|writing|essays?)\//.test(path)) return 'article';
    if (ogType?.startsWith('video')) return 'video';
    return 'link';
  }
  const body = (text ?? '').trim();
  if (/^(#[0-9a-f]{3}|#[0-9a-f]{6}|rgba?\([^)]*\)|hsla?\([^)]*\))$/i.test(body)) return 'colour';
  if (looksLikeCode(body)) return 'code';
  return 'quote';
}

function looksLikeCode(s: string) {
  const lines = s.split('\n');
  let score = 0;
  if (/[{};]\s*$/m.test(s)) score++;
  if (/^\s{2,}\S/m.test(s) && lines.length > 1) score++;
  if (/=>|===|!==|::|<\/?[a-z][\w-]*[\s>]|\b(const|let|function|return|import|export|class|def|fn|func|select|from)\b/i.test(s)) score++;
  if (/[a-z-]+\s*:\s*[^;]+;/.test(s)) score++; // css declarations
  return score >= 2;
}

// Seed vocabulary from brief A2. Rules match keywords; Jev answers true/false per tag.
const TAGS: Record<string, string[]> = {
  onboarding: ['onboarding', 'welcome screen', 'sign up', 'signup', 'get started'],
  paywall: ['paywall', 'subscription', 'go premium', 'upgrade to'],
  pricing: ['pricing', 'price plans?'],
  checkout: ['checkout', 'cart', 'payment'],
  settings: ['settings', 'preferences'],
  'empty-states': ['empty states?'],
  dashboard: ['dashboard', 'analytics'],
  charts: ['charts?', 'graphs?', 'data ?viz'],
  typography: ['typography', 'typeface', 'fonts?', 'type scale', 'lettering'],
  colour: ['colou?rs?', 'palette', 'gradient'],
  motion: ['motion', 'animations?', 'animate', 'transitions?', 'easing', 'micro-?interactions?'],
  illustration: ['illustrations?'],
  branding: ['brand(ing)?', 'identity', 'logos?'],
  icons: ['icons?', 'iconography'],
  fintech: ['fintech', 'banking', 'bank', 'finance', 'wallet', 'crypto', 'budget', 'savings'],
  health: ['health', 'fitness', 'workout', 'wellness'],
  social: ['social'],
  productivity: ['productivity', 'to-?do', 'notes app', 'calendar'],
};

export function tagsFor(...parts: (string | null | undefined)[]): string[] {
  const hay = parts.filter(Boolean).join(' \n ').toLowerCase();
  return Object.entries(TAGS)
    .filter(([, words]) => new RegExp(`\\b(${words.join('|')})\\b`).test(hay))
    .map(([tag]) => tag)
    .slice(0, 3);
}

// Home filter chips (brief A2) and which types each one shows.
export const FILTERS: { label: string; types: ItemType[] | null }[] = [
  { label: 'All', types: null },
  { label: 'Images', types: ['image', 'design'] },
  { label: 'Videos', types: ['video'] },
  { label: 'Posts', types: ['post'] },
  { label: 'Articles', types: ['article'] },
  { label: 'Links', types: ['link'] },
  { label: 'Text', types: ['quote', 'note'] },
  { label: 'Code', types: ['code'] },
];

export const TYPE_LABEL: Record<ItemType, string> = {
  image: 'Image', video: 'Video', audio: 'Audio', article: 'Article', link: 'Link', design: 'Design screen',
  post: 'Post', quote: 'Quote', note: 'Note', code: 'Code', colour: 'Colour',
};
