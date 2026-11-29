// What Settings and the dot on its tab (phone) or gear (Mac) read. Checks when the app starts and
// again when it's used after 6 hours; a failed check (offline, rate limit) tries again next time.
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { LATEST_URL, pickUpdate, type Update } from './release';

export type UpdateState = { update: Update | null; /** 0 to 1 while downloading. */ progress: number | null; installed: string; /** A check has come back, so no update means up to date. */ checked: boolean };

const EVERY = 6 * 3600_000;
let state: UpdateState = { update: null, progress: null, installed: Constants.expoConfig?.version ?? '0.0.0', checked: false };
let checkedAt = 0;
const listeners = new Set<() => void>();
const set = (next: Partial<UpdateState>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

export const useUpdate = () => useSyncExternalStore(subscribe, () => state);

/** Whole percents only: a download reports far more often than the row can show. */
export function setUpdateProgress(p: number | null) {
  const next = p === null ? null : Math.min(1, Math.floor(p * 100) / 100);
  if (next !== state.progress) set({ progress: next });
}

/** `asset` is this platform's installer in the release: Stash-android.apk or Stash-mac-arm64.dmg.
 *  The Mac passes the shell's own version: the web bundle's copy of app.json can be a stale build cache. */
export async function checkForUpdate(asset: string, installed = state.installed) {
  if (installed !== state.installed) set({ installed }); // Settings shows it even when offline
  if (Date.now() - checkedAt < EVERY || state.progress !== null) return;
  checkedAt = Date.now();
  try {
    const res = await fetch(LATEST_URL, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(String(res.status));
    set({ update: pickUpdate(await res.json(), asset, installed), checked: true });
  } catch {
    checkedAt = 0;
  }
}
