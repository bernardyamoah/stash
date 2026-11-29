// First-run flag, library counts and storage used, for Settings (A14) and onboarding (A13).
import { Paths } from 'expo-file-system';
import { Storage } from 'expo-sqlite/kv-store';
import { db } from '../db';

export const onboarded = () => Storage.getItemSync('onboarded') === '1';
export const setOnboarded = () => Storage.setItemSync('onboarded', '1');

export const libraryCounts = () =>
  db.getFirstSync<{ items: number; boards: number }>(
    'SELECT (SELECT COUNT(*) FROM items WHERE deleted IS NULL) AS items, (SELECT COUNT(*) FROM boards) AS boards',
  ) ?? { items: 0, boards: 0 };

/** Everything Stash keeps on the phone: saved media, the library database and settings. */
export const storageUsed = () => Paths.document.size ?? 0;

/** Decimal units, as Android's own storage screen shows them. */
export function formatBytes(n: number) {
  if (n < 1e6) return `${Math.max(1, Math.round(n / 1e3))} KB`;
  if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
  return `${(n / 1e9).toFixed(1)} GB`;
}

export const plural = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;
