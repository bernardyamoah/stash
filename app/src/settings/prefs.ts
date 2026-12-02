// First-run flag, the Saving switches, library counts and storage used, for Settings (A14) and onboarding (A13).
import { Paths } from 'expo-file-system';
import { Storage } from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { posthog } from '../analytics/posthog';
import { db } from '../db';

export const onboarded = () => Storage.getItemSync('onboarded') === '1';
export const setOnboarded = () => Storage.setItemSync('onboarded', '1');

/** Settings > Saving, all on by default. offerClipboard: Home's clipboard row. sortSaves: type and tags on save.
 *  fileSaves: a save Jev marks for a board gets filed there when it syncs back (sync/engine.ts fileMarked).
 *  shareUsage: anonymous usage and crash reports to PostHog (analytics/posthog.ts); the switch only shows in builds that have it. */
export type Pref = 'offerClipboard' | 'sortSaves' | 'fileSaves' | 'shareUsage';
const listeners = new Set<() => void>();
export const pref = (key: Pref) => Storage.getItemSync(`pref.${key}`) !== '0';
export function setPref(key: Pref, on: boolean) {
  Storage.setItemSync(`pref.${key}`, on ? '1' : '0');
  listeners.forEach((l) => l());
}
/** Settings > Share anonymous usage. Off drops events, crash reports and logs; PostHog remembers the choice itself.
 *  (analytics/posthog.ts must not import this file or the database: the web build loads it before SQLite's worker is ready.) */
export function setUsageSharing(on: boolean) {
  setPref('shareUsage', on);
  void (on ? posthog?.optIn() : posthog?.optOut());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const usePref = (key: Pref) => useSyncExternalStore(subscribe, () => pref(key));

export const libraryCounts = () =>
  db.getFirstSync<{ items: number; boards: number }>(
    'SELECT (SELECT COUNT(*) FROM items WHERE deleted IS NULL) AS items, (SELECT COUNT(*) FROM boards WHERE deleted IS NULL) AS boards',
  ) ?? { items: 0, boards: 0 };

/** Everything Stash keeps on the phone: saved media, the library database and settings. */
export const storageUsed = () => Paths.document.size ?? 0;

/** Decimal units, as Android's own storage screen shows them. */
export function formatBytes(n: number) {
  if (n < 1e6) return `${Math.max(1, Math.round(n / 1e3))} KB`;
  if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
  return `${(n / 1e9).toFixed(1)} GB`;
}
