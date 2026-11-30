// The save pipeline behind the quick-save sheet. The row lands at once; the
// preview fetch then fills it in (or marks it Failed, which offers Retry).
import type { SharePayload } from '../modules/stash-share';
import { classify, cleanUrl, hostOf, tagsFor } from './classify';
import { type Item, db, findByUrl, getItem, insertItem, newId, updateItem } from './db';
import { Storage } from 'expo-sqlite/kv-store';
import { pref } from './settings/prefs';
import { sourceFromReferrer } from './sources';
import { Directory, File, Paths } from 'expo-file-system';
import { addThumb } from './thumb';
import { Platform } from 'react-native';
import { isPaired, unfurlViaLibrary } from './sync';
import { SyncError } from './sync/engine';
import { OfflineError, type Unfurl, imageSize, unfurl } from './unfurl';

export type SaveResult = { kind: 'saved' | 'offline' | 'duplicate'; item: Item } | { kind: 'tooBig' };
/** One file's ceiling, the same as the library's (worker/src/index.ts MAX_MEDIA). */
export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const TOO_BIG = 'Too big to save · up to 100 MB';

/** What started the share activity (SharePayload.action). */
export const ACTION = {
  processText: 'android.intent.action.PROCESS_TEXT', // text selection, "Save to Stash"
  clipboard: 'app.stash.SAVE_CLIPBOARD', // the Quick Settings tile
};

const URL_RE = /https?:\/\/[^\s<>"']+/i;

function base(partial: Partial<Item>): Item {
  return {
    id: newId(), type: 'link', status: 'ready', url: null, title: null, text: null, author: null,
    handle: null, source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null,
    readMin: null, tags: [], note: null, created: Date.now(), deleted: null, ...partial,
  };
}

export async function saveShare(p: SharePayload): Promise<SaveResult> {
  const text = p.text?.trim() || null;
  const appSource = sourceFromReferrer(p.referrer);
  // Settings > "Sort new saves" off: the type comes from the MIME type or URL alone, and no tags are guessed.
  const sort = pref('sortSaves');

  if (p.tooBig) return { kind: 'tooBig' };
  if (p.media) {
    const m = p.media;
    const playable = !m.mime.startsWith('image/'); // a shared video or audio file plays in Stash
    const item = base({
      type: classify({ mime: m.mime }),
      media: playable ? (m.poster ?? null) : m.uri,
      file: playable ? m.uri : null,
      duration: m.duration ?? null,
      w: m.width ?? null, h: m.height ?? null,
      title: text ?? m.title ?? null, author: m.artist ?? null,
      source: appSource, tags: sort ? tagsFor(text, p.subject, m.title) : [],
    });
    insertItem(item);
    void addThumb(item.id); // the blur-up placeholder, in the background
    return { kind: 'saved', item };
  }

  // Selected or copied text is kept as written: only a bare link becomes a Link card.
  const quiet = p.action === ACTION.processText || p.action === ACTION.clipboard;
  const raw = quiet && /\s/.test(text ?? '') ? null : text?.match(URL_RE)?.[0].replace(/[),.]+$/, '');
  const url = raw ? cleanUrl(raw) : null;
  if (!url) {
    const item = base({ type: sort ? classify({ text }) : 'quote', text, source: appSource, tags: sort ? tagsFor(text) : [] });
    insertItem(item);
    return { kind: 'saved', item };
  }

  const existing = findByUrl(url);
  if (existing) return { kind: 'duplicate', item: existing };

  // Text around the link (TikTok's "Check out this video") is not a title; the subject sometimes is.
  const item = base({ type: classify({ url }), status: 'processing', url, title: p.subject || null, source: hostOf(url) });
  insertItem(item);
  // The snackbar confirms at once; only the sheet waits for the preview.
  if (quiet) {
    fill(item);
    return { kind: 'saved', item };
  }
  // The sheet waits at most 4s; a slow page keeps filling in behind it (Home shows Processing).
  const slow = new Promise<SaveResult>((r) => setTimeout(() => r({ kind: 'saved', item }), 4000));
  return Promise.race([fill(item), slow]);
}

// A browser can't read other sites' pages (CORS), so the web build asks its library's Worker once paired.
// The Mac app's fetch already goes through Tauri, and the phone has no CORS.
const browserOnly = Platform.OS === 'web' && !(globalThis as { __TAURI__?: unknown }).__TAURI__;
async function preview(url: string): Promise<Unfurl> {
  if (!browserOnly || !isPaired()) return unfurl(url);
  try {
    return await unfurlViaLibrary(url);
  } catch (e) {
    if (e instanceof SyncError && e.status === 0) throw new OfflineError(); // the library can't be reached
    throw e;
  }
}

export async function fill(item: Item): Promise<SaveResult> {
  if (!item.url) return { kind: 'saved', item };
  try {
    const u = await preview(item.url);
    const sort = pref('sortSaves');
    // Keep the preview in app storage: CDN links (TikTok covers) are signed and expire.
    const media = u.image ? await keep(item.id, u.image) : null;
    const size = media && !(u.w && u.h) ? await imageSize(media) : null;
    const patch: Partial<Item> = {
      // brief A2: an X post is a Post, or a Video when it's a clip.
      type: !sort ? classify({ url: item.url }) : u.video ? 'video' : classify({ url: item.url, ogType: u.ogType }),
      status: 'ready',
      title: u.title ?? item.title,
      text: u.text ?? null,
      author: u.author ?? null,
      handle: u.handle ?? null,
      media: media && (size || (u.w && u.h)) ? media : null,
      w: size?.w ?? u.w ?? null,
      h: size?.h ?? u.h ?? null,
      file: u.video ?? null, // streams from X's CDN in the detail player
      duration: u.duration ?? null,
      icon: u.icon ?? null,
      readMin: u.readMin ?? null,
      // Keep tags added on the sheet while the page was still loading.
      tags: [...new Set([...(sort ? tagsFor(u.title, u.text, item.url) : []), ...(getItem(item.id)?.tags ?? [])])],
    };
    updateItem(item.id, patch);
    if (patch.media) void addThumb(item.id);
    return { kind: 'saved', item: { ...item, ...patch } };
  } catch (e) {
    updateItem(item.id, { status: 'failed' });
    return { kind: e instanceof OfflineError ? 'offline' : 'saved', item: { ...item, status: 'failed' } };
  }
}

/** X Articles saved before Stash read them landed as an empty post ("x.com/i/article/…"). Once per device, fetch them
 *  again, only where X now answers with the article, so a bad fetch never costs a save what it had. */
export async function refreshXArticles() {
  if (Storage.getItemSync('fix.xArticles2') === '1') return; // 2: also the ones Jev had retyped as Article
  const rows = db.getAllSync<{ id: string; url: string }>(
    `SELECT id, url FROM items WHERE deleted IS NULL AND (text LIKE 'x.com/i/article/%' OR (type = 'post' AND url LIKE '%x.com/%/article/%'))`,
  );
  let done = true;
  for (const { id, url } of rows) {
    const item = getItem(id);
    if (!item) continue;
    if (url.includes('/article/')) { updateItem(id, { type: 'article' }); continue; } // its page already gave the card
    try {
      if ((await preview(url)).ogType !== 'article') continue;
    } catch {
      done = false;
      continue;
    }
    await fill(item);
  }
  if (done) Storage.setItemSync('fix.xArticles2', '1');
}

async function keep(id: string, url: string): Promise<string> {
  try {
    const dir = new Directory(Paths.document, 'media');
    dir.create({ intermediates: true, idempotent: true });
    const file = await File.downloadFileAsync(url, new File(dir, `${id}.img`), { idempotent: true });
    return file.uri;
  } catch {
    return url; // still shows from the network while the link lives
  }
}
