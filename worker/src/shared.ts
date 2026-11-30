// Shared boards (API.md, Shared boards). A board lives on its owner's Worker. Friends join with an invite
// code and get a member key for that one board, so a friend with no library here, or none at all, can
// still take part. Each member key reaches only its own board's rows and media.
import {
  type Env, type Item, PAGE, MAX_MEDIA, authenticate, bad, base64url, body, cleanItem, crockford,
  fail, id, json, need, sha256, str,
} from './index';

const INVITE_TTL = 7 * 86_400_000;
const MAX_BAD_CODES = 10; // per IP per hour, shared with pairing claims
const MAX_BOARD_MEDIA = 2 * 1024 ** 3; // shortcut: a flat 2 GB per board; tie it to the owner's library cap if one lands
const ID = /^[A-Za-z0-9_-]{1,64}$/;

type Member = { id: string; board: string; name: string; owner: number; library: string | null; key_hash: string; last_seen: number };
type BoardRow = { id: string; owner_library: string; name: string; description: string | null; created: number; updated: number; deleted: number | null; invite_code: string | null; invite_expires: number | null; media_bytes: number };

const noContent = () => new Response(null, { status: 204 });
const newKey = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const name60 = (v: unknown, n: string) => need(str(v, n, 60)?.trim() || null, n);
/** An opaque handle for a library, so /v1/people never hands out library ids. */
const personOf = async (library: string) => (await sha256(`person:${library}`)).slice(0, 16);
const mediaPath = (board: string, mediaId: string) => `/v1/shared/${board}/media/${mediaId}`;
const r2Key = (board: string, mediaId: string) => `shared/${board}/${mediaId}`;

/** Every /v1/shared, /v1/people and /v1/invites route. Returns null when the path is none of them. */
export async function sharedRoute(req: Request, env: Env, path: string, url: URL): Promise<Response | null> {
  const m = req.method;
  if (m === 'GET' && path === '/v1/shared/preview') return preview(req, env, url.searchParams.get('code'));
  if (m === 'POST' && path === '/v1/shared/join') return join(req, env);
  if (m === 'POST' && path === '/v1/shared') return create(req, env, await authenticate(req, env));
  if (m === 'GET' && path === '/v1/people') return people(env, await authenticate(req, env));
  if (m === 'GET' && path === '/v1/invites') return myInvites(env, await authenticate(req, env));
  let hit = path.match(/^\/v1\/invites\/([^/]+)$/);
  if (m === 'DELETE' && hit) return decline(env, await authenticate(req, env), hit[1]);

  hit = path.match(/^\/v1\/shared\/([^/]+)(\/.*)?$/);
  if (!hit) return null;
  const [, boardId, rest = ''] = hit;
  // Media also opens with the invite code, so the join screen can show the board's covers.
  const media = rest.match(/^\/media\/([^/]+)$/);
  if (m === 'GET' && media && url.searchParams.has('code')) return getMedia(env, await byCode(req, env, url.searchParams.get('code')), media[1]);

  const { me, board } = await member(req, env, boardId);
  if (rest === '') {
    if (m === 'GET') return describe(env, me, board);
    if (m === 'PATCH') return edit(req, env, me, board);
    if (m === 'DELETE') return remove(env, me, board);
  }
  if (rest === '/items') {
    if (m === 'GET') return pull(env, board.id, url.searchParams.get('since'));
    if (m === 'POST') return push(req, env, me, board);
  }
  if (rest === '/invite') {
    if (m === 'POST') return newInvite(env, board);
    if (m === 'DELETE') return inviteOff(env, me, board);
  }
  if (m === 'POST' && rest === '/invites') return invitePerson(req, env, me, board);
  const who = rest.match(/^\/members\/([^/]+)$/);
  if (who && m === 'PATCH' && who[1] === 'me') return renameMe(req, env, me);
  if (who && m === 'DELETE') return removeMember(env, me, board, who[1], url.searchParams.get('saves') === '1');
  if (media && m === 'PUT') return putMedia(req, env, board, media[1]);
  if (media && m === 'GET') return getMedia(env, board, media[1]);
  return fail(404, 'not_found', 'No such route');
}

// ── Keys and codes ───────────────────────────────────────────────────────

async function member(req: Request, env: Env, boardId: string): Promise<{ me: Member; board: BoardRow }> {
  const key = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!key) return fail(401, 'unauthorized', 'Send Authorization: Bearer <memberKey>');
  const hash = await sha256(key);
  const me = await env.DB.prepare('SELECT id, board, name, owner, library, key_hash, last_seen FROM members WHERE key_hash = ? AND gone IS NULL')
    .bind(hash).first<Member>();
  if (!me || me.board !== boardId) return fail(401, 'unauthorized', 'Unknown member key, or you left this board');
  const board = await env.DB.prepare('SELECT * FROM shared_boards WHERE id = ?').bind(boardId).first<BoardRow>();
  if (!board || board.deleted) return fail(410, 'board_gone', 'This board was deleted');
  const now = Date.now();
  if (now - me.last_seen > 60_000) await env.DB.prepare('UPDATE members SET last_seen = ? WHERE id = ?').bind(now, me.id).run();
  return { me, board };
}

/** Pairing's Crockford reading: any case, dash optional, O as 0, I and L as 1. */
const readCode = (v: unknown) => String(v ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

/** The board an invite code opens. Every miss counts towards the per-IP limit that pairing claims use. */
async function byCode(req: Request, env: Env, raw: unknown): Promise<BoardRow> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM claim_failures WHERE ip = ? AND at > ?').bind(ip, now - 3_600_000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_BAD_CODES) fail(429, 'too_many_attempts', 'Too many wrong codes. Try again in an hour.');
  const strike = () => env.DB.prepare('INSERT INTO claim_failures (ip, at) VALUES (?, ?)').bind(ip, now).run();
  const code = readCode(raw);
  if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(code)) {
    await strike();
    bad('code must be 8 characters, like ABCD-EFGH');
  }
  const board = await env.DB.prepare('SELECT * FROM shared_boards WHERE invite_code = ?').bind(code).first<BoardRow>();
  if (!board) {
    await strike();
    fail(404, 'bad_code', 'No such invite. Ask for a new link.');
  }
  if (board!.deleted || (board!.invite_expires ?? 0) < now) fail(410, 'code_expired', 'This invite has expired or was turned off. Ask for a new link.');
  return board!;
}

const freshInvite = () => ({ code: crockford(8), expires: Date.now() + INVITE_TTL });
const inviteOut = (b: { invite_code: string | null; invite_expires: number | null }) =>
  b.invite_code && (b.invite_expires ?? 0) > Date.now()
    ? { code: `${b.invite_code.slice(0, 4)}-${b.invite_code.slice(4)}`, expiresAt: b.invite_expires }
    : null;

// ── Boards and members ───────────────────────────────────────────────────

async function create(req: Request, env: Env, dev: { library: string }) {
  const b = await body(req);
  const boardName = need(str(b.name, 'name', 100)?.trim() || null, 'name');
  const description = str(b.description, 'description', 1000);
  const ownerName = name60(b.ownerName, 'ownerName');
  const now = Date.now();
  const boardId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const memberKey = newKey();
  const inv = freshInvite();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO shared_boards (id, owner_library, name, description, created, updated, invite_code, invite_expires)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(boardId, dev.library, boardName, description, now, now, inv.code, inv.expires),
    env.DB.prepare('INSERT INTO members (id, board, name, key_hash, owner, joined, last_seen, library) VALUES (?, ?, ?, ?, 1, ?, ?, ?)')
      .bind(memberId, boardId, ownerName, await sha256(memberKey), now, now, dev.library),
  ]);
  return json({
    board: { id: boardId, name: boardName, description, created: now, updated: now },
    memberId, memberKey, invite: inviteOut({ invite_code: inv.code, invite_expires: inv.expires }),
  }, 201);
}

async function preview(req: Request, env: Env, code: string | null) {
  const board = await byCode(req, env, code);
  const { results: names } = await env.DB.prepare('SELECT name FROM members WHERE board = ? AND gone IS NULL ORDER BY owner DESC, joined')
    .bind(board.id).all<{ name: string }>();
  // Up to three covers, newest first: pictures only, read with the same code.
  const { results: rows } = await env.DB.prepare(
    `SELECT data FROM shared_items WHERE board = ? AND deleted IS NULL AND json_extract(data, '$.media') IS NOT NULL ORDER BY seq DESC LIMIT 3`,
  ).bind(board.id).all<{ data: string }>();
  return json({
    board: { id: board.id, name: board.name, description: board.description },
    people: names.map((n) => n.name),
    covers: rows.map((r) => (JSON.parse(r.data) as Item).media),
  });
}

async function join(req: Request, env: Env) {
  const b = await body(req);
  const board = await byCode(req, env, b.code);
  const name = name60(b.name, 'name');
  // A device key from this Worker is optional: it ties the member to that library, so others can invite them later.
  let library: string | null = null;
  if (req.headers.has('authorization')) library = (await authenticate(req, env)).library;
  if (library) {
    const already = await env.DB.prepare('SELECT 1 FROM members WHERE board = ? AND library = ? AND gone IS NULL').bind(board.id, library).first();
    if (already) fail(409, 'already_member', 'You are already in this board');
  }
  const memberId = crypto.randomUUID();
  const memberKey = newKey();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO members (id, board, name, key_hash, joined, last_seen, library) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(memberId, board.id, name, await sha256(memberKey), now, now, library),
    ...(library ? [env.DB.prepare('UPDATE invites SET done = ? WHERE board = ? AND to_library = ? AND done IS NULL').bind(now, board.id, library)] : []),
  ]);
  return json({ board: { id: board.id, name: board.name, description: board.description, created: board.created, updated: board.updated }, memberId, memberKey }, 201);
}

async function describe(env: Env, me: Member, board: BoardRow) {
  const { results } = await env.DB.prepare('SELECT id, name, owner, joined FROM members WHERE board = ? AND gone IS NULL ORDER BY owner DESC, joined')
    .bind(board.id).all<{ id: string; name: string; owner: number; joined: number }>();
  return json({
    board: { id: board.id, name: board.name, description: board.description, created: board.created, updated: board.updated },
    you: me.id,
    owner: !!me.owner,
    members: results.map((r) => ({ id: r.id, name: r.name, owner: !!r.owner, joined: r.joined })),
    invite: inviteOut(board),
  });
}

const ownerOnly = (me: Member) => { if (!me.owner) fail(403, 'not_owner', 'Only the board owner can do that'); };

async function edit(req: Request, env: Env, me: Member, board: BoardRow) {
  ownerOnly(me);
  const b = await body(req);
  const boardName = b.name === undefined ? board.name : need(str(b.name, 'name', 100)?.trim() || null, 'name');
  const description = b.description === undefined ? board.description : str(b.description, 'description', 1000);
  await env.DB.prepare('UPDATE shared_boards SET name = ?, description = ?, updated = ? WHERE id = ?').bind(boardName, description, Date.now(), board.id).run();
  return json({ name: boardName, description });
}

async function remove(env: Env, me: Member, board: BoardRow) {
  ownerOnly(me);
  const now = Date.now();
  const { results } = await env.DB.prepare("SELECT json_extract(data, '$.media') AS media, json_extract(data, '$.file') AS file FROM shared_items WHERE board = ?")
    .bind(board.id).all<{ media: string | null; file: string | null }>();
  await env.DB.batch([
    env.DB.prepare('UPDATE shared_boards SET deleted = ?, invite_code = NULL, invite_expires = NULL WHERE id = ?').bind(now, board.id),
    env.DB.prepare('UPDATE members SET gone = ? WHERE board = ? AND gone IS NULL').bind(now, board.id),
    env.DB.prepare('DELETE FROM shared_items WHERE board = ?').bind(board.id),
    env.DB.prepare('UPDATE invites SET done = ? WHERE board = ? AND done IS NULL').bind(now, board.id),
  ]);
  const prefix = mediaPath(board.id, '');
  const keys = results.flatMap((r) => [r.media, r.file]).filter((p): p is string => !!p?.startsWith(prefix)).map((p) => r2Key(board.id, p.slice(prefix.length)));
  if (keys.length) await env.MEDIA.delete(keys);
  return noContent();
}

async function renameMe(req: Request, env: Env, me: Member) {
  const name = name60((await body(req)).name, 'name');
  await env.DB.prepare('UPDATE members SET name = ? WHERE id = ?').bind(name, me.id).run();
  return json({ name });
}

/** `me` leaves; anyone else is removed by the owner, with their saves when `withSaves`. */
async function removeMember(env: Env, me: Member, board: BoardRow, who: string, withSaves: boolean) {
  const now = Date.now();
  if (who === 'me' || who === me.id) {
    if (me.owner) fail(409, 'owner_cannot_leave', 'Delete the board instead; the owner can not leave it');
    await env.DB.prepare('UPDATE members SET gone = ? WHERE id = ?').bind(now, me.id).run();
    return noContent();
  }
  ownerOnly(me);
  const gone = await env.DB.prepare('UPDATE members SET gone = ? WHERE id = ? AND board = ? AND gone IS NULL').bind(now, who, board.id).run();
  if (!gone.meta.changes) fail(404, 'not_found', 'No such member');
  if (withSaves) {
    // Tombstones, so every member's next pull drops them. Each takes a new seq, as a write does.
    const { results } = await env.DB.prepare('SELECT data FROM shared_items WHERE board = ? AND by = ? AND deleted IS NULL').bind(board.id, who).all<{ data: string }>();
    const rows = results.map((r) => ({ ...(JSON.parse(r.data) as Item), updated: now, deleted: now }));
    if (rows.length) await env.DB.batch(rows.map((r) => upsert(env, board.id, who, r)));
  }
  return noContent();
}

// ── Invites ──────────────────────────────────────────────────────────────

/** A new link. Anyone in the board can make one; it replaces the last, so the old link stops working. */
async function newInvite(env: Env, board: BoardRow) {
  const inv = freshInvite();
  await env.DB.prepare('UPDATE shared_boards SET invite_code = ?, invite_expires = ? WHERE id = ?').bind(inv.code, inv.expires, board.id).run();
  return json(inviteOut({ invite_code: inv.code, invite_expires: inv.expires }));
}

async function inviteOff(env: Env, me: Member, board: BoardRow) {
  ownerOnly(me);
  await env.DB.prepare('UPDATE shared_boards SET invite_code = NULL, invite_expires = NULL WHERE id = ?').bind(board.id).run();
  return noContent();
}

/** People the caller's library shares any board with, on this Worker, minus the caller. */
async function people(env: Env, dev: { library: string }) {
  const { results } = await env.DB.prepare(
    `SELECT o.library, o.name, MAX(o.joined) AS seen FROM members o
     WHERE o.gone IS NULL AND o.library IS NOT NULL AND o.library != ?1
       AND o.board IN (SELECT board FROM members WHERE library = ?1 AND gone IS NULL)
     GROUP BY o.library ORDER BY seen DESC`,
  ).bind(dev.library).all<{ library: string; name: string }>();
  return json({ people: await Promise.all(results.map(async (r) => ({ id: await personOf(r.library), name: r.name }))) });
}

async function invitePerson(req: Request, env: Env, me: Member, board: BoardRow) {
  const person = need(str((await body(req)).person, 'person', 16), 'person');
  if (!me.library) fail(403, 'no_library', 'Only people whose library is on this server can invite from the app. Share the link instead.');
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT o.library FROM members o WHERE o.gone IS NULL AND o.library IS NOT NULL AND o.library != ?1
       AND o.board IN (SELECT board FROM members WHERE library = ?1 AND gone IS NULL)`,
  ).bind(me.library).all<{ library: string }>();
  let to: string | null = null;
  for (const r of results) if ((await personOf(r.library)) === person) to = r.library;
  if (!to) return fail(404, 'not_found', 'No such person');
  const inBoard = await env.DB.prepare('SELECT 1 FROM members WHERE board = ? AND library = ? AND gone IS NULL').bind(board.id, to).first();
  if (inBoard) fail(409, 'already_member', 'They are already in this board');
  // An invite needs a live link to join with; make one if it lapsed.
  if (!inviteOut(board)) await newInvite(env, board);
  await env.DB.prepare(
    `INSERT INTO invites (id, board, from_member, to_library, created) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (board, to_library) DO UPDATE SET from_member = excluded.from_member, created = excluded.created, done = NULL`,
  ).bind(crypto.randomUUID(), board.id, me.id, to, Date.now()).run();
  return json({ invited: person }, 201);
}

async function myInvites(env: Env, dev: { library: string }) {
  const { results } = await env.DB.prepare(
    `SELECT i.id, i.created, b.id AS board, b.name AS boardName, b.invite_code, b.invite_expires, m.name AS fromName
     FROM invites i JOIN shared_boards b ON b.id = i.board JOIN members m ON m.id = i.from_member
     WHERE i.to_library = ? AND i.done IS NULL AND b.deleted IS NULL ORDER BY i.created DESC`,
  ).bind(dev.library).all<{ id: string; created: number; board: string; boardName: string; invite_code: string | null; invite_expires: number | null; fromName: string }>();
  return json({
    invites: results.map((r) => ({
      id: r.id, created: r.created, from: r.fromName,
      board: { id: r.board, name: r.boardName },
      code: inviteOut(r)?.code ?? null, // null when the link was turned off since: the invite can't be accepted
    })),
  });
}

async function decline(env: Env, dev: { library: string }, inviteId: string) {
  const done = await env.DB.prepare('UPDATE invites SET done = ? WHERE id = ? AND to_library = ? AND done IS NULL').bind(Date.now(), inviteId, dev.library).run();
  if (!done.meta.changes) fail(404, 'not_found', 'No such invite');
  return noContent();
}

// ── Items ────────────────────────────────────────────────────────────────

const upsert = (env: Env, board: string, by: string, row: Item) =>
  env.DB.prepare(
    `INSERT INTO shared_items (board, id, seq, by, data) VALUES (?1, ?2, (SELECT COALESCE(MAX(seq), 0) + 1 FROM shared_items), ?3, ?4)
     ON CONFLICT (board, id) DO UPDATE SET seq = excluded.seq, data = excluded.data
     WHERE json_extract(excluded.data, '$.updated') > shared_items.updated`,
  ).bind(board, row.id, by, JSON.stringify(row));

async function pull(env: Env, board: string, since: string | null) {
  if (since !== null && !/^\d{1,15}$/.test(since)) bad('since must be a cursor from an earlier response');
  const after = Number(since ?? 0);
  const { results } = await env.DB.prepare(`SELECT seq, by, data FROM shared_items WHERE board = ? AND seq > ? ORDER BY seq LIMIT ${PAGE}`)
    .bind(board, after).all<{ seq: number; by: string; data: string }>();
  return json({ items: results.map((r) => ({ ...JSON.parse(r.data), by: r.by })), cursor: String(results.at(-1)?.seq ?? after) });
}

/** A shared item's media is this board's media path or a web URL. cleanItem only knows /v1/media, so the
 *  board path is checked here and set aside while cleanItem checks the rest. */
function cleanShared(x: unknown, at: string, board: string): Item {
  if (!x || typeof x !== 'object') bad(`${at} must be an object`);
  const o = { ...(x as Record<string, unknown>) };
  const held: Record<string, string> = {};
  for (const k of ['media', 'file']) {
    const v = o[k];
    if (typeof v === 'string' && v.startsWith('/v1/shared/')) {
      const p = mediaPath(board, '');
      if (!v.startsWith(p)) bad(`${at}.${k} must be this board's media`);
      id(v.slice(p.length), `${at}.${k}`);
      held[k] = v;
      o[k] = null;
    } else if (typeof v === 'string' && v.startsWith('/v1/media/')) {
      bad(`${at}.${k}: upload it to the board first`);
    }
  }
  // A shared save is a copy: the note and tags stay in the sharer's own library.
  return { ...cleanItem(o, at), ...held, note: null, tags: [], filedTo: undefined };
}

async function push(req: Request, env: Env, me: Member, board: BoardRow) {
  const list = (await body(req)).items;
  if (!Array.isArray(list) || list.length > PAGE) bad(`items must be an array of at most ${PAGE}`);
  const rows = (list as unknown[]).map((x, i) => cleanShared(x, `items[${i}]`, board.id));
  if (!me.owner && rows.length) {
    // Members change only their own saves; the owner can change any.
    const ids = rows.map((r) => r.id);
    const { results } = await env.DB.prepare(`SELECT id FROM shared_items WHERE board = ? AND by != ? AND id IN (${ids.map(() => '?').join(',')})`)
      .bind(board.id, me.id, ...ids).all<{ id: string }>();
    if (results.length) fail(403, 'not_yours', `Only the person who added it, or the owner, can change ${results[0].id}`);
  }
  const head = env.DB.prepare('SELECT COALESCE(MAX(seq), 0) AS head FROM shared_items');
  const out = await env.DB.batch([...rows.map((r) => upsert(env, board.id, me.id, r)), head]);
  return json({ cursor: String((out.at(-1)!.results[0] as { head: number }).head) });
}

// ── Media ────────────────────────────────────────────────────────────────

async function putMedia(req: Request, env: Env, board: BoardRow, mediaId: string) {
  if (!ID.test(mediaId)) bad('media id must be 1-64 letters, digits, - or _');
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
  if (!/^(image|video|audio)\/[a-z0-9.+-]+$/.test(type) || type === 'image/svg+xml') bad('Content-Type must be an image, video or audio type (not SVG)');
  const size = Number(req.headers.get('content-length'));
  if (!size) bad('Send Content-Length with the file');
  if (size > MAX_MEDIA) fail(413, 'too_large', 'Files can be at most 100 MB');
  if (board.media_bytes + size > MAX_BOARD_MEDIA) fail(413, 'board_full', 'This board is out of space for files');
  if (!req.body) bad('Send the file as the request body');
  await env.MEDIA.put(r2Key(board.id, mediaId), req.body, { httpMetadata: { contentType: type } });
  await env.DB.prepare('UPDATE shared_boards SET media_bytes = media_bytes + ? WHERE id = ?').bind(size, board.id).run();
  return json({ path: mediaPath(board.id, mediaId) });
}

async function getMedia(env: Env, board: BoardRow, mediaId: string) {
  if (!ID.test(mediaId)) bad('media id must be 1-64 letters, digits, - or _');
  const obj = await env.MEDIA.get(r2Key(board.id, mediaId));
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

