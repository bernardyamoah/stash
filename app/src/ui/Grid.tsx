// The 2-column masonry used by Home, board detail, search results and Trash
// (DESIGN.md: 8px gutters, 12px side margins, natural aspect ratios).
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, type ReactElement } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { type Item, updateItem } from '../db';
import { fill } from '../save';
import { Card } from './Card';

export const MARGIN = 12;
export const GUTTER = 8;
const HALF = GUTTER / 2; // each cell pads half a gutter; the list pads the rest of the side margin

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

const keyOf = (item: Item) => item.id;

export function Grid({ items, bottom = 24, header, empty, onPress = openItem, onLongPress, wrap }: Props) {
  const { width } = useWindowDimensions();
  const colW = (width - MARGIN * 2 - GUTTER) / 2;
  const renderItem = useCallback(({ item }: { item: Item }) => {
    const card = <Card item={item} width={colW} onRetry={retryItem} onPress={onPress} onLongPress={onLongPress} />;
    return <View style={styles.cell}>{wrap ? wrap(item, card) : card}</View>;
  }, [colW, onPress, onLongPress, wrap]);

  return (
    <FlashList
      data={items}
      masonry
      numColumns={2}
      keyExtractor={keyOf}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={styles.header}
      ListEmptyComponent={empty}
      ListEmptyComponentStyle={styles.empty}
      // A new save lands in view at the top instead of the list holding its place below it.
      maintainVisibleContentPosition={{ disabled: true }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingTop: 4, paddingHorizontal: MARGIN - HALF, paddingBottom: bottom }}
    />
  );
}

const styles = StyleSheet.create({
  cell: { paddingHorizontal: HALF, paddingBottom: GUTTER },
  // Header and empty state keep the full width and sit flush on top, as they did above the old grid.
  header: { marginHorizontal: HALF - MARGIN, marginTop: -4, paddingBottom: 4 },
  empty: { marginHorizontal: HALF - MARGIN, marginTop: -4 },
});
