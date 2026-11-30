// Desktop-only reads and saves on top of db.ts (read-only here) and save.ts.
import { Storage } from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';
import { classify, cleanUrl, hostOf, tagsFor } from '../classify';
import { type Item, db, findByUrl, insertItem, newId, subscribe, updateItem } from '../db';
import { syncedMedia } from '../sync';
import { newestId } from '../organise/data';
import { MAX_FILE_BYTES, saveShare } from '../save';
import { addThumb } from '../thumb';
import { img, invoke, tauri } from './tauri';

/** Re-reads whenever the library changes. */
export function useLive<T>(read: () => T, deps: unknown[] = []): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    setValue(read());
    return subscribe(() => setValue(read()));
  }, deps);
  return value;
}

// ── Desktop settings (kv-store, like the phone's prefs) ─────────────────────

export const pref = {
  get: (k: string, fallback: string) => Storage.getItemSync(`desktop.${k}`) ?? fallback,
  set: (k: string, v: string) => Storage.setItemSync(`desktop.${k}`, v),
};

export type Sort = 'newest' | 'oldest' | 'title';
/** The library is newest first already. */
export const sortItems = (items: Item[], sort: Sort) =>
  sort === 'newest' ? items
  : sort === 'oldest' ? [...items].reverse()
  : [...items].sort((a, b) => (a.title ?? a.text ?? '').localeCompare(b.title ?? b.text ?? ''));

// ── What a card shows ─────────────────────────────────────────────────────────

const shownCache = new WeakMap<Item, { media: string | null; v: Item }>();
/** The item with its pictures routed the way this page can load them: synced paths via the
 *  device key (syncedMedia), then the Tauri proxy (tauri.ts img()). */
export function shown(item: Item): Item {
  const media = syncedMedia(item.media);
  if (!tauri && media === item.media) return item;
  const hit = shownCache.get(item);
  if (hit && hit.media === media) return hit.v;
  const v = tauri ? { ...item, media: img(media), icon: img(item.icon) } : { ...item, media };
  shownCache.set(item, { media, v });
  return v;
}

// ── Clipboard list (brief A2: clipboard saves land in the sidebar's Clipboard list first) ──

export const clipIds = (): string[] => JSON.parse(pref.get('clips', '[]'));
const addClip = (id: string) => pref.set('clips', JSON.stringify([id, ...clipIds()].slice(0, 500)));
export const clipItems = () => {
  const ids = clipIds();
  if (!ids.length) return [];
  const rows = db.getAllSync<{ id: string }>(`SELECT id FROM items WHERE deleted IS NULL AND id IN (${ids.map(() => '?').join(',')})`, ...ids);
  const live = new Set(rows.map((r) => r.id));
  return ids.filter((id) => live.has(id));
};

function newItem(partial: Partial<Item>): Item {
  return {
    id: newId(), type: 'link', status: 'ready', url: null, title: null, text: null, author: null, handle: null,
    source: null, media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null, readMin: null, tags: [],
    note: null, created: Date.now(), deleted: null, ...partial,
  };
}

const LINK = /^https?:\/\/\S+$/i;

/** A link goes through the share pipeline (Processing card, then the preview); anything else lands as is. */
export function saveText(raw: string, page?: string | null): { id: string } | null {
  const text = raw.trim();
  if (!text) return null;
  if (LINK.test(text)) {
    if (findByUrl(cleanUrl(text))) return null;
    const before = newestId();
    saveShare({ action: 'SEND', type: 'text/plain', text, subject: null, referrer: null, media: null }).catch(() => {});
    const id = newestId(); // saveShare inserts before its first await
    return id && id !== before ? { id } : null;
  }
  if (db.getFirstSync('SELECT 1 FROM items WHERE deleted IS NULL AND text = ?', text)) return null;
  // Copied text keeps its page (Chrome's org.chromium.source-url) as the card's source.
  const url = page && /^https?:\/\//i.test(page) ? cleanUrl(page) : null;
  const item = newItem({ type: classify({ text }), text, url, source: url ? hostOf(url) : null, tags: tagsFor(text) });
  insertItem(item);
  return item;
}

export type Clip = { text: string | null; url: string | null; image: string | null; w: number | null; h: number | null };

/** D07/D16: a capture from the shell's clipboard watcher. Returns the new item's id, or null if it was known. */
export function saveClip(c: Clip): string | null {
  let id: string | null = null;
  if (c.image) {
    const url = c.url ? cleanUrl(c.url) : null;
    const item = newItem({ type: 'image', media: c.image, w: c.w, h: c.h, url, source: url ? hostOf(url) : null });
    insertItem(item);
    void addThumb(item.id);
    id = item.id;
  } else if (c.text) {
    id = saveText(c.text, c.url)?.id ?? null;
  }
  if (id) addClip(id);
  return id;
}

/** Settings > Save new screenshots: the shell has copied a new screenshot into its media folder
 *  (stash-media://). It's an Image in the Clipboard list, like the other captures. */
export async function saveScreenshot(image: string): Promise<string> {
  const el = new Image();
  el.src = image;
  await el.decode().catch(() => {});
  return saveClip({ text: null, url: null, image, w: el.naturalWidth || null, h: el.naturalHeight || null })!;
}

const MAX_BROWSER_IMAGE = 640;

/** D05 and D12: images and videos from Finder or the file picker. In the app they're kept in the
 *  shell's media folder; in a plain browser an image is shrunk to a small inline copy. */
type Poster = { jpeg: Uint8Array; w: number; h: number; ms: number };

/** A video's poster: the first frame that isn't near black, trying a second in (or a tenth in, for shorter
 *  clips), then a quarter and half way. A JPEG up to 960px, with the video's size and length. The element
 *  sits in the page while it works: WebKit only paints a frame for a video that's in the document, and a
 *  frame drawn before it's painted comes out black. Null if WebKit can't open or seek it. */
async function posterOf(src: string): Promise<Poster | null> {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous', src });
  v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(v);
  const wait = (ev: 'loadeddata' | 'seeked') => new Promise<void>((ok, no) => {
    v.addEventListener(ev, () => ok(), { once: true });
    v.addEventListener('error', () => no(new Error('video')), { once: true });
    setTimeout(() => no(new Error('timeout')), 8000);
  });
  // The seeked frame is on screen once the next frame callback runs (or after a beat where there's none).
  const painted = () => new Promise<void>((ok) => {
    const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
    if (rvfc) rvfc.call(v, () => ok());
    setTimeout(ok, 250);
  });
  try {
    await wait('loadeddata');
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    const probe = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', { willReadFrequently: true })!;
    for (const t of [Math.min(1, d / 10), d / 4, d / 2]) {
      const seek = wait('seeked');
      v.currentTime = t;
      await seek;
      await painted();
      probe.drawImage(v, 0, 0, 16, 16);
      const px = probe.getImageData(0, 0, 16, 16).data;
      let sum = 0;
      for (let k = 0; k < px.length; k += 4) sum += px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11;
      if (sum / 256 > 12 || t === d / 2) break; // not near black, or the last try
    }
    const k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight, 1));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(v.videoWidth * k)), height: Math.max(1, Math.round(v.videoHeight * k)) });
    canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) return null;
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: v.videoWidth, h: v.videoHeight, ms: Math.round(d * 1000) };
  } catch {
    return null;
  } finally {
    v.removeAttribute('src');
    v.load();
    v.remove();
  }
}

const savePoster = async (p: Poster) => ({
  media: await invoke<string>('save_media', p.jpeg, { 'x-ext': 'jpg' }), w: p.w, h: p.h, duration: p.ms || null,
});

/** Videos saved before they got posters (dropped files): one poster each, in the background. Version 2 redoes
 *  the first version's posters, which could come out black. A dropped file's poster is only ever this one. */
export async function backfillPosters(limit = 50) {
  if (!tauri) return;
  const redo = pref.get('posters', '') !== '2';
  const rows = db.getAllSync<{ id: string; file: string }>(
    `SELECT id, file FROM items WHERE type = 'video' AND file IS NOT NULL AND deleted IS NULL${redo ? '' : ' AND media IS NULL'} ORDER BY created DESC LIMIT ?`, limit,
  );
  for (const r of rows) {
    const poster = await posterOf(r.file);
    if (poster) { updateItem(r.id, { ...(await savePoster(poster)), thumb: null }); void addThumb(r.id); }
  }
  pref.set('posters', '2');
}

export async function saveFiles(files: File[]): Promise<string[]> {
  const ids: string[] = [];
  for (const f of files) {
    const type = classify({ mime: f.type });
    if (type !== 'image' && type !== 'video') continue;
    if (f.size > MAX_FILE_BYTES) continue; // the library takes 100 MB a file; the caller says so
    let uri: string;
    let w: number | null = null;
    let h: number | null = null;
    if (type === 'image') {
      const bmp = await createImageBitmap(f).catch(() => null);
      if (!bmp) continue;
      [w, h] = [bmp.width, bmp.height];
      if (tauri) uri = await invoke<string>('save_media', new Uint8Array(await f.arrayBuffer()), { 'x-ext': f.name.split('.').pop() ?? 'png' });
      else {
        // shortcut: browser-only fallback, a 640px JPEG inline; the desktop app stores the real file.
        const k = Math.min(1, MAX_BROWSER_IMAGE / Math.max(w, h));
        const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
        canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        uri = canvas.toDataURL('image/jpeg', 0.82);
      }
    } else {
      if (!tauri) continue; // a video can't be kept inline
      uri = await invoke<string>('save_media', new Uint8Array(await f.arrayBuffer()), { 'x-ext': f.name.split('.').pop() ?? 'mp4' });
      // Its card shows a poster, so it gets one now, from the file still in hand.
      const local = URL.createObjectURL(f);
      const poster = await posterOf(local);
      URL.revokeObjectURL(local);
      const video = newItem({ type, file: uri, title: f.name, ...(poster ? await savePoster(poster) : {}) });
      insertItem(video);
      void addThumb(video.id);
      ids.push(video.id);
      continue;
    }
    const item = newItem({ type, media: uri, w, h });
    insertItem(item);
    void addThumb(item.id);
    ids.push(item.id);
  }
  return ids;
}

