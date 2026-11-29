// Pure text rules for capture, kept free of native imports so check-text.mjs can run them in Node.

/** "#Motion Design!" -> "motion-design": no '#', lower case, at most 24 characters. */
export function slug(s: string): string {
  return s.toLowerCase().replace(/^#+/, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+/, '').slice(0, 24).replace(/-+$/, '');
}

// shortcut: Android 13 marks password-manager copies with EXTRA_IS_SENSITIVE, which expo-clipboard
// doesn't expose, so this guesses (codes, tokens, passwords); read the flag natively if it misfires.
export function looksSecret(s: string): boolean {
  const t = s.trim();
  if (/^\d{4,8}$/.test(t) || /^eyJ[\w-]+\.[\w-]+/.test(t)) return true; // one-time codes, JWTs
  return /^\S{8,128}$/.test(t) && /\d/.test(t) && /\p{L}/u.test(t) && !/[./]/.test(t);
}

/** Cheap content fingerprint (FNV-1a). Big strings (a pasted image) are sampled, about 4k reads. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  const step = Math.max(1, Math.floor(s.length / 4096));
  for (let i = 0; i < s.length; i += step) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length.toString(36);
}
