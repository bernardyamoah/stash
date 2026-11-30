// Shows What's new once after an update: the last version whose notes were seen is kept on the device.
// A new install with an empty library skips it (nothing has changed for them); a library that already
// has saves, from before this existed, sees the current notes once.
import { Storage } from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { libraryCounts } from '../settings/prefs';
import { compareVersions } from '../update/release';
import { RELEASES, type Release } from './notes';

const KEY = 'whatsNewSeen';
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
const read = () => Storage.getItemSync(KEY);

/** The notes for this build: the newest release at or below it. */
export const releaseFor = (installed: string): Release | null =>
  RELEASES.find((r) => compareVersions(r.version, installed) <= 0) ?? null;

/** The notes to show now, or null once they've been seen (or there are none for this build). */
export function useUnseen(installed: string): Release | null {
  let seen = useSyncExternalStore(subscribe, read);
  if (seen === null) {
    seen = libraryCounts().items ? '0.0.0' : installed;
    Storage.setItemSync(KEY, seen);
  }
  const release = releaseFor(installed);
  return release && compareVersions(release.version, seen) > 0 ? release : null;
}

export function markSeen(version: string) {
  const seen = read();
  if (seen && compareVersions(seen, version) >= 0) return;
  Storage.setItemSync(KEY, version);
  listeners.forEach((l) => l());
}
