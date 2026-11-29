// Which pages the extension can save (brief C: browser pages and the Web Store show
// "can't save this page"). Pure, so test/url.test.ts runs it in Node.
import type { Blocked } from './types.ts';

// Store pages refuse extension scripts, so the toast and page reading can't run there either.
const STORES: readonly [host: string, path: string][] = [
  ['chromewebstore.google.com', '/'],
  ['chrome.google.com', '/webstore'],
  ['microsoftedge.microsoft.com', '/addons'],
];

/** "https://www.Figma.com/x" -> "figma.com". Empty for anything that isn't a URL with a host. */
export function hostOf(url: string | undefined | null): string {
  try {
    return new URL(url ?? '').hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Why a page can't be saved, or null when it can. */
export function blockReason(url: string | undefined | null, neverSave: readonly string[] = []): Blocked | null {
  let u: URL;
  try {
    u = new URL(url ?? '');
  } catch {
    return 'browser'; // no URL at all: Chrome hides it on its own pages
  }
  if (u.protocol === 'file:') return 'file';
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'browser'; // chrome:, edge:, about:, view-source:, extensions
  const host = u.hostname.toLowerCase();
  if (STORES.some(([h, p]) => host === h && u.pathname.startsWith(p))) return 'store';
  const bare = host.replace(/^www\./, '');
  if (neverSave.some((site) => bare === site || bare.endsWith('.' + site))) return 'never';
  return null;
}

/** What someone typed into "Never save on" -> a bare host, or null when it isn't one. */
export function siteOf(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  try {
    const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '');
    return host === 'localhost' || /^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** The library address as typed -> its base URL (origin plus any path, like /api, minus a trailing /v1), or null unless it is http(s). */
export function libraryOrigin(input: string): string | null {
  try {
    const u = new URL(input.trim());
    const path = u.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin + path : null;
  } catch {
    return null;
  }
}

/** "http://localhost:8787/" -> "localhost:8787", for showing which library this is. */
export function addressOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
