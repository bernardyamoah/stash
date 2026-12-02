// Classification (brief A2). Jev (TypeSafe System One) when TYPESAFE_API_KEY is
// set, otherwise the phone's rules from classify.ts. Request shape from
// https://api.typesafe.ai/openapi.json (SystemOneRequest), checked 29 Nov 2026.
import { type ItemType, TAGS, classify, tagsFor } from './classify';
import type { Env, Item } from './index';

export type Classification = {
  engine: 'jev' | 'rules';
  confidence: number | null;
  /** The two most likely types when Jev isn't sure: the sheet asks between them (A01e). */
  ask: [ItemType, ItemType] | null;
  /** A board to suggest, only when Jev is confident. Never applied by the Worker. */
  board: { id: string; confidence: number } | null;
};

export type Verdict = { type: ItemType; tags: string[]; classification: Classification };

const TYPES: Record<ItemType, string> = {
  image: 'A picture, photo, illustration or shot of someone\'s visual work',
  video: 'A video or clip: TikTok, YouTube, Reels, Vimeo',
  audio: 'A song, podcast episode or other audio',
  article: 'An article, essay or blog post to read',
  link: 'Any other web page, tool or site',
  design: 'A screenshot of an app or website screen, from Mobbin and similar',
  post: 'A social media post: X, Threads, Bluesky',
  quote: 'A passage of text copied from somewhere',
  note: 'A note someone wrote for themselves',
  code: 'Source code or a terminal command',
  colour: 'A single colour value such as #ff6600 or rgb()',
};

const TAG_MIN = 0.7; // brief A2
const BOARD_MIN = 0.8; // "suggested only when the confidence is high"
// shortcut: one fixed cut-off for "not sure"; tune it once real saves show Jev's spread.
const ASK_BELOW = 0.6;

/** Rules for a fresh save: the same calls the phone makes in save.ts. */
export function rules(input: { url?: string | null; text?: string | null; ogType?: string; tagText: (string | null | undefined)[] }): Verdict {
  return {
    type: classify({ url: input.url, text: input.text, ogType: input.ogType }),
    tags: tagsFor(...input.tagText),
    classification: { engine: 'rules', confidence: null, ask: null, board: null },
  };
}

type Context = { vocab: string[]; boards: { id: string; name: string; description: string | null }[] };
const contexts = new Map<string, { at: number; value: Context }>();
const CONTEXT_TTL = 60_000;

/** A board was written: the next classification must see it. */
export const forgetContext = (library: string) => void contexts.delete(library);

/** The tag vocabulary (the seed list plus every tag already in the library) and the library's boards. Both are the
 *  same for every item in a push and the tag scan reads the whole library, so they are kept for a minute per
 *  library instead of being read again for each of the (up to 20) items classified after one push. */
async function context(env: Env, library: string): Promise<Context> {
  const hit = contexts.get(library);
  if (hit && Date.now() - hit.at < CONTEXT_TTL) return hit.value;
  const own = await env.DB.prepare(
    `SELECT DISTINCT t.value AS tag FROM items, json_each(items.data, '$.tags') t WHERE items.library = ? AND items.deleted IS NULL LIMIT 200`,
  ).bind(library).all<{ tag: string }>();
  const boards = (
    await env.DB.prepare('SELECT data FROM boards WHERE library = ? AND deleted IS NULL LIMIT 200').bind(library).all<{ data: string }>()
  ).results.map((r) => JSON.parse(r.data) as Context['boards'][number]);
  const value = { vocab: [...new Set([...Object.keys(TAGS), ...own.results.map((r) => r.tag)])].slice(0, 120), boards };
  if (contexts.size > 200) contexts.clear(); // a Worker isolate lives a while; this keeps the map from growing
  contexts.set(library, { at: Date.now(), value });
  return value;
}

/** Jev's answer, or null when there is no key or the call fails (the caller then keeps the rules). */
export async function jev(env: Env, item: Item, library: string): Promise<Verdict | null> {
  const key = env.TYPESAFE_API_KEY;
  if (!key) return null;

  const { vocab, boards } = await context(env, library);

  const questions: Record<string, unknown> = {
    type: { type: 'choice', instructions: 'What kind of thing was saved?', criteria: TYPES },
  };
  vocab.forEach((tag, i) => {
    questions[`tag${i}`] = { type: 'noul', instructions: `This is about ${tag.replace(/-/g, ' ')}.` };
  });
  if (boards.length) {
    const criteria: Record<string, string> = { none: 'None of these boards fits' };
    for (const b of boards) criteria[b.id] = b.description ? `${b.name}: ${b.description}` : b.name;
    questions.board = { type: 'choice', instructions: 'Which board does this belong on?', criteria };
  }

  const state = {
    url: item.url, title: item.title, text: item.text?.slice(0, 4000) ?? null,
    author: item.author, source: item.source, note: item.note,
  };

  let res: Response;
  try {
    res = await fetch('https://api.typesafe.ai/v1/systemone', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'jev-latest', state, questions }),
    });
  } catch (e) {
    console.warn('jev: request failed', e instanceof Error ? e.name : 'error');
    return null;
  }
  if (!res.ok) {
    console.warn('jev: HTTP', res.status); // status only: the body may echo the request
    return null;
  }

  type Choice = { choice?: string; confidence?: number; probabilities?: Record<string, number> };
  const { answers } = (await res.json().catch(() => ({}))) as { answers?: Record<string, Choice & { noul?: number }> };
  const t = answers?.type;
  if (!t?.choice || !(t.choice in TYPES)) return null;

  const confidence = typeof t.confidence === 'number' ? t.confidence : null;
  const ranked = Object.entries(t.probabilities ?? {}).filter(([k]) => k in TYPES).sort((a, b) => b[1] - a[1]);
  const runnerUp = ranked.find(([k]) => k !== t.choice)?.[0] as ItemType | undefined;
  const tags = vocab
    .map((tag, i) => ({ tag, p: answers?.[`tag${i}`]?.noul ?? 0 }))
    .filter((x) => x.p >= TAG_MIN)
    .sort((a, b) => b.p - a.p)
    .slice(0, 3) // the same cap as the rules
    .map((x) => x.tag);
  const b = answers?.board;
  const board = b?.choice && b.choice !== 'none' && (b.confidence ?? 0) >= BOARD_MIN && boards.some((x) => x.id === b.choice)
    ? { id: b.choice, confidence: b.confidence! }
    : null;

  return {
    type: t.choice as ItemType,
    tags,
    classification: {
      engine: 'jev',
      confidence,
      ask: confidence !== null && confidence < ASK_BELOW && runnerUp ? [t.choice as ItemType, runnerUp] : null,
      board,
    },
  };
}
