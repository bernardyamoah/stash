// The 8-character pairing code (API.md: Crockford base32, two groups of four, "ABCD-EFGH").
// Pure, so test/code.test.ts runs it in Node.

export const CODE_LENGTH = 8;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
// Crockford reads these as the digits they look like.
const ALIAS: Record<string, string> = { I: '1', L: '1', O: '0' };

/** Typed or pasted text -> up to 8 code characters. Case, dashes and spaces don't matter. */
export function cleanCode(raw: string): string {
  // A pasted pairing link (stash://pair?u=...&c=ABCD-EFGH) carries the code in `c`.
  const fromLink = raw.match(/[?&]c=([^&\s]+)/)?.[1];
  let out = '';
  for (const ch of (fromLink ? decodeURIComponent(fromLink) : raw).toUpperCase()) {
    const c = ALIAS[ch] ?? ch;
    if (!ALPHABET.includes(c)) continue;
    out += c;
    if (out.length === CODE_LENGTH) break;
  }
  return out;
}

/** "ABCDEFGH" -> "ABCD-EFGH", the form the Worker hands out. */
export const formatCode = (clean: string): string =>
  clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;

export const isComplete = (clean: string): boolean => clean.length === CODE_LENGTH;

/** The library address inside a pasted pairing link, if any. */
export function linkBaseUrl(raw: string): string | null {
  const u = raw.match(/[?&]u=([^&\s]+)/)?.[1];
  return u ? decodeURIComponent(u) : null;
}

export type PairFail = { kind: 'expired' | 'invalid' | 'offline' | 'unreachable' | 'other'; text: string };

/** What a failed claim says (FLOW.md Errors, word for word), by the Worker's status (0: no answer). */
export function pairFail(status: number, message?: string, online = globalThis.navigator?.onLine ?? true): PairFail {
  switch (status) {
    case 0:
      // No answer while the network is up: the library (or its DNS) is the problem, not the Wi-Fi.
      return online ? { kind: 'unreachable', text: "Can't reach your library." } : { kind: 'offline', text: 'No internet.' };
    case 410:
      return { kind: 'expired', text: 'This code expired. Ask for a new one.' };
    case 400:
    case 404:
      return { kind: 'invalid', text: "That's not a Stash code." };
    case 429:
      return { kind: 'other', text: 'Too many tries. Wait a while, then ask for a new code.' };
    default:
      return { kind: 'other', text: message || "Couldn't connect." };
  }
}
