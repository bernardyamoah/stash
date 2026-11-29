// Desktop-only reads and saves on top of db.ts (read-only here) and save.ts.
import { Storage } from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';
import { classify, cleanUrl, hostOf, tagsFor } from '../classify';
import { type Item, db, findByUrl, insertItem, newId, subscribe } from '../db';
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
    }
    const item = newItem(type === 'image' ? { type, media: uri, w, h } : { type, file: uri, title: f.name });
    insertItem(item);
    void addThumb(item.id);
    ids.push(item.id);
  }
  return ids;
}

