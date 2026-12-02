// Search by meaning. In the background, each saved picture is described by a vision model (what it shows, and
// any words in it), and every save becomes a vector in Vectorize, one namespace per library. POST /v1/search
// embeds the query and returns the nearest saves. Saving never waits on any of this, and every step stays inside
// the Workers AI free allowance (10,000 Neurons a day): past the budget it stops until tomorrow, and clients
// fall back to word search.
import { type Env, type Item, type Me, bad, fail, json } from './index';
import { get } from './unfurl';

const VISION = '@cf/meta/llama-4-scout-17b-16e-instruct';
const EMBED = '@cf/baai/bge-small-en-v1.5'; // 384 dimensions, the stash-search index
// Neurons, rounded up from the model prices: a picture with a short answer, one embedding.
const COST = { vision: 40, embed: 1 };
const PER_DAY = 8_000; // all libraries together, under the 10,000 free
const PER_LIBRARY = 1_500; // about 35 pictures a day; the legacy library has only the total
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_TRIES = 3;
const PICTURE_TYPES = ['image', 'design', 'post'];
const DAY = 86_400_000;

export const aiOn = (env: Env) => !!env.AI && !!env.VECTORS && env.AI_OFF !== '1';

/** Spends n Neurons from today's budget, or says no. */
async function spend(env: Env, library: string, legacy: boolean, n: number): Promise<boolean> {
  const day = Math.floor(Date.now() / DAY);
  const used = await env.DB.prepare(
    'SELECT COALESCE(SUM(neurons), 0) AS total, COALESCE(SUM(CASE WHEN library = ?1 THEN neurons END), 0) AS mine FROM ai_usage WHERE day = ?2',
  ).bind(library, day).first<{ total: number; mine: number }>();
  if (used!.total + n > PER_DAY || (!legacy && used!.mine + n > PER_LIBRARY)) return false;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM ai_usage WHERE day < ?').bind(day - 7),
    env.DB.prepare('INSERT INTO ai_usage (library, day, neurons) VALUES (?, ?, ?) ON CONFLICT (library, day) DO UPDATE SET neurons = neurons + excluded.neurons')
      .bind(library, day, n),
  ]);
  return true;
}

/** Vector ids are global and at most 64 bytes, so they're a hash of library and item; the item id rides in metadata. */
async function vectorId(library: string, id: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${library}/${id}`));
  return [...new Uint8Array(d).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function embed(env: Env, text: string): Promise<number[]> {
  const r = (await env.AI!.run(EMBED, { text: [text.slice(0, 2000)] })) as { data: number[][] };
  return r.data[0];
}

/** The picture's bytes as a data URL: our own R2 copy, or the public URL it was saved from. */
async function picture(env: Env, library: string, legacy: boolean, media: string): Promise<string | null> {
  let bytes: ArrayBuffer;
  let type: string;
  const own = media.match(/^\/v1\/media\/([A-Za-z0-9_-]{1,64})$/)?.[1];
  if (own) {
    const obj = (await env.MEDIA.get(`${library}/${own}`)) ?? (legacy ? await env.MEDIA.get(own) : null);
    if (!obj || obj.size > MAX_IMAGE) { await obj?.body.cancel(); return null; }
    type = obj.httpMetadata?.contentType ?? '';
    bytes = await obj.arrayBuffer();
  } else if (/^https?:\/\//.test(media)) {
    const { res } = await get(env, media, 8000);
    type = res.headers.get('content-type')?.split(';')[0].trim() ?? '';
    if (!res.ok || Number(res.headers.get('content-length')) > MAX_IMAGE) { await res.body?.cancel(); return null; }
    bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_IMAGE) return null;
  } else return null;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(type)) return null;
  let bin = '';
  const u8 = new Uint8Array(bytes);
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

const PROMPT = `Describe this saved picture for search. Answer in exactly two lines:
SEEN: one plain sentence of at most 12 words saying what it shows (objects, colours, kind of screen or design)
TEXT: the main words written in it, joined by " · ", at most 20 words, or NONE`;

/** Exported for the tests. */
export function parseSeen(answer: string): { seen: string | null; text: string | null } {
  const line = (k: string) => answer.match(new RegExp(`^[\\s*]*${k}[*:\\s]+(.+)$`, 'mi'))?.[1].trim().replace(/^["']|["']$/g, '') ?? null;
  const seen = line('SEEN')?.slice(0, 200) ?? null;
  const text = line('TEXT');
  return { seen, text: text && !/^none\.?$/i.test(text) ? text.slice(0, 300) : null };
}

async function look(env: Env, dataUrl: string) {
  const r = (await env.AI!.run(VISION, {
    messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }],
    max_tokens: 120,
  } as never)) as { response?: unknown };
  return parseSeen(typeof r.response === 'string' ? r.response : JSON.stringify(r.response ?? ''));
}

type Note = { seen: string | null; seen_text: string | null; done: number; tries: number };

/** Brings one item's AI notes and vector up to date. Returns false when the budget ran out (stop for today). */
export async function processItem(env: Env, library: string, legacy: boolean, item: Item): Promise<boolean> {
  const note = await env.DB.prepare('SELECT seen, seen_text, done, tries FROM ai_notes WHERE library = ? AND id = ?')
    .bind(library, item.id).first<Note>();
  if (note && note.done >= item.updated) return true;
  const vid = await vectorId(library, item.id);
  const save = (n: Partial<Note>) =>
    env.DB.prepare(
      `INSERT INTO ai_notes (library, id, seen, seen_text, done, tries) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (library, id) DO UPDATE SET seen = ?3, seen_text = ?4, done = ?5, tries = ?6`,
    ).bind(library, item.id, n.seen ?? note?.seen ?? null, n.seen_text ?? note?.seen_text ?? null, n.done ?? note?.done ?? 0, n.tries ?? 0);

  if (item.deleted) {
    await env.VECTORS!.deleteByIds([vid]);
    await save({ done: item.updated }).run();
    return true;
  }
  try {
    let seen = note?.seen ?? null;
    let seenText = note?.seen_text ?? null;
    if (!seen && item.media && PICTURE_TYPES.includes(item.type)) {
      const url = await picture(env, library, legacy, item.media).catch(() => null);
      if (url) {
        if (!(await spend(env, library, legacy, COST.vision))) return false;
        ({ seen, text: seenText } = await look(env, url));
      }
    }
    const words = [item.title, seen, seenText, item.text?.slice(0, 1500), item.tags.join(' '), item.author, item.source, item.note]
      .filter(Boolean).join('\n');
    if (words) {
      if (!(await spend(env, library, legacy, COST.embed))) return false;
      const values = await embed(env, words);
      await env.VECTORS!.upsert([{ id: vid, values, namespace: library, metadata: { id: item.id } }]);
    }
    // Finished scanning, with or without a new description: the item takes the next seq, so every device's next
    // pull brings the notes and the "scanned" state (they ride on the pulled row, see scanState).
    await env.DB.batch([
      save({ seen, seen_text: seenText, done: item.updated, tries: 0 }),
      env.DB.prepare('UPDATE items SET seq = (SELECT COALESCE(MAX(seq), 0) + 1 FROM items) WHERE library = ? AND id = ?').bind(library, item.id),
    ]);
  } catch (e) {
    console.warn('ai: item failed', e instanceof Error ? e.message : 'error');
    await save({ tries: (note?.tries ?? 0) + 1 }).run();
  }
  return true;
}

const PER_PUSH = 5; // a free Worker gets 50 subrequests per request
const PER_RUN = 8;

/** After a push: the newest few items. The cron catches the rest. */
export async function aiSynced(env: Env, me: Me, rows: Item[]) {
  if (!aiOn(env)) return;
  for (const r of rows.filter((x) => x.status === 'ready' || x.deleted).slice(-PER_PUSH)) {
    if (!(await processItem(env, me.library, !!me.legacy, r))) return;
  }
}

/** The cron: items with no notes yet, or edited since, newest first, a few per run. */
export async function aiBackfill(env: Env) {
  if (!aiOn(env)) return;
  const { results } = await env.DB.prepare(
    `SELECT i.library, i.data, l.legacy FROM items i
       JOIN libraries l ON l.id = i.library
       LEFT JOIN ai_notes a ON a.library = i.library AND a.id = i.id
     WHERE json_extract(i.data, '$.status') = 'ready' AND (a.id IS NULL OR (a.done < i.updated AND a.tries < ${MAX_TRIES}))
     ORDER BY i.seq DESC LIMIT ${PER_RUN}`,
  ).all<{ library: string; data: string; legacy: number }>();
  for (const r of results) {
    if (!(await processItem(env, r.library, !!r.legacy, JSON.parse(r.data)))) return;
  }
}

/** POST /v1/search {q}: the library's saves nearest in meaning, best first. 503 ai_off means use word search. */
export async function search(req: Request, env: Env, me: Me) {
  let q: unknown;
  try { q = ((await req.json()) as { q?: unknown }).q; } catch { bad('Send JSON'); }
  if (typeof q !== 'string' || !q.trim() || q.length > 200) bad('q must be 1 to 200 characters');
  if (!aiOn(env) || !(await spend(env, me.library, !!me.legacy, COST.embed))) fail(503, 'ai_off', 'Search by meaning is resting; use word search');
  const values = await embed(env, (q as string).trim());
  const r = await env.VECTORS!.query(values, { topK: 20, namespace: me.library, returnMetadata: 'all' });
  return json({ results: r.matches.map((m) => ({ id: String(m.metadata?.id ?? ''), score: Math.round(m.score * 1000) / 1000 })).filter((m) => m.id) });
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
export type ScanState = 'done' | 'pending' | 'failed' | 'unsynced';

/** What a pulled item says about its scan: done at its current version, given up after MAX_TRIES, or still waiting.
 *  Null when scanning is off or there is nothing to scan (not ready, or in Trash). */
export function scanState(env: Env, item: Item, note: { done: number | null; tries: number | null } | null): ScanState | null {
  if (!aiOn(env) || item.status !== 'ready' || item.deleted) return null;
  if (note?.done != null && note.done >= item.updated) return 'done';
  return (note?.tries ?? 0) >= MAX_TRIES ? 'failed' : 'pending';
}

/** POST /v1/scan {ids, now?}: whether each save has been scanned (described and indexed at its current version).
 *  With now, scans them first, retrying ones that gave up. At most 5 ids, the same as one push. */
export async function scan(req: Request, env: Env, me: Me) {
  let b: { ids?: unknown; now?: unknown };
  try { b = (await req.json()) as typeof b; } catch { bad('Send JSON'); }
  const ids = b!.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > PER_PUSH || !ids.every((x) => typeof x === 'string' && ID.test(x))) bad(`ids must be 1 to ${PER_PUSH} item ids`);
  if (!aiOn(env)) fail(503, 'ai_off', 'Scanning is resting');
  let rested = false;
  const items: { id: string; state: ScanState; seen: string | null; seenText: string | null }[] = [];
  for (const id of ids as string[]) {
    const row = await env.DB.prepare('SELECT data FROM items WHERE library = ? AND id = ?').bind(me.library, id).first<{ data: string }>();
    if (!row) { items.push({ id, state: 'unsynced', seen: null, seenText: null }); continue; }
    const item = JSON.parse(row.data) as Item;
    if (b!.now === true && !rested && item.status === 'ready' && !item.deleted) {
      await env.DB.prepare('UPDATE ai_notes SET tries = 0 WHERE library = ? AND id = ?').bind(me.library, id).run();
      rested = !(await processItem(env, me.library, !!me.legacy, item));
    }
    const note = await env.DB.prepare('SELECT seen, seen_text, done, tries FROM ai_notes WHERE library = ? AND id = ?').bind(me.library, id).first<Note>();
    const done = !!note && note.done >= item.updated;
    // After a scan that ran and still isn't done, it failed (a rested budget is not a failure).
    const state: ScanState = done ? 'done' : (note && note.tries >= MAX_TRIES) || (b!.now === true && !rested) ? 'failed' : 'pending';
    items.push({ id, state, seen: note?.seen ?? null, seenText: note?.seen_text ?? null });
  }
  return json({ items, rested });
}
