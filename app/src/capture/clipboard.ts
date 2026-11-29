// Clipboard capture (brief A2): the Quick Settings tile (A05) and the Home suggestion row (A04).
import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import { Storage } from 'expo-sqlite/kv-store';
import StashShare from '../../modules/stash-share';
import { TYPE_LABEL, classify, cleanUrl } from '../classify';
import { type Item, db, findByUrl, newId } from '../db';
import { ACTION, type SaveResult, saveShare } from '../save';
import { fingerprint } from './text';

export type ClipKind = 'link' | 'image' | 'text' | 'colour';
export type Clip = { kind: ClipKind; text: string | null; image: { data: string; w: number; h: number } | null; hash: string };

/** On while the share activity is up. It shares AppState with Home, whose row must not read the clipboard under it. */
export const sharing = { on: false };

/** What's copied now, or null. Android 10+ only answers once our window has focus, which can come
 *  well after AppState 'active' (the tile's activity waits for the shade to close), so wait for it. */
export async function readClip(): Promise<Clip | null> {
  await StashShare.waitForFocus(3000); // on a timeout (a dialog holds focus) the read is still worth a try
  if (await Clipboard.hasImageAsync()) {
    const img = await Clipboard.getImageAsync({ format: 'png' });
    if (img) return { kind: 'image', text: null, image: { data: img.data, w: img.size.width, h: img.size.height }, hash: fingerprint(img.data) };
  }
  if (!(await Clipboard.hasStringAsync())) return null;
  const text = (await Clipboard.getStringAsync()).trim();
  if (!text) return null;
  const kind = /^https?:\/\/\S+$/i.test(text) ? 'link' : classify({ text }) === 'colour' ? 'colour' : 'text';
  return { kind, text, image: null, hash: fingerprint(text) };
}

/** Saves through the share pipeline; a copied image is written to app storage first. */
export async function saveClip(clip: Clip): Promise<SaveResult> {
  let media = null;
  if (clip.image) {
    const dir = new Directory(Paths.document, 'media');
    dir.create({ intermediates: true, idempotent: true });
    const file = new File(dir, `${newId()}.png`);
    await file.write(clip.image.data.replace(/^data:[^,]+,/, ''), { encoding: 'base64' });
    media = { uri: file.uri, mime: 'image/png', width: clip.image.w, height: clip.image.h };
  }
  markHandled(clip.hash);
  return saveShare({ action: ACTION.clipboard, type: null, text: clip.text, subject: null, referrer: null, media });
}

/** The snackbar line for a save: "Saved as Link · #design". */
export const savedAs = (item: Item) => `Saved as ${TYPE_LABEL[item.type]}${item.tags[0] ? ` · #${item.tags[0]}` : ''}`;

/** Already in Stash (link or exact text) or dismissed before. Images can only be known by their fingerprint. */
export function clipKnown(clip: Clip): boolean {
  if (handled().includes(clip.hash)) return true;
  if (clip.kind === 'link' && clip.text) return !!findByUrl(cleanUrl(clip.text));
  return !!clip.text && !!db.getFirstSync('SELECT 1 FROM items WHERE deleted IS NULL AND text = ?', clip.text);
}

const KEY = 'clipboard.handled';
const handled = (): string[] => JSON.parse(Storage.getItemSync(KEY) ?? '[]');
export function markHandled(hash: string) {
  Storage.setItemSync(KEY, JSON.stringify([hash, ...handled().filter((h) => h !== hash)].slice(0, 50)));
}
