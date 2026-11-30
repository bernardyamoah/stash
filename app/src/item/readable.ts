// A10 reader: a small readability pass. Keeps the article's paragraphs, subheads, lists, quotes, code,
// images with their captions and dividers, and inside text its bold, italic, code and links.
// Pure, so scripts/check-embed.mjs can test it.

export type Run = { text: string; b?: true; i?: true; code?: true; href?: string };
export type Block =
  | { kind: 'p' | 'h2' | 'h3' | 'quote'; text: string; runs: Run[] }
  | { kind: 'li'; text: string; runs: Run[]; n?: number } // n: its number in an ordered list
  | { kind: 'img'; src: string; caption?: string }
  | { kind: 'pre'; text: string }
  | { kind: 'hr' };

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”',
  ldquo: '“', ndash: '–', mdash: '—', hellip: '…', middot: '·', copy: '©', reg: '®', trade: '™',
};
// Past U+10FFFF (&#x110000;) String.fromCodePoint throws, so the entity stays as written.
const char = (n: number, entity: string) => (n <= 0x10ffff ? String.fromCodePoint(n) : entity);

/** HTML entities to text; unfurl.ts uses it too. */
export const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (m, h) => char(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, n) => char(+n, m))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED[name.toLowerCase()] ?? m);

// shortcut: takes the first <article>…last </article> span, so related-post cards inside it leak in; score candidate blocks if that shows up.
const inside = (html: string, tag: string) => html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)</${tag}>`, 'i'))?.[1];

const attr = (attrs: string, name: string) =>
  attrs.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((v) => v != null);

/** An absolute http(s) address for a src or href, or undefined (data:, javascript:, mailto:, anchors). */
function absolute(raw: string | undefined, base?: string): string | undefined {
  const u = raw && decode(raw).trim();
  if (!u || u.startsWith('#')) return undefined;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('//')) return 'https:' + u;
  if (!base || /^[a-z][a-z0-9+.-]*:/i.test(u)) return undefined;
  const origin = base.match(/^https?:\/\/[^/?#]+/i)?.[0];
  if (!origin) return undefined;
  const joined = u.startsWith('/') ? origin + u : base.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + u;
  // Drop ./ and fold ../ in the path, as a browser does before it asks.
  let path = joined.slice(origin.length).replace(/\/(\.\/)+/g, '/');
  while (/\/[^/]+\/\.\.\//.test(path)) path = path.replace(/\/[^/]+\/\.\.\//, '/');
  return origin + path.replace(/^\/\.\.\//, '/');
}

function image(attrs: string, base?: string): string | undefined {
  // Lazy loaders keep the real address in data-src and a placeholder in src.
  const src = absolute(attr(attrs, 'data-src') ?? attr(attrs, 'src'), base);
  const tiny = [attr(attrs, 'width'), attr(attrs, 'height')].some((v) => v && +v > 0 && +v < 100); // icons, avatars, pixels
  // Bylines and author cards: the writer's face isn't part of the article.
  const face = /avatar|author|profile|gravatar|byline|headshot|logo|icon/i.test([attr(attrs, 'class'), attr(attrs, 'alt'), src].join(' '));
  return src && !tiny && !face ? src : undefined;
}

const plain = (html: string) => decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/** Inline HTML to styled runs: whitespace collapsed as a browser would, neighbours with the same style merged. */
export function runs(html: string, base?: string): Run[] {
  const out: Run[] = [];
  const on = { b: 0, i: 0, code: 0 };
  const links: (string | undefined)[] = [];
  const push = (text: string) => {
    const r: Run = { text };
    if (on.b) r.b = true;
    if (on.i) r.i = true;
    if (on.code) r.code = true;
    const href = links[links.length - 1];
    if (href) r.href = href;
    const last = out[out.length - 1];
    if (last && last.b === r.b && last.i === r.i && last.code === r.code && last.href === r.href) last.text += text;
    else out.push(r);
  };
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+)/gi)) {
    if (m[4] != null) { push(decode(m[4])); continue; }
    const tag = m[2].toLowerCase();
    const end = m[1] === '/';
    const key = tag === 'strong' || tag === 'b' ? 'b' : tag === 'em' || tag === 'i' ? 'i' : tag === 'code' ? 'code' : null;
    if (key) on[key] = Math.max(0, on[key] + (end ? -1 : 1));
    else if (tag === 'a') { if (end) links.pop(); else links.push(absolute(attr(m[3], 'href'), base)); }
    else if (tag === 'br') push(' ');
  }
  for (const r of out) r.text = r.text.replace(/\s+/g, ' ');
  for (let k = 1; k < out.length; k++) if (out[k - 1].text.endsWith(' ') && out[k].text.startsWith(' ')) out[k].text = out[k].text.slice(1);
  if (out.length) {
    out[0].text = out[0].text.trimStart();
    out[out.length - 1].text = out[out.length - 1].text.trimEnd();
  }
  return out.filter((r) => r.text);
}

const BLOCK = /<(p|h[1-4]|li|blockquote|pre|figure)\b([^>]*)>([\s\S]*?)<\/\1>|<img\b([^>]*)>|<hr\b[^>]*>/gi;

/** base: the page's address, for relative image and link addresses. */
export function readable(html: string, base?: string): Block[] {
  const scope = inside(html, 'article') ?? inside(html, 'main') ?? inside(html, 'body') ?? html;
  const clean = scope
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|nav|header|footer|aside|form|svg|iframe|button|template)\b[\s\S]*?<\/\1>/gi, ' ')
    // Number each ordered list's items; li carries its number as data-n.
    .replace(/<ol\b[^>]*>[\s\S]*?<\/ol>/gi, (ol) => { let n = 0; return ol.replace(/<li\b/gi, () => `<li data-n="${++n}"`); });
  const out: Block[] = [];
  const pic = (attrs: string, caption?: string) => {
    if (!out.some((b) => b.kind === 'p')) return; // before the first paragraph: the byline photo or the cover, shown already
    const src = image(attrs, base);
    if (src) out.push(caption ? { kind: 'img', src, caption } : { kind: 'img', src });
  };
  for (const [, tag, attrs, inner, imgAttrs] of clean.matchAll(BLOCK)) {
    if (imgAttrs != null) { pic(imgAttrs); continue; }
    if (!tag) { if (out.length && out[out.length - 1].kind !== 'hr') out.push({ kind: 'hr' }); continue; }
    const t = tag.toLowerCase();
    if (t === 'figure') {
      const img = inner.match(/<img\b([^>]*)>/i)?.[1];
      if (img) pic(img, plain(inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] ?? '') || undefined);
      continue;
    }
    if (t === 'pre') {
      const text = decode(inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/^\n+|\s+$/g, '');
      if (text) out.push({ kind: 'pre', text });
      continue;
    }
    const r = runs(inner, base);
    const text = r.map((x) => x.text).join('');
    if (text.length >= 2) {
      if (t === 'li') { const n = Number(attr(attrs, 'data-n')); out.push(n ? { kind: 'li', text, runs: r, n } : { kind: 'li', text, runs: r }); }
      else if (t === 'h1') { if (out.length) out.push({ kind: 'h2', text, runs: r }); } // a leading h1 repeats the title
      else out.push({ kind: t === 'blockquote' ? 'quote' : t === 'h4' ? 'h3' : (t as 'p' | 'h2' | 'h3'), text, runs: r });
    }
    if (t === 'p' || t === 'li') for (const [, a] of inner.matchAll(/<img\b([^>]*)>/gi)) pic(a); // an image set inside a paragraph
  }
  while (out[out.length - 1]?.kind === 'hr') out.pop();
  return out;
}

/** Below this the page was a shell (app-rendered, paywalled): offer "Open original" instead. */
export const enough = (blocks: Block[]) => blocks.reduce((n, b) => n + ('text' in b && b.kind !== 'pre' ? b.text.length : 0), 0) >= 500;
