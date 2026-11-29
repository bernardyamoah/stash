// The 2-column masonry used by Home, board detail and search results
// (DESIGN.md: 8px gutters, 12px side margins, natural aspect ratios).
import { router } from 'expo-router';
import { useMemo, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { type Item, updateItem } from '../db';
import { fill } from '../save';
import { Card, estimateHeight } from './Card';

export const MARGIN = 12;
export const GUTTER = 8;

export const openItem = (item: Item) => router.push(`/item/${item.id}`);

export const retryItem = (item: Item) => {
  updateItem(item.id, { status: 'processing' });
  fill(item);
};

type Props = {
  items: Item[];
  bottom?: number;
  header?: ReactElement; // scrolls with the grid (board title, results count…)
  empty?: ReactElement;
  onPress?: (item: Item) => void;
  onLongPress?: (item: Item) => void;
  /** Wraps each card, e.g. for multi-select rings; must not change the card's size. */
  wrap?: (item: Item, card: ReactElement) => ReactElement;
};

// shortcut: plain two-column ScrollView, no virtualization; move to FlashList masonry past a few hundred saves.
export function Grid({ items, bottom = 24, header, empty, onPress = openItem, onLongPress, wrap }: Props) {
  const { width } = useWindowDimensions();
  const colW = (width - MARGIN * 2 - GUTTER) / 2;
  const columns = useMemo(() => {
    const cols: [Item[], Item[]] = [[], []];
    const h = [0, 0];
    for (const it of items) {
      const k = h[0] <= h[1] ? 0 : 1;
      cols[k].push(it);
      h[k] += estimateHeight(it, colW) + GUTTER;
    }
    return cols;
  }, [items, colW]);

  return (
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: bottom }}>
      {header}
      {!items.length && empty ? empty : (
        <View style={styles.grid}>
          {columns.map((col, k) => (
            <View key={k} style={{ width: colW, gap: GUTTER }}>
              {col.map((it) => {
                const card = <Card key={it.id} item={it} width={colW} onRetry={retryItem} onPress={onPress} onLongPress={onLongPress} />;
                return wrap ? <View key={it.id}>{wrap(it, card)}</View> : card;
              })}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: GUTTER, paddingHorizontal: MARGIN, paddingTop: 4 },
});
