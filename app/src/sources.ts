// Source label and dot colour for the meta line (DESIGN.md: brand colour as a 6px dot only).
import { TYPE_LABEL, type ItemType } from './classify';
import type { Colors } from './theme';

import { BRANDS as LOGOS, type Brand } from './brands';

// The meta line shows the app's real logo (design decision, 28 Nov 2026), then the page's favicon,
// then a plain dot when neither exists.
export type Source = { label: string; logo?: Brand; dot: (c: Colors) => string };

const ALIAS: Record<string, string> = {
  'youtu.be': 'youtube.com', 'twitter.com': 'x.com', 'threads.com': 'threads.net', 'pin.it': 'pinterest.com',
};
const LABEL: Record<string, string> = {
  'tiktok.com': 'TikTok', 'instagram.com': 'Instagram', 'mobbin.com': 'Mobbin', 'youtube.com': 'YouTube',
  'x.com': 'X', 'threads.net': 'Threads', 'medium.com': 'Medium', 'dribbble.com': 'Dribbble',
  'behance.net': 'Behance', 'vimeo.com': 'Vimeo', 'bsky.app': 'Bluesky', 'pinterest.com': 'Pinterest',
  'reddit.com': 'Reddit', 'spotify.com': 'Spotify', 'soundcloud.com': 'SoundCloud',
};

// Share referrers are package names. Package visibility hides other apps' labels
// on Android 11+, so the common ones are named here.
const APPS: Record<string, string> = {
  'com.zhiliaoapp.musically': 'tiktok.com',
  'com.ss.android.ugc.trill': 'tiktok.com',
  'com.instagram.android': 'instagram.com',
  'com.twitter.android': 'x.com',
  'com.instagram.barcelona': 'threads.net',
  'com.google.android.youtube': 'youtube.com',
  'com.android.chrome': 'Chrome',
  'org.mozilla.firefox': 'Firefox',
  'com.brave.browser': 'Brave',
  'com.google.android.apps.photos': 'Photos',
  'com.google.android.gm': 'Gmail',
  'com.whatsapp': 'WhatsApp',
  'org.telegram.messenger': 'Telegram',
  'com.reddit.frontpage': 'reddit.com',
  'com.pinterest': 'pinterest.com',
  'com.spotify.music': 'spotify.com',
  'com.oneplus.gallery': 'Gallery',
  'com.coloros.gallery3d': 'Gallery',
};

// System pieces that sit between the app and us; never shown as a source.
const PLUMBING = /^(android|com\.android\.intentresolver|com\.android\.systemui|com\.android\.shell|com\.google\.android\.apps\.nexuslauncher)$/;

export function sourceFromReferrer(pkg: string | null | undefined): string | null {
  if (!pkg || PLUMBING.test(pkg)) return null;
  return APPS[pkg] ?? null;
}

export function describeSource(source: string | null, type: string): Source {
  if (type === 'note') return { label: 'Note', dot: (c) => c.accent };
  if (!source) return { label: TYPE_LABEL[type as ItemType] ?? 'Saved', dot: (c) => c.textSecondary };
  const base = source.split('.').slice(-2).join('.');
  const key = ALIAS[source] ?? ALIAS[base] ?? (LOGOS[source] || LABEL[source] ? source : base);
  return {
    label: LABEL[key] ?? source,
    logo: LOGOS[key],
    dot: key === 'mobbin.com' ? () => '#5B5BF7' : (c) => c.textSecondary,
  };
}

/** Near-black brand colours (TikTok, X, GitHub…) take text-primary so they survive dark mode. */
export function logoColor(hex: string, c: Colors) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.2 ? c.textPrimary : hex;
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  const d = new Date(ms);
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
  return d.getFullYear() === new Date(now).getFullYear() ? `${d.getDate()} ${month}` : `${d.getDate()} ${month} ${d.getFullYear()}`;
}
