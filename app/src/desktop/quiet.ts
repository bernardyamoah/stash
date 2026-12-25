// "Send to Quiet" in a board's menu: the board becomes a new note in Quiet, written by the shell (quiet.rs).
import { TYPE_LABEL } from '../classify';
import { type Board, type Item, boardItems } from '../db';
import { plural } from '../organise/data';
import { describeSource } from '../sources';
import { syncedBlob } from '../sync';
import { shown } from './data';
import { quietNote } from './quietNote';
import { invoke } from './tauri';
import { toast } from './toast';

/** False in a browser, on Windows, and on a Mac without Quiet. */
export const hasQuiet = () => invoke<boolean | undefined>('has_quiet').catch(() => false);

/** Copies a save's picture (a video's poster) to a temp file and returns its path. The bytes are fetched
 *  here, so the device key and the picture's address never reach the note. */
async function copyPicture(item: Item): Promise<string> {
  // shortcut: a save kept from a shared board (/v1/shared/…) can't be fetched here and counts as not copied, until there's a loader with the member key.
  const signal = AbortSignal.timeout(30_000);
  // A synced picture's blob: URL can't be fetched (the shell's CSP), so its bytes come from the library.
  let blob = item.media!.startsWith('/v1/media/') ? await syncedBlob(item.media!, signal)
    : await fetch(shown(item).media!, { signal }).then((r) => (r.ok ? r.blob() : Promise.reject(r.status)));
  let ext = /^image\/(png|jpe?g|gif|webp)\b/.exec(blob.type)?.[1];
  if (!ext) {
    // Quiet keeps only those kinds: an AVIF, HEIC or TIFF goes over as a PNG.
    const bmp = await createImageBitmap(blob);
    const canvas = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'));
    ext = 'png';
  }
  return invoke<string>('quiet_picture', new Uint8Array(await blob.arrayBuffer()), { 'x-ext': ext });
}

let sending = false;
export async function sendToQuiet(board: Board) {
  if (sending) { toast('Still sending to Quiet'); return; }
  sending = true;
  try {
    const items = boardItems(board.id);
    const pictures = new Map<string, string>();
    const queue = items.filter((i) => i.media);
    const wanted = queue.length;
    const work = async () => {
      for (let i = queue.shift(); i; i = queue.shift()) {
        const path = await copyPicture(i).catch(() => null);
        if (path) pictures.set(i.id, path);
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    const markdown = quietNote(board.name, board.description, items.map((i) => ({
      ...i, label: TYPE_LABEL[i.type], source: i.source && describeSource(i.source, i.type).label, picture: pictures.get(i.id) ?? null,
    })));
    await invoke('send_to_quiet', { title: board.name, markdown });
    const missed = wanted - pictures.size;
    toast(missed ? `Sent to Quiet. ${plural(missed, 'picture')} couldn't be copied` : 'Sent to Quiet');
  } catch (e) {
    toast(typeof e === 'string' ? e : "Couldn't send to Quiet. Try again.", { error: true }); // the shell's errors are sentences
  } finally {
    sending = false;
  }
}
