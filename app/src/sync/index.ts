// Sync with the library Worker (CONTRACT.md is the interface; worker/API.md the routes).
// The device key and base URL live in expo-sqlite's kv-store and are never logged.
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';
import { Storage } from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { db, newId, notify, subscribe as onLocalWrite } from '../db';
import { posthogLogger } from '../analytics/posthog';
import { pref } from '../settings/prefs';
import {
  type Deps, type Filed, type Table, MEDIA, SyncError, backoff, fetchMedia, isMediaType, normalizeUrl, request, syncOnce,
} from './engine';

export type Pairing =
  | { state: 'unpaired' }
  | { state: 'paired'; baseUrl: string; deviceId: string; lastSync: number | null; error: string | null };

const K = { key: 'sync.key', url: 'sync.url', device: 'sync.device', last: 'sync.last', typed: 'sync.typedUrl', own: 'sync.ownServer', name: 'device.name' };
const cursorKey = (t: Table) => `sync.cursor.${t}`;
const KIND = Platform.OS === 'web' ? 'desktop' : 'phone';

// ── State ────────────────────────────────────────────────────────────────

let error: string | null = null;
let failures = 0;

function read(): Pairing {
  const baseUrl = Storage.getItemSync(K.url);
  const deviceId = Storage.getItemSync(K.device);
  if (!baseUrl || !deviceId || !Storage.getItemSync(K.key)) return { state: 'unpaired' };
  return { state: 'paired', baseUrl, deviceId, lastSync: Number(Storage.getItemSync(K.last)) || null, error };
}

let snapshot = read();
const listeners = new Set<() => void>();
const emit = () => { snapshot = read(); listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

export function usePairing(): Pairing {
  return useSyncExternalStore(subscribe, () => snapshot);
}

// The library this build talks to. Forks change app.json's extra.libraryUrl, nothing else.
const BUILT_IN: string = Constants.expoConfig?.extra?.libraryUrl ?? 'https://stash.bernardyamoah.com/api';

/** Where a first device creates the library and typed codes go: "Use your own server" if set, else the built-in one. */
export const libraryUrl = () => Storage.getItemSync(K.own) ?? BUILT_IN;

/** The library URL typed last (kept after unpairing), to prefill the pairing form. */
export const typedUrl = () => Storage.getItemSync(K.typed) ?? '';

function forgetLocally() {
  for (const k of [K.key, K.url, K.device, K.last, cursorKey('items'), cursorKey('boards')]) Storage.removeItemSync(k);
  error = null;
  failures = 0;
  emit();
}

/** A new library (or a new device in one): everything here goes up again, and pulling starts from the beginning. */
function adopt(baseUrl: string, r: { deviceKey: string; deviceId: string }) {
  forgetLocally();
  db.withTransactionSync(() => {
    db.runSync('UPDATE items SET dirty = 1');
    db.runSync('UPDATE boards SET dirty = 1');
    db.runSync('DELETE FROM sync_media');
  });
  Storage.setItemSync(K.key, r.deviceKey);
  Storage.setItemSync(K.device, r.deviceId);
  Storage.setItemSync(K.url, baseUrl);
  emit();
}

const cleanName = (name: string) => name.trim().slice(0, 60) || (KIND === 'phone' ? 'Phone' : 'Desktop');

// ── Calls ────────────────────────────────────────────────────────────────

/** True once this device is paired with a library. */
export const isPaired = () => !!Storage.getItemSync(K.key) && !!Storage.getItemSync(K.url);

/** Card fields for a link, read by the library's Worker (the web build can't read other sites' pages). */
export const unfurlViaLibrary = (url: string) => call<import('../unfurl').Unfurl>('/v1/unfurl', { method: 'POST', body: { url } });

/** An authenticated call. A 401 means this device was forgotten elsewhere: drop the dead key. */
export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = Storage.getItemSync(K.key);
  const base = Storage.getItemSync(K.url);
  if (!key || !base) throw new SyncError(401, 'unauthorized', 'This device is not paired');
  try {
    return await request<T>(base, path, { ...init, key });
  } catch (e) {
    if (e instanceof SyncError && e.status === 401) forgetLocally();
    throw e;
  }
}

/** Returns the library's recovery code, shown once (null from a Worker older than recovery codes). */
export async function createLibrary(baseUrl: string, deviceName: string): Promise<string | null> {
  const base = normalizeUrl(baseUrl);
  Storage.setItemSync(K.typed, base);
  const r = await request<{ deviceKey: string; deviceId: string; recoveryCode?: string }>(base, '/v1/library', {
    method: 'POST', body: { deviceName: cleanName(deviceName), kind: KIND },
  });
  adopt(base, r);
  return r.recoveryCode ?? null;
}

/** When this library's recovery code was made (ms), or null: made before recovery codes, or none yet. */
export const recoveryMade = async () => (await call<{ made: number | null }>('/v1/recovery')).made;

/** A new recovery code for this library; the old one stops working. */
export const newRecoveryCode = async () => (await call<{ code: string; made: number }>('/v1/recovery', { method: 'POST' })).code;

/**
 * "No, start fresh" (or "Use your own server" with `ownServer`): creates a new library with this device as its
 * first. An own server is kept once it answers, so typed codes go there too. Only an own server still on a
 * single-library Worker answers 409 (it already has a library): the message tells the person to scan a code.
 */
export async function connectFirstDevice(deviceName: string, ownServer?: string): Promise<string | null> {
  const base = ownServer ? normalizeUrl(ownServer) : libraryUrl();
  const keep = () => { if (ownServer) Storage.setItemSync(K.own, base); }; // only once it answered as a library
  let recovery: string | null;
  try {
    recovery = await createLibrary(base, deviceName);
  } catch (e) {
    if (!(e instanceof SyncError && e.status === 409)) throw e;
    keep();
    throw new SyncError(409, 'library_exists', 'Stash is already set up on another device. Scan the code it shows to connect.');
  }
  keep();
  return recovery;
}

export async function claimCode(baseUrl: string, code: string, deviceName: string): Promise<void> {
  const base = normalizeUrl(baseUrl);
  Storage.setItemSync(K.typed, base);
  const r = await request<{ deviceKey: string; deviceId: string }>(base, '/v1/pair/claim', {
    method: 'POST', body: { code, deviceName: cleanName(deviceName), kind: KIND },
  });
  adopt(base, r);
}

export async function makePairCode(): Promise<{ code: string; expiresAt: number; qr: string }> {
  const r = await call<{ code: string; expiresAt: number }>('/v1/pair', { method: 'POST' });
  const base = Storage.getItemSync(K.url) ?? '';
  return { ...r, qr: `stash://pair?u=${encodeURIComponent(base)}&c=${r.code}` };
}

export async function listDevices(): Promise<{ id: string; name: string; kind: string; lastSeen: number; current: boolean }[]> {
  const r = await call<{ devices: { id: string; name: string; kind: string; lastSeen: number; current: boolean }[] }>('/v1/devices');
  return r.devices.map(({ id, name, kind, lastSeen, current }) => ({ id, name, kind, lastSeen, current }));
}

/** The name given to this device in Devices, if any (Pairing.tsx's deviceName falls back to the system's). */
export const savedName = () => Storage.getItemSync(K.name);

/** Renames this device: on the library when paired (the others see it on their next list), then here. */
export async function renameDevice(name: string): Promise<string> {
  const clean = cleanName(name);
  if (isPaired()) await call('/v1/devices/me', { method: 'PATCH', body: { name: clean } });
  Storage.setItemSync(K.name, clean);
  return clean;
}

export async function forgetDevice(id: string): Promise<void> {
  await call(`/v1/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (id === Storage.getItemSync(K.device)) forgetLocally();
}

/** Forgets this device: revokes its key on the Worker, then locally. Refused for the library's only device, which would lock it. */
export async function unpair(): Promise<void> {
  const me = Storage.getItemSync(K.device);
  try {
    if (me) await call(`/v1/devices/${encodeURIComponent(me)}`, { method: 'DELETE' });
  } catch (e) {
    // 401: already forgotten from another device; 404: gone. Anything else (offline, last device) stops here.
    if (!(e instanceof SyncError && (e.status === 401 || e.status === 404))) throw e;
  }
  forgetLocally();
}

// ── Media ────────────────────────────────────────────────────────────────

function mediaDir() {
  const dir = new Directory(Paths.document, 'media');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const filedListeners = new Set<(f: Filed[]) => void>();
/** Saves this device just filed into boards from Jev's marks, for the "Filed in X" snackbar or toast with Undo. */
export function onFiled(l: (f: Filed[]) => void) {
  filedListeners.add(l);
  return () => void filedListeners.delete(l);
}

/** Web and the desktop app: the page can fetch its own copies (data: URLs, stash-media://), so the bytes go up by fetch. */
async function uploadFetched(uri: string, url: string, auth: Record<string, string>, mime: string): Promise<'ok' | 'missing' | 'refused'> {
  // Windows' WebView2 serves custom schemes as http://<scheme>.localhost (desktop/src-tauri/src/lib.rs write_media).
  const local = /Windows/.test(navigator.userAgent) ? uri.replace(/^stash-media:\/\/localhost\//, 'http://stash-media.localhost/') : uri;
  let blob: Blob;
  try {
    const got = await fetch(local);
    if (!got.ok) return 'missing';
    blob = await got.blob();
  } catch {
    return 'missing';
  }
  let r: Response;
  try {
    r = await fetch(url, { method: 'PUT', headers: { ...auth, 'Content-Type': isMediaType(blob.type) ? blob.type : mime }, body: new Uint8Array(await blob.arrayBuffer()) });
  } catch {
    throw new SyncError(0, 'offline', "Can't reach the library");
  }
  if (r.status === 401 || r.status >= 500) throw new SyncError(r.status, 'upload', `Upload failed (${r.status})`);
  return r.status < 300 ? 'ok' : 'refused';
}

function deps(base: string, key: string): Deps {
  const auth = { Authorization: `Bearer ${key}` };
  return {
    db,
    api: (path, init) => call(path, init),
    newId,
    onChange: notify,
    fileSaves: () => pref('fileSaves'),
    onFiled: (f) => filedListeners.forEach((l) => l(f)),
    cursor: {
      get: (t) => Storage.getItemSync(cursorKey(t)),
      set: (t, c) => Storage.setItemSync(cursorKey(t), c),
    },
    media: {
      exists: (uri) => { try { return new File(uri).exists; } catch { return false; } },
      async upload(uri, id, mime) {
        if (Platform.OS === 'web') return uploadFetched(uri, `${base}${MEDIA}${id}`, auth, mime);
        const file = new File(uri);
        if (!file.exists) return 'missing';
        let r;
        try {
          r = await file.upload(`${base}${MEDIA}${id}`, { httpMethod: 'PUT', headers: { ...auth, 'Content-Type': isMediaType(file.type) ? file.type : mime } });
        } catch {
          throw new SyncError(0, 'offline', "Can't reach the library");
        }
        if (r.status === 401 || r.status >= 500) throw new SyncError(r.status, 'upload', `Upload failed (${r.status})`);
        return r.status < 300 ? 'ok' : 'refused';
      },
      async download(path) {
        // Named by the library's id, extensionless: the image and video decoders sniff the bytes.
        const dest = new File(mediaDir(), path.slice(MEDIA.length));
        try {
          return (await File.downloadFileAsync(`${base}${path}`, dest, { headers: auth, idempotent: true })).uri;
        } catch (e) {
          if (/\b404\b/.test(String(e))) throw new SyncError(404, 'not_found', 'No such file');
          throw e;
        }
      },
    },
  };
}

// ── Loop ─────────────────────────────────────────────────────────────────

let running: Promise<void> | null = null;
let again = false;
let downloading = false;
const gone = new Set<string>();

async function round() {
  const key = Storage.getItemSync(K.key);
  const base = Storage.getItemSync(K.url);
  if (!key || !base) return;
  const d = deps(base, key);
  try {
    const result = await syncOnce(d);
    Storage.setItemSync(K.last, String(Date.now()));
    error = null;
    failures = 0;
    emit();
    if (result.pushed || result.pulled || result.filed) {
      posthogLogger.info('sync completed', {
        sync_pushed: result.pushed,
        sync_pulled: result.pulled,
        sync_filed: result.filed,
        sync_device_kind: KIND,
      });
    }
  } catch (e) {
    if (snapshot.state === 'unpaired') return; // a 401 already forgot the key
    failures++;
    error = e instanceof SyncError ? e.message : 'Sync failed';
    posthogLogger.warn('sync failed', {
      sync_failure_code: e instanceof SyncError ? e.code : 'unknown',
      sync_failure_status: e instanceof SyncError ? e.status : 0,
      sync_failure_count: failures,
      sync_device_kind: KIND,
    });
    emit();
    return;
  }
  // Pictures from other devices fill in behind the grid; never awaited by the round. Web keeps library paths.
  if (Platform.OS !== 'web' && !downloading) {
    downloading = true;
    fetchMedia(d, gone).catch(() => {}).finally(() => { downloading = false; });
  }
}

/** Push dirty rows, upload local media, pull since our cursor. Resolves when done; failures show in usePairing().error. */
export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await round(); } while (again);
      // Shared boards sync with their own member keys, paired or not (shared.ts imports this file, hence the lazy import).
      await (await import('./shared')).syncShared().catch(() => {});
    } finally {
      running = null;
    }
  })();
  return running;
}

const hasDirty = () =>
  !!db.getFirstSync<{ d: number }>('SELECT EXISTS(SELECT 1 FROM items WHERE dirty = 1) OR EXISTS(SELECT 1 FROM boards WHERE dirty = 1) AS d')?.d;

/** A save from the last ten minutes that the library has yet to sort or scan. */
const sorting = () =>
  !!db.getFirstSync("SELECT 1 FROM items WHERE deleted IS NULL AND status = 'ready' AND created > ? AND (sorted = 0 OR scan = 'pending') LIMIT 1", Date.now() - 10 * 60_000);

let stopCurrent: (() => void) | null = null;

/** Syncs now, when the app comes to the foreground, every 60s while it's open (backing off when offline), and 2s after a local write. */
export function startSync(): () => void {
  stopCurrent?.();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const schedule = (ms: number) => { clearTimeout(timer); if (!stopped) timer = setTimeout(tick, ms); };
  let quick = 0;
  const tick = async () => {
    if (AppState.currentState === 'background') return; // the 'active' listener restarts it
    await syncNow();
    // A save is sorted and scanned a few seconds after it syncs: look again soon, so its card can say so, then settle.
    quick = !failures && quick < 10 && sorting() ? quick + 1 : 0;
    schedule(failures ? backoff(failures) : quick ? 6_000 : 60_000);
  };
  const app = AppState.addEventListener('change', (s) => s === 'active' && schedule(0));
  // Pulled rows and downloads notify too; only a real local change is worth a round.
  const unwatch = onLocalWrite(() => { if (hasDirty()) schedule(2_000); });
  schedule(0);
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    app.remove();
    unwatch();
    if (stopCurrent === stop) stopCurrent = null;
  };
  stopCurrent = stop;
  return stop;
}

// Web shows synced pictures without downloading them: fetch once with the device key (in a
// header, never in the URL) and keep a blob URL, which also satisfies the desktop's COEP.
const blobs = new Map<string, string | null>();
/** A displayable URL for `uri`. Web: `/v1/media/<id>` paths load in the background (null until then). */
export function syncedMedia(uri: string | null): string | null {
  if (!uri || Platform.OS !== 'web' || !uri.startsWith('/v1/media/')) return uri;
  if (blobs.has(uri)) return blobs.get(uri) ?? null;
  blobs.set(uri, null);
  syncedBlob(uri)
    .then((b) => { blobs.set(uri, URL.createObjectURL(b)); notify(); })
    .catch(() => blobs.delete(uri)); // retried on the next render
  return null;
}

/** The bytes at a `/v1/media/<id>` path. */
export async function syncedBlob(uri: string, signal?: AbortSignal): Promise<Blob> {
  const key = Storage.getItemSync(K.key);
  const base = Storage.getItemSync(K.url);
  if (!key || !base) throw new Error('not paired');
  const r = await fetch(base + uri, { headers: { Authorization: `Bearer ${key}` }, signal });
  if (!r.ok) throw new Error(`media ${r.status}`);
  return r.blob();
}
