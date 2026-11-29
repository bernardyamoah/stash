// The pairing QR (sync makePairCode().qr): stash://pair?u=<baseUrl>&c=<code>. Pure, so check-pairlink.mjs runs it in Node.

/** A scanned code is untrusted: only an http(s) library URL and an 8-character Crockford code pass. */
export function parsePairLink(raw: string): { url: string; code: string } | null {
  const m = /^stash:\/\/pair\/?\?(.+)$/i.exec(raw.trim());
  if (!m) return null;
  const q: Record<string, string> = {};
  for (const kv of m[1].split('&')) {
    const i = kv.indexOf('=');
    if (i < 1) continue;
    try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch { return null; }
  }
  const url = (q.u ?? '').trim();
  const code = (q.c ?? '').replace(/-/g, '').toUpperCase();
  if (!/^https?:\/\/[^\s/?#]+\S*$/i.test(url) || !/^[0-9A-HJKMNP-TV-Z]{8}$/.test(code)) return null;
  return { url, code };
}
