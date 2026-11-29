// ThumbHash blur-up placeholders (factory pattern thumbhash-blur-up, as on buddyvotes): a ~30-character
// hash of the card's picture, painted the moment the card renders while the real image loads. Made after
// the save, off the critical path; a failure just leaves the plain sunken box.
import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { rgbaToThumbHash } from 'thumbhash';
import { db, getItem, updateItem } from './db';

const busy = new Set<string>();

/** Hashes an item's picture once it has one. Safe to call often: it skips items already hashed. */
export async function addThumb(id: string): Promise<void> {
  const it = getItem(id);
  if (!it?.media || it.thumb || busy.has(id)) return;
  busy.add(id);
  try {
    const hash = Platform.OS === 'web' ? await webThumb(it.media) : await Image.generateThumbhashAsync(it.media);
    // The picture may have changed while hashing (a late unfurl): only keep a hash of the current one.
    if (hash && getItem(id)?.media === it.media) updateItem(id, { thumb: hash });
  } catch {
    // A remote image that won't load or a canvas the browser won't read: no placeholder, nothing else.
  } finally {
    busy.delete(id);
  }
}

let filling = false;
/** Hashes pictures saved before thumbs existed, one at a time in the background. */
export async function backfillThumbs(limit = 300): Promise<void> {
  if (filling) return;
  filling = true;
  try {
    const rows = db.getAllSync<{ id: string }>(
      'SELECT id FROM items WHERE media IS NOT NULL AND thumb IS NULL AND deleted IS NULL ORDER BY created DESC LIMIT ?', limit,
    );
    for (const r of rows) await addThumb(r.id);
  } finally {
    filling = false;
  }
}

// The web build can't use expo-image's hasher, so it draws the picture at ThumbHash's 100px maximum and
// encodes the pixels itself. Remote pictures without CORS taint the canvas and throw; that's fine.
async function webThumb(src: string): Promise<string> {
  const img = new window.Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const k = 100 / Math.max(img.naturalWidth, img.naturalHeight, 1);
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(img, 0, 0, w, h);
  const bytes = rgbaToThumbHash(w, h, ctx.getImageData(0, 0, w, h).data);
  return btoa(String.fromCharCode(...bytes));
}
