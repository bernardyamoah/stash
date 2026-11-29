// A10 reader: a small readability pass. Keeps the article's paragraphs, subheads,
// list items and quotes as plain text blocks. Pure, so scripts/check-embed.mjs can test it.

export type Block = { kind: 'p' | 'h2' | 'h3' | 'li' | 'quote'; text: string };

// Same table as unfurl.ts, copied because that module pulls in expo-image.
const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”',
  ldquo: '“', ndash: '–', mdash: '—', hellip: '…', middot: '·', copy: '©', reg: '®', trade: '™',
};
const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED[name.toLowerCase()] ?? m);

// shortcut: takes the first <article>…last </article> span, so related-post cards inside it leak in; score candidate blocks if that shows up.
const inside = (html: string, tag: string) => html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)</${tag}>`, 'i'))?.[1];

export function readable(html: string): Block[] {
  const scope = inside(html, 'article') ?? inside(html, 'main') ?? inside(html, 'body') ?? html;
  const clean = scope
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|nav|header|footer|aside|form|figure|svg|iframe|button|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const out: Block[] = [];
  for (const [, tag, inner] of clean.matchAll(/<(p|h2|h3|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = decode(inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (text.length < 2) continue;
    const kind = tag.toLowerCase();
    out.push({ kind: kind === 'blockquote' ? 'quote' : (kind as Block['kind']), text });
  }
  return out;
}

/** Below this the page was a shell (app-rendered, paywalled): offer "Open original" instead. */
export const enough = (blocks: Block[]) => blocks.reduce((n, b) => n + b.text.length, 0) >= 500;
