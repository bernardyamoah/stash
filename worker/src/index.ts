// Stash sync Worker: one library per person, no accounts (brief A1). A device key
// resolves to its library and every query is scoped to it. The contract is API.md;
// keep the two in step.
import { type ItemType, classify, cleanUrl, hostOf, tagsFor } from './classify';
import { type Classification, type Verdict, forgetContext, jev, rules } from './jev';
import { BlockedUrl, unfurl } from './unfurl';
import { sharedRoute } from './shared';
import { aiBackfill, aiSynced, scan, scanState, search } from './ai';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  TYPESAFE_API_KEY?: string;
  ALLOW_PRIVATE_FETCH?: string;
  ALLOWED_ORIGINS?: string;
  /** Workers AI and the stash-search index (src/ai.ts). AI_OFF=1 turns search by meaning off. */
  AI?: Ai;
  VECTORS?: VectorizeIndex;
  AI_OFF?: string;
}

/** The phone's Item (app/src/db.ts) plus updated. */
export type Item = {
  id: string; type: ItemType; status: 'processing' | 'ready' | 'failed';
  url: string | null; title: string | null; text: string | null; author: string | null; handle: string | null;
  source: string | null; media: string | null; file: string | null; duration: number | null;
  w: number | null; h: number | null; icon: string | null; thumb: string | null; readMin: number | null;
  tags: string[]; note: string | null; created: number; updated: number; deleted: number | null;
  /** The board Jev is sure this belongs on (at least 0.8). Only the Worker sets it; the device that pulls it first
   *  files the item there, unless its "File new saves into boards" switch is off, and offers Undo. */
  filedTo?: string | null;
  /** What the AI saw in the picture and the words it read there (src/ai.ts). Pull adds them; clients never send them. */
  seen?: string | null; seenText?: string | null;
};
type Board = { id: string; name: string; description: string | null; created: number; updated: number; deleted: number | null; cover: string | null; items: string[] };
/** The calling device and its library. legacy: the library from before libraries (bare R2 keys, no per-library caps). */
export type Me = { id: string; key_hash: string; last_seen: number; library: string; legacy: number };

const KINDS = ['phone', 'desktop', 'extension'];
const TYPES: ItemType[] = ['image', 'video', 'audio', 'article', 'link', 'design', 'post', 'quote', 'note', 'code', 'colour'];
const TEXT_TYPES: ItemType[] = ['quote', 'note', 'code', 'colour'];
export const PAGE = 500;
const CODE_TTL = 10 * 60_000;
const MAX_BAD_CLAIMS = 10; // per IP per hour
export const MAX_MEDIA = 100 * 1024 * 1024; // Cloudflare's own request limit on Free and Pro
const ID = /^[A-Za-z0-9_-]{1,64}$/;
// Limits that keep a free, open Worker's cost bounded. The legacy library skips the per-library ones.
const MAX_LIBRARIES_PER_IP = 3; // per day
const MAX_LIBRARIES_PER_DAY = 200; // all IPs together
const MAX_ROWS = { items: 10_000, boards: 1_000 }; // per library
const MAX_LIBRARY_MEDIA = 1024 ** 3; // 1 GB stored per library
const JEV_PER_LIBRARY = 100; // per UTC day; past it the rules classify
const JEV_PER_DAY = 2_000; // all libraries together
const DAY = 86_400_000;

// ── HTTP ─────────────────────────────────────────────────────────────────

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
export const fail = (status: number, code: string, message: string): never => { throw new HttpError(status, code, message); };
export const bad = (message: string): never => fail(400, 'bad_request', message);
export const json = (body: unknown, status = 200) => Response.json(body, { status });

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const extra = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowed = !!origin && (
    /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ||
    // tauri://localhost on macOS; Tauri 2 on Windows serves from http(s)://tauri.localhost
    /^(tauri:\/\/localhost|https?:\/\/tauri\.localhost)$/.test(origin) ||
    /^http:\/\/localhost(:\d{1,5})?$/.test(origin) ||
    extra.includes(origin)
  );
  return allowed
    ? {
      'Access-Control-Allow-Origin': origin!,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    }
    : { Vary: 'Origin' };
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const cors = corsHeaders(request.headers.get('origin'), env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res: Response;
    try {
      res = await route(request, env, ctx);
    } catch (e) {
      if (e instanceof HttpError) res = json({ error: e.code, message: e.message }, e.status);
      else {
        console.error('unhandled', e instanceof Error ? e.message : String(e));
        res = json({ error: 'internal', message: 'Something went wrong' }, 500);
      }
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
  // Every 10 minutes: describe and index the saves the pushes didn't get to (src/ai.ts).
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(aiBackfill(env));
  },
};

async function route(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  // Deployed under /api on the site's hostname; local dev serves /v1 at the root.
  const path = url.pathname.replace(/^\/api(?=\/)/, '').replace(/\/+$/, '');
  const m = req.method;
  if (m === 'POST' && path === '/v1/library') return createLibrary(req, env);
  if (m === 'POST' && path === '/v1/pair/claim') return claim(req, env);
  // Shared boards answer to member keys and invite codes as well as device keys (shared.ts).
  if (path.startsWith('/v1/shared') || path === '/v1/people' || path.startsWith('/v1/invites')) {
    const res = await sharedRoute(req, env, path, url);
    if (res) return res;
  }
  if (!path.startsWith('/v1/')) fail(404, 'not_found', 'No such route');

  const me = await authenticate(req, env);
  const param = (re: RegExp) => path.match(re)?.[1];
  let id: string | undefined;

  if (m === 'POST' && path === '/v1/pair') return pair(env, me);
  if (path === '/v1/recovery') {
    if (m === 'GET') return recoveryMade(env, me);
    if (m === 'POST') return newRecovery(env, me);
  }
  if (m === 'GET' && path === '/v1/devices') return devices(env, me);
  if (m === 'PATCH' && path === '/v1/devices/me') return rename(req, env, me);
  if (m === 'DELETE' && (id = param(/^\/v1\/devices\/([^/]+)$/))) return forget(env, me, id);
  if (path === '/v1/items' || path === '/v1/boards') {
    const table = path === '/v1/items' ? 'items' : 'boards';
    if (m === 'GET') return pull(env, me, table, url.searchParams.get('since'));
    if (m === 'POST') return push(req, env, me, table, ctx);
  }
  if (m === 'POST' && (id = param(/^\/v1\/items\/([^/]+)\/classify$/))) return reclassify(env, me, id);
  if ((id = param(/^\/v1\/media\/([^/]+)$/))) {
    if (m === 'PUT') return putMedia(req, env, me, id);
    if (m === 'GET') return getMedia(env, me, id);
  }
  if (m === 'POST' && path === '/v1/save') return save(req, env, me);
  if (m === 'POST' && path === '/v1/unfurl') return unfurlRoute(req, env);
  if (m === 'POST' && path === '/v1/search') return search(req, env, me);
  if (m === 'POST' && path === '/v1/scan') return scan(req, env, me);
  return fail(404, 'not_found', 'No such route');
}

// ── Validation ───────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export async function body(req: Request): Promise<Obj> {
  if (Number(req.headers.get('content-length') ?? 0) > 5_000_000) fail(413, 'too_large', 'Send at most 5 MB of JSON');
  const v = await req.json().catch(() => null);
  return isObj(v) ? v : bad('Send a JSON object');
}

export function str(v: unknown, name: string, max: number): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || v.length > max) bad(`${name} must be a string of at most ${max} characters`);
  return v as string;
}
export function need<T>(v: T | null, name: string): T {
  if (v === null || v === '') bad(`${name} is required`);
  return v as T;
}
export function int(v: unknown, name: string): number | null {
  if (v === undefined || v === null) return null;
  if (!Number.isSafeInteger(v) || (v as number) < 0) bad(`${name} must be a whole number of 0 or more`);
  return v as number;
}
export function time(v: unknown, name: string): number {
  const t = need(int(v, name), name);
  // A device clock far ahead would win last-write-wins forever.
  if (t > Date.now() + 86_400_000) bad(`${name} is more than a day in the future`);
  return t;
}
function web(v: unknown, name: string): string | null {
  const s = str(v, name, 2048);
  if (s === null) return null;
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return s;
  } catch {}
  return bad(`${name} must be an http or https URL`);
}
function oneOf<T extends string>(v: unknown, list: readonly T[], name: string): T {
  if (!list.includes(v as T)) bad(`${name} must be one of ${list.join(', ')}`);
  return v as T;
}
export function id(v: unknown, name: string): string {
  if (typeof v !== 'string' || !ID.test(v)) bad(`${name} must be 1-64 letters, digits, - or _`);
  return v as string;
}
// media and file: an uploaded /v1/media/<id> path or an external URL, never file://
function mediaRef(v: unknown, name: string): string | null {
  if (typeof v === 'string' && v.startsWith('/v1/media/')) {
    id(v.slice('/v1/media/'.length), name);
    return v;
  }
  return web(v, name);
}
function strings(v: unknown, name: string, maxCount: number, check: (s: unknown, n: string) => string): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > maxCount) bad(`${name} must be an array of at most ${maxCount}`);
  return [...new Set((v as unknown[]).map((s, i) => check(s, `${name}[${i}]`)))];
}
const tag = (s: unknown, n: string) => need(str(s, n, 50), n).trim().toLowerCase();

export function cleanItem(x: unknown, at: string): Item {
  if (!isObj(x)) bad(`${at} must be an object`);
  const o = x as Obj;
  return {
    id: id(o.id, `${at}.id`),
    type: oneOf(o.type, TYPES, `${at}.type`),
    status: oneOf(o.status, ['processing', 'ready', 'failed'] as const, `${at}.status`),
    url: web(o.url, `${at}.url`),
    title: str(o.title, `${at}.title`, 1000),
    text: str(o.text, `${at}.text`, 20_000),
    author: str(o.author, `${at}.author`, 200),
    handle: str(o.handle, `${at}.handle`, 200),
    source: str(o.source, `${at}.source`, 200),
    media: mediaRef(o.media, `${at}.media`),
    file: mediaRef(o.file, `${at}.file`),
    duration: int(o.duration, `${at}.duration`),
    w: int(o.w, `${at}.w`),
    h: int(o.h, `${at}.h`),
    icon: web(o.icon, `${at}.icon`),
    thumb: str(o.thumb, `${at}.thumb`, 100), // ThumbHash, base64 (about 30 characters)
    readMin: int(o.readMin, `${at}.readMin`),
    tags: strings(o.tags, `${at}.tags`, 30, tag),
    note: str(o.note, `${at}.note`, 10_000),
    created: time(o.created, `${at}.created`),
    updated: time(o.updated, `${at}.updated`),
    deleted: o.deleted == null ? null : time(o.deleted, `${at}.deleted`),
  };
}

function cleanBoard(x: unknown, at: string): Board {
  if (!isObj(x)) bad(`${at} must be an object`);
  const o = x as Obj;
  return {
    id: id(o.id, `${at}.id`),
    name: need(str(o.name, `${at}.name`, 100), `${at}.name`),
    description: str(o.description, `${at}.description`, 1000),
    created: time(o.created, `${at}.created`),
    updated: time(o.updated, `${at}.updated`),
    deleted: o.deleted == null ? null : time(o.deleted, `${at}.deleted`),
    cover: o.cover == null ? null : id(o.cover, `${at}.cover`),
    items: strings(o.items, `${at}.items`, 10_000, id),
  };
}

// ── Keys and devices ─────────────────────────────────────────────────────

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function authenticate(req: Request, env: Env): Promise<Me> {
  const key = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!key) return fail(401, 'unauthorized', 'Send Authorization: Bearer <deviceKey>');
  const hash = await sha256(key);
  const dev = await env.DB.prepare(
    `SELECT d.id, d.key_hash, d.last_seen, d.library, l.legacy FROM devices d JOIN libraries l ON l.id = d.library WHERE d.key_hash = ?`,
  ).bind(hash).first<Me>();
  // The lookup is by hash; the compare is constant-time anyway, so nothing depends on how much matched.
  if (!dev || !crypto.subtle.timingSafeEqual(enc.encode(dev.key_hash), enc.encode(hash))) {
    return fail(401, 'unauthorized', 'Unknown or revoked device key');
  }
  const now = Date.now();
  if (now - dev.last_seen > 60_000) await env.DB.prepare('UPDATE devices SET last_seen = ? WHERE id = ?').bind(now, dev.id).run();
  return dev;
}

async function newDevice(b: Obj) {
  const name = need(str(b.deviceName, 'deviceName', 60)?.trim() ?? null, 'deviceName');
  const kind = oneOf(b.kind, KINDS, 'kind');
  const deviceKey = base64url(crypto.getRandomValues(new Uint8Array(32)));
  return { deviceId: crypto.randomUUID(), deviceKey, name, kind, keyHash: await sha256(deviceKey) };
}

const insertDevice = (env: Env, d: Awaited<ReturnType<typeof newDevice>>, library: string, now: number) =>
  env.DB.prepare('INSERT INTO devices (id, name, kind, key_hash, created, last_seen, library) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6)')
    .bind(d.deviceId, d.name, d.kind, d.keyHash, now, library);

/** Always a new library with this device as its first; other devices join it by pairing code or recovery code. */
async function createLibrary(req: Request, env: Env) {
  const d = await newDevice(await body(req));
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  const now = Date.now();
  const made = await env.DB.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(ip = ?), 0) AS mine FROM library_creations WHERE at > ?')
    .bind(ip, now - DAY).first<{ total: number; mine: number }>();
  if ((made?.mine ?? 0) >= MAX_LIBRARIES_PER_IP) fail(429, 'too_many_libraries', 'Enough new libraries from this network today. Try again tomorrow, or pair with a device that has one.');
  if ((made?.total ?? 0) >= MAX_LIBRARIES_PER_DAY) fail(429, 'too_many_libraries', 'Stash is not making new libraries right now. Try again tomorrow.');
  const library = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const recovery = recoveryCode();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM library_creations WHERE at < ?').bind(now - DAY),
    env.DB.prepare('INSERT INTO library_creations (ip, at) VALUES (?, ?)').bind(ip, now),
    env.DB.prepare('INSERT INTO libraries (id, created, recovery_hash, recovery_made) VALUES (?, ?, ?, ?)').bind(library, now, await sha256(recovery), now),
    insertDevice(env, d, library, now),
  ]);
  return json({ deviceKey: d.deviceKey, deviceId: d.deviceId, recoveryCode: grouped(recovery) }, 201);
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const crockford = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => CROCKFORD[b & 31]).join('');
const grouped = (code: string) => code.match(/.{4}/g)!.join('-');
/** 16 characters (80 bits): a pairing code's alphabet, twice the length, and it doesn't expire. */
const recoveryCode = () => crockford(16);

async function recoveryMade(env: Env, me: Me) {
  const row = await env.DB.prepare('SELECT recovery_made AS made FROM libraries WHERE id = ?').bind(me.library).first<{ made: number | null }>();
  return json({ made: row?.made ?? null });
}

/** Replaces the recovery code; the old one stops working. Shown once, like the first. */
async function newRecovery(env: Env, me: Me) {
  const code = recoveryCode();
  const made = Date.now();
  await env.DB.prepare('UPDATE libraries SET recovery_hash = ?, recovery_made = ? WHERE id = ?').bind(await sha256(code), made, me.library).run();
  return json({ code: grouped(code), made });
}

async function pair(env: Env, me: Me) {
  const code = crockford(8);
  const now = Date.now();
  const expiresAt = now + CODE_TTL;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pair_codes WHERE expires < ?').bind(now - 86_400_000),
    env.DB.prepare('INSERT INTO pair_codes (code_hash, created_by, expires) VALUES (?, ?, ?)').bind(await sha256(code), me.id, expiresAt),
  ]);
  return json({ code: `${code.slice(0, 4)}-${code.slice(4)}`, expiresAt });
}

async function claim(req: Request, env: Env) {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM claim_failures WHERE ip = ? AND at > ?').bind(ip, now - 3_600_000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_BAD_CLAIMS) fail(429, 'too_many_attempts', 'Too many wrong codes. Try again in an hour.');

  const b = await body(req);
  const d = await newDevice(b);
  const strike = () => env.DB.batch([
    env.DB.prepare('DELETE FROM claim_failures WHERE at < ?').bind(now - 3_600_000),
    env.DB.prepare('INSERT INTO claim_failures (ip, at) VALUES (?, ?)').bind(ip, now),
  ]);
  // Crockford decoding: case-insensitive, dashes optional, O reads as 0 and I/L as 1.
  const code = String(b.code ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]{8}([0-9A-HJKMNP-TV-Z]{8})?$/.test(code)) {
    await strike();
    bad('code must be 8 characters, like ABCD-EFGH, or a 16-character recovery code');
  }
  const hash = await sha256(code);
  if (code.length === 16) {
    const lib = await env.DB.prepare('SELECT id FROM libraries WHERE recovery_hash = ?').bind(hash).first<{ id: string }>();
    if (!lib) {
      await strike();
      fail(404, 'bad_code', 'No such recovery code. Check it and try again.');
    }
    await insertDevice(env, d, lib!.id, now).run();
    return json({ deviceKey: d.deviceKey, deviceId: d.deviceId });
  }
  // The new device joins the library of the device that made the code.
  const won = await env.DB.prepare(
    `UPDATE pair_codes SET used = ?1 WHERE code_hash = ?2 AND used IS NULL AND expires > ?1
     RETURNING (SELECT library FROM devices WHERE devices.id = pair_codes.created_by) AS library`,
  ).bind(now, hash).first<{ library: string | null }>();
  if (!won?.library) {
    await strike();
    const known = await env.DB.prepare('SELECT 1 FROM pair_codes WHERE code_hash = ?').bind(hash).first();
    if (known) fail(410, 'code_expired', 'That code has expired or was already used. Make a new one.');
    fail(404, 'bad_code', 'No such code. Check it and try again.');
  }
  await insertDevice(env, d, won!.library!, now).run();
  return json({ deviceKey: d.deviceKey, deviceId: d.deviceId });
}

async function devices(env: Env, me: Me) {
  const { results } = await env.DB.prepare('SELECT id, name, kind, created, last_seen AS lastSeen FROM devices WHERE library = ? ORDER BY created')
    .bind(me.library).all<{ id: string; name: string; kind: string; created: number; lastSeen: number }>();
  return json({ devices: results.map((d) => ({ ...d, current: d.id === me.id })) });
}

/** Renames the calling device; the others see the new name on their next device list. */
async function rename(req: Request, env: Env, me: Me) {
  const name = need(str((await body(req)).name, 'name', 60)?.trim() ?? null, 'name');
  await env.DB.prepare('UPDATE devices SET name = ? WHERE id = ?').bind(name, me.id).run();
  return json({ name });
}

/** Forgets a device in the caller's library; any other id is 404. */
async function forget(env: Env, me: Me, deviceId: string) {
  // Never the last device: with no device left, nobody could pair again.
  const [gone] = await env.DB.batch([
    env.DB.prepare('DELETE FROM devices WHERE id = ?1 AND library = ?2 AND (SELECT COUNT(*) FROM devices WHERE library = ?2) > 1').bind(deviceId, me.library),
    env.DB.prepare('DELETE FROM pair_codes WHERE created_by = ? AND NOT EXISTS (SELECT 1 FROM devices WHERE id = ?)').bind(deviceId, deviceId),
  ]);
  if (!gone.meta.changes) {
    const exists = await env.DB.prepare('SELECT 1 FROM devices WHERE id = ? AND library = ?').bind(deviceId, me.library).first();
    if (exists) fail(409, 'last_device', 'This is the only device in the library. Pair another one first.');
    fail(404, 'not_found', 'No such device');
  }
  return new Response(null, { status: 204 });
}

// ── Items and boards ─────────────────────────────────────────────────────

type Table = 'items' | 'boards';

/** Last write wins on updated; a write that wins takes the next seq, which is what the cursor follows. */
// seq is one counter across libraries; a library's cursor only ever reads its own rows.
const upsertStmt = (env: Env, library: string, table: Table, row: Item | Board) =>
  env.DB.prepare(
    `INSERT INTO ${table} (library, id, seq, data) VALUES (?1, ?2, (SELECT COALESCE(MAX(seq), 0) + 1 FROM ${table}), ?3)
     ON CONFLICT (library, id) DO UPDATE SET seq = excluded.seq, data = excluded.data
     WHERE json_extract(excluded.data, '$.updated') > ${table}.updated`,
  ).bind(library, row.id, JSON.stringify(row));

async function writeRows(env: Env, library: string, table: Table, rows: (Item | Board)[]): Promise<string> {
  const head = env.DB.prepare(`SELECT COALESCE(MAX(seq), 0) AS head FROM ${table} WHERE library = ?`).bind(library);
  const results = await env.DB.batch([...rows.map((r) => upsertStmt(env, library, table, r)), head]);
  if (table === 'boards') forgetContext(library); // Jev's board list is kept for a minute (jev.ts)
  return String((results.at(-1)!.results[0] as { head: number }).head);
}

/** Refuses a write that would add rows past the library's cap. Edits and deletes of rows it has always go through. */
async function room(env: Env, me: Me, table: Table, rows: (Item | Board)[]) {
  if (me.legacy || !rows.length) return;
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM ${table} WHERE library = ?1) AS n,
            (SELECT COUNT(*) FROM ${table} WHERE library = ?1 AND id IN (SELECT value FROM json_each(?2))) AS known`,
  ).bind(me.library, JSON.stringify(rows.map((x) => x.id))).first<{ n: number; known: number }>();
  if (r!.n + rows.length - r!.known > MAX_ROWS[table]) {
    fail(413, 'library_full', `A library holds at most ${MAX_ROWS[table].toLocaleString('en')} ${table}. Delete some to add more.`);
  }
}

async function pull(env: Env, me: Me, table: Table, since: string | null) {
  if (since !== null && !/^\d{1,15}$/.test(since)) bad('since must be a cursor from an earlier response');
  const after = Number(since ?? 0);
  // Items carry the AI's notes (ai_notes), kept apart so a client's push can't erase them.
  const sql = table === 'items'
    ? `SELECT t.seq, t.data, a.seen, a.seen_text, a.done, a.tries, c.id AS cid FROM items t
       LEFT JOIN ai_notes a ON a.library = t.library AND a.id = t.id
       LEFT JOIN classified c ON c.library = t.library AND c.id = t.id
       WHERE t.library = ? AND t.seq > ? ORDER BY t.seq LIMIT ${PAGE}`
    : `SELECT seq, data FROM boards WHERE library = ? AND seq > ? ORDER BY seq LIMIT ${PAGE}`;
  const { results } = await env.DB.prepare(sql).bind(me.library, after).all<{ seq: number; data: string; seen?: string | null; seen_text?: string | null; done?: number | null; tries?: number | null; cid?: string | null }>();
  const rows = results.map((r) => {
    const row = JSON.parse(r.data);
    if (r.seen || r.seen_text) Object.assign(row, { seen: r.seen ?? null, seenText: r.seen_text ?? null });
    if (table === 'items') {
      // Where each save is in being scanned and sorted, so a device can show it happening. Not stored on the item.
      const sc = scanState(env, row, { done: r.done ?? null, tries: r.tries ?? null });
      if (sc) row.scan = sc;
      if (env.TYPESAFE_API_KEY) row.sorted = wantsJev(row) && !r.cid ? 0 : 1;
    }
    return row;
  });
  return json({ [table]: rows, cursor: String(results.at(-1)?.seq ?? after) });
}

async function push(req: Request, env: Env, me: Me, table: Table, ctx?: ExecutionContext) {
  const list = (await body(req))[table];
  if (!Array.isArray(list) || list.length > PAGE) bad(`${table} must be an array of at most ${PAGE}`);
  const rows = (list as unknown[]).map((x, i) => (table === 'items' ? cleanItem : cleanBoard)(x, `${table}[${i}]`));
  await room(env, me, table, rows);
  const cursor = await writeRows(env, me.library, table, rows);
  if (table === 'items') {
    const work = Promise.all([env.TYPESAFE_API_KEY ? classifySynced(env, me, rows as Item[]) : null, aiSynced(env, me, rows as Item[]).catch((e) => console.warn("ai: push failed", e instanceof Error ? e.message : "error"))]);
    if (ctx) ctx.waitUntil(work);
    else await work; // no execution context (the tests): run it before answering
  }
  return json({ cursor });
}

const SYNC_RECENT = 24 * 3600_000;
const SYNC_MAX = 20;

/** App saves reach the Worker by sync, not /v1/save, so Jev classifies each new one here: the first push
 *  that has it ready, once (the `classified` table), and the result syncs back to every device. Items older
 *  than a day (a first sync of a whole library) are left alone, and a push asks Jev about 20 at most. */
/** Saves Jev looks at after a sync: ready, not a note, with something to read, and not older than a day. */
const wantsJev = (r: Item) => !r.deleted && r.status === 'ready' && r.type !== 'note' && !!(r.url || r.text) && r.created > Date.now() - SYNC_RECENT;

async function classifySynced(env: Env, me: Me, rows: Item[]) {
  const fresh = rows.filter(wantsJev).slice(0, SYNC_MAX);
  for (const r of fresh) {
    const claim = await env.DB.prepare('INSERT OR IGNORE INTO classified (library, id, at) VALUES (?, ?, ?)').bind(me.library, r.id, Date.now()).run();
    if (!claim.meta.changes) continue;
    try {
      await classifyItem(env, me, r.id);
    } catch (e) {
      console.warn('jev: sync classify failed', e instanceof Error ? e.name : 'error');
    } finally {
      // Sorted either way: the item takes the next seq so devices pull the new state (and any new type and tags).
      await env.DB.prepare('UPDATE items SET seq = (SELECT COALESCE(MAX(seq), 0) + 1 FROM items) WHERE library = ? AND id = ?').bind(me.library, r.id).run();
    }
  }
}

// ── Media ────────────────────────────────────────────────────────────────

// Each library's files live under its own R2 prefix; the path clients see stays /v1/media/<id>.
const mediaKey = (me: Me, mediaId: string) => `${me.library}/${mediaId}`;

async function putMedia(req: Request, env: Env, me: Me, mediaId: string) {
  id(mediaId, 'media id');
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
  // Pictures, video and audio only: nothing a browser would run if it opened the link.
  if (!/^(image|video|audio)\/[a-z0-9.+-]+$/.test(type) || type === 'image/svg+xml') bad('Content-Type must be an image, video or audio type (not SVG)');
  const length = Number(req.headers.get('content-length'));
  if (length > MAX_MEDIA) fail(413, 'too_large', 'Files can be at most 100 MB');
  if (!req.body) bad('Send the file as the request body');
  const key = mediaKey(me, mediaId);
  const old = await env.MEDIA.head(key);
  if (!me.legacy) {
    const lib = await env.DB.prepare('SELECT media_bytes AS used FROM libraries WHERE id = ?').bind(me.library).first<{ used: number }>();
    if ((lib?.used ?? 0) - (old?.size ?? 0) + (length || 0) > MAX_LIBRARY_MEDIA) {
      fail(413, 'media_full', 'This library has reached its 1 GB of pictures, video and audio.');
    }
  }
  let obj: R2Object;
  try {
    obj = await env.MEDIA.put(key, req.body, { httpMetadata: { contentType: type } });
  } catch (e) {
    // R2 needs the length up front; a chunked upload without Content-Length lands here.
    if (!req.headers.has('content-length')) bad('Send Content-Length with the file');
    throw e;
  }
  await env.DB.prepare('UPDATE libraries SET media_bytes = MAX(0, media_bytes + ?) WHERE id = ?').bind(obj.size - (old?.size ?? 0), me.library).run();
  return json({ path: `/v1/media/${mediaId}` });
}

async function getMedia(env: Env, me: Me, mediaId: string) {
  id(mediaId, 'media id');
  // The legacy library's files were stored at bare keys, before libraries had prefixes.
  const obj = (await env.MEDIA.get(mediaKey(me, mediaId))) ?? (me.legacy ? await env.MEDIA.get(mediaId) : null);
  if (!obj) return fail(404, 'not_found', 'No such file');
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      ETag: obj.httpEtag,
    },
  });
}

// ── Saving, unfurling, classifying ───────────────────────────────────────

function newId() {
  const rand = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => (b % 36).toString(36)).join('');
  return Date.now().toString(36) + rand; // the phone's id format (db.ts newId)
}

function base(partial: Partial<Item>): Item {
  const now = Date.now();
  return {
    id: newId(), type: 'link', status: 'ready', url: null, title: null, text: null, author: null,
    handle: null, source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null,
    readMin: null, tags: [], note: null, created: now, updated: now, deleted: null, ...partial,
  };
}

/**
 * Jev when it's configured and answers, else the rules. Jev may only move an item
 * within its family (text stays text, web stays web), and never retypes a note or
 * a shared file, which it has nothing to judge by.
 */
async function decide(env: Env, me: Me, item: Item, fallback: Verdict, fixed = item.type === 'note' || (!item.url && !item.text)): Promise<Verdict> {
  const v = (await jevAllowed(env, me)) ? await jev(env, item, me.library) : null;
  if (!v) return fallback;
  const text = TEXT_TYPES.includes(item.type);
  const fits = (t: ItemType) => TEXT_TYPES.includes(t) === text;
  const type = !fixed && fits(v.type) ? v.type : item.type;
  const ask = type === v.type && v.classification.ask?.every(fits) ? v.classification.ask : null;
  return { type, tags: v.tags, classification: { ...v.classification, ask } };
}

/** Counts one Jev call against today's caps, or says no (the rules classify instead). Nothing counts without a key. */
async function jevAllowed(env: Env, me: Me): Promise<boolean> {
  if (!env.TYPESAFE_API_KEY) return false;
  const day = Math.floor(Date.now() / DAY);
  const used = await env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS total, COALESCE(SUM(CASE WHEN library = ?1 THEN n END), 0) AS mine FROM jev_usage WHERE day = ?2')
    .bind(me.library, day).first<{ total: number; mine: number }>();
  if (used!.total >= JEV_PER_DAY || (!me.legacy && used!.mine >= JEV_PER_LIBRARY)) return false;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM jev_usage WHERE day < ?').bind(day - 7),
    env.DB.prepare('INSERT INTO jev_usage (library, day, n) VALUES (?, ?, 1) ON CONFLICT (library, day) DO UPDATE SET n = n + 1').bind(me.library, day),
  ]);
  return true;
}

const findSaved = (env: Env, me: Me, url: string) =>
  env.DB.prepare(
    `SELECT data FROM items WHERE library = ? AND url = ? AND deleted IS NULL AND type NOT IN ('quote', 'note', 'code', 'colour') LIMIT 1`,
  ).bind(me.library, url).first<{ data: string }>();

async function save(req: Request, env: Env, me: Me) {
  const b = await body(req);
  const url = web(b.url, 'url');
  const imageUrl = web(b.imageUrl, 'imageUrl');
  const pageUrl = web(b.pageUrl, 'pageUrl');
  const text = str(b.text, 'text', 20_000)?.trim() || null;
  const title = str(b.title, 'title', 1000)?.trim() || null;
  const source = str(b.source, 'source', 100)?.trim() || null;

  let item: Item;
  let fallback: Verdict;
  let fixed: boolean | undefined;
  if (imageUrl || url) {
    const clean = cleanUrl((imageUrl ?? url)!);
    const dup = await findSaved(env, me, clean);
    if (dup) return json({ status: 'duplicate', item: JSON.parse(dup.data) });
    if (imageUrl) {
      // shortcut: keeps the remote image URL; signed CDN links can expire. Clients that
      // have the bytes should PUT /v1/media first and push the item themselves.
      item = base({ type: 'image', url: clean, media: imageUrl, title, source: hostOf(pageUrl ?? imageUrl) });
      fallback = { ...rules({ url: clean, tagText: [title, pageUrl] }), type: 'image' };
      fixed = true; // "Save image" says what it is
    } else {
      item = base({ type: classify({ url: clean }), url: clean, title, source: hostOf(clean) });
      let ogType: string | undefined;
      try {
        const u = await unfurl(env, clean);
        ogType = u.ogType;
        Object.assign(item, {
          title: u.title ?? title, text: u.text ?? null, author: u.author ?? null, handle: u.handle ?? null,
          media: u.image ?? null, w: u.w ?? null, h: u.h ?? null, icon: u.icon ?? null, readMin: u.readMin ?? null,
          file: u.video ?? null, duration: u.duration ?? null,
        });
      } catch {
        item.status = 'failed'; // the phone shows Retry and can fetch it itself (A01d)
      }
      fallback = rules({ url: clean, ogType, tagText: [item.title, item.text, clean] });
      // brief A2: an X post is a Post, or a Video when it's a clip.
      if (item.file) {
        fallback.type = 'video';
        fixed = true;
      }
    }
  } else if (text) {
    // A selection keeps its page (brief, extension right-click).
    const page = pageUrl ? cleanUrl(pageUrl) : null;
    item = base({ type: classify({ text }), text, url: page, title, source: page ? hostOf(page) : source });
    fallback = rules({ text, tagText: [text, title] });
  } else {
    return bad('Send url, text or imageUrl');
  }

  await room(env, me, 'items', [item]);
  item.type = fallback.type;
  const v = await decide(env, me, item, fallback, fixed);
  Object.assign(item, { type: v.type, tags: v.tags, filedTo: v.classification.board?.id ?? null });
  await writeRows(env, me.library, 'items', [item]);
  return json({ status: 'saved', item, classification: v.classification });
}

async function unfurlRoute(req: Request, env: Env) {
  const url = need(web((await body(req)).url, 'url'), 'url');
  try {
    return json(await unfurl(env, cleanUrl(url)));
  } catch (e) {
    if (e instanceof BlockedUrl) fail(400, 'blocked_url', `Can't fetch that address: ${e.message}`);
    return fail(502, 'unfurl_failed', "Couldn't read that page");
  }
}

async function reclassify(env: Env, me: Me, itemId: string) {
  const done = await classifyItem(env, me, id(itemId, 'id'), true);
  if (!done) return fail(404, 'not_found', 'No such item');
  return json(done);
}

const onBoard = async (env: Env, me: Me, boardId: string, itemId: string) => {
  const row = await env.DB.prepare('SELECT data FROM boards WHERE library = ? AND id = ?').bind(me.library, boardId).first<{ data: string }>();
  return !!row && (JSON.parse(row.data) as Board).items.includes(itemId);
};

/** Classifies a stored item again and writes it back: always when asked for (`always`), else only when its type or
 *  tags change, so a sync doesn't send unchanged items back round. Null when it's gone. */
async function classifyItem(env: Env, me: Me, itemId: string, always = false): Promise<{ item: Item; classification: Classification } | null> {
  const row = await env.DB.prepare('SELECT data FROM items WHERE library = ? AND id = ?').bind(me.library, itemId).first<{ data: string }>();
  if (!row) return null;
  const item = JSON.parse(row.data) as Item;
  // Without Jev the rules can't do better than at save time (they no longer have the
  // page's og:type or the file's MIME type), so the type stays and the rule tags are re-added.
  const keep: Classification = { engine: 'rules', confidence: null, ask: null, board: null };
  const v = await decide(env, me, item, { type: item.type, tags: tagsFor(item.title, item.text, item.url), classification: keep });
  // Tags already on the item may be the user's own, so they stay.
  const tags = [...new Set([...item.tags, ...v.tags])];
  const board = v.classification.board?.id ?? null;
  const filedTo = board && !(await onBoard(env, me, board, item.id)) ? board : (item.filedTo ?? null);
  if (!always && v.type === item.type && tags.length === item.tags.length && filedTo === (item.filedTo ?? null)) return { item, classification: v.classification };
  const next: Item = { ...item, type: v.type, tags, filedTo, updated: Math.max(Date.now(), item.updated + 1) };
  await writeRows(env, me.library, 'items', [next]);
  return { item: next, classification: v.classification };
}
