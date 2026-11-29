// Search (A09): recent searches in kv-store, the Type / Source / Board filters, and results.
import { Storage } from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';
import { FILTERS } from '../classify';
import { type Item, allBoards, allItems, boardItems, searchItems, subscribe } from '../db';
import { describeSource } from '../sources';

const RECENT = 'recentSearches';

export const recentSearches = (): string[] => JSON.parse(Storage.getItemSync(RECENT) ?? '[]');

export function addRecent(q: string) {
  const s = q.trim();
  if (!s) return;
  const rest = recentSearches().filter((r) => r.toLowerCase() !== s.toLowerCase());
  Storage.setItemSync(RECENT, JSON.stringify([s, ...rest].slice(0, 8)));
}

/** type: a FILTERS label; source: a source label; board: a board id. */
export type Filters = { type?: string; source?: string; board?: string };
export type FilterKey = keyof Filters;

export const sourceLabel = (i: Item) => describeSource(i.source, i.type).label;

/** null when there's nothing to search for (A09 shows recents instead). */
export function find(q: string, f: Filters): Item[] | null {
  const text = q.trim();
  if (!text && !f.type && !f.source && !f.board) return null;
  // "#tag" searches tags only (the "Your tags" chips and typed tags).
  const tag = text.startsWith('#') ? text.slice(1).toLowerCase() : null;
  let items = tag !== null ? allItems().filter((i) => i.tags.some((t) => t.startsWith(tag))) : text ? searchItems(text) : allItems();
  const types = FILTERS.find((x) => x.label === f.type)?.types;
  if (types) items = items.filter((i) => types.includes(i.type));
  if (f.source) items = items.filter((i) => sourceLabel(i) === f.source);
  if (f.board) {
    const ids = new Set(boardItems(f.board).map((i) => i.id));
    items = items.filter((i) => ids.has(i.id));
  }
  return items;
}

export type Option = { value: string; label: string };

/** What each filter sheet offers: only values the library has. */
export function filterOptions(items: Item[]): Record<FilterKey, Option[]> {
  return {
    type: FILTERS.filter((x) => x.types?.some((t) => items.some((i) => i.type === t))).map((x) => ({ value: x.label, label: x.label })),
    source: [...new Set(items.map(sourceLabel))].sort().map((s) => ({ value: s, label: s })),
    board: allBoards().map((b) => ({ value: b.id, label: b.name })),
  };
}

/** Most-used tags first. */
export function topTags(items: Item[], n = 12): string[] {
  const count = new Map<string, number>();
  for (const i of items) for (const t of i.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([t]) => t);
}

/** Bumps on every library change, so memoised reads refresh. */
export function useLibraryVersion() {
  const [v, setV] = useState(0);
  useEffect(() => subscribe(() => setV((x) => x + 1)), []);
  return v;
}
