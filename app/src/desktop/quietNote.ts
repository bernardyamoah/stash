// A board as Markdown for Quiet (pure, so scripts/check-quiet.mjs can test it). Text in a save comes from
// websites and other people, so all of it is escaped: written as Markdown, `![x](/a/file.png)` would copy
// that file from this Mac into the note.
export type Save = {
  url: string | null; title: string | null; text: string | null; author: string | null; handle: string | null; note: string | null; tags: string[];
  type: string;
  /** The type in words ("Image"), the last resort for a title. */
  label: string;
  source: string | null;
  /** The copied picture's temp path, from quiet_picture. */
  picture: string | null;
};

const lines = (s: string | null) => (s ?? '').split(/\r\n?|[\n\v\f\u2028\u2029]/).map((l) => l.replace(/[\0-\x08\x0e-\x1f\x7f]/g, ''));
const words = (s: string | null) => lines(s).map((l) => l.trim()).filter(Boolean);
const flat = (s: string | null) => words(s).join(' ').replace(/\s+/g, ' ');
const same = (a: string, b: string) => flat(a).toLowerCase() === flat(b).toLowerCase();
/** Every ASCII punctuation mark: more than Markdown needs, but nothing is left to form syntax with. */
const esc = (s: string) => s.replace(/[!-/:-@[-`{-~]/g, '\\$&');
const shorten = (s: string) => { const ch = [...s]; return ch.length > 80 ? `${ch.slice(0, 79).join('').trimEnd()}…` : s; };

function link(title: string, url: string | null) {
  let u: URL;
  try { u = new URL(url ?? ''); } catch { return esc(title); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return esc(title);
  const href = u.href.replace(/[\s()[\]<>\\]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
  return `[${esc(title)}](${href})`;
}

function fence(code: string) {
  const ticks = '`'.repeat(Math.max(2, ...(code.match(/`+/g) ?? []).map((r) => r.length)) + 1);
  return `${ticks}\n${code}\n${ticks}`;
}

function section(s: Save): string[] {
  const title = flat(s.title) || shorten(flat(words(s.text)[0] ?? '')) || flat(s.source) || s.label;
  const by = [...new Set([flat(s.author), flat(s.handle), flat(s.source)])].filter((p) => p && !same(p, title));
  const meta = [...by.map(esc), s.tags.map((t) => esc(`#${flat(t)}`)).join(' ')].filter(Boolean).join(' · ');
  const text = words(s.text);
  if (text.length && same(text[0], title)) text.shift(); // the heading says it already
  const body = !text.length ? ''
    : s.type === 'code' ? fence(lines(s.text).join('\n').replace(/^\n+|\s+$/g, ''))
    : s.type === 'quote' || s.type === 'post' ? text.map((l) => `> ${esc(l)}`).join('\n>\n')
    : text.map(esc).join('\n\n');
  const note = words(s.note).map(esc).join('\n\n');
  return [`## ${link(title, s.url)}`, s.picture ? `![](<${s.picture}>)` : '', meta, body, note && `**Note:** ${note}`];
}

export function quietNote(name: string, description: string | null, saves: Save[]): string {
  const about = description && !same(description, name) ? words(description).map(esc).join('\n\n') : '';
  return [about, ...saves.flatMap(section)].filter(Boolean).join('\n\n');
}
