// The 2-column masonry used by Home, board detail, search results and Trash
// (DESIGN.md: 8px gutters, 12px side margins, natural aspect ratios).
// With `animate`, cards that leave fade out over 150ms while their neighbours close the gap on
// spring-layout, and cards that arrive (Undo, Restore, a new save) scale 0.95 to 1 with opacity
// over 200ms ease-out (motion-spec 2.7, 3.6). Neighbours move as a FLIP (the frame jumps, a
// translate carries it), so only transform and opacity animate. Reduced motion: opacity only.
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useReducer, useRef, type ComponentProps, type ReactElement } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  LayoutAnimationConfig, ReduceMotion, useReducedMotion, withSpring, withTiming,
  type EntryExitAnimationFunction, type LayoutAnimationFunction, type ScrollHandlerProcessed,
} from 'react-native-reanimated';
import { type Item, updateItem } from '../db';
import { fill } from '../save';
import { ease, spring } from '../theme';
import { Card } from './Card';

export const MARGIN = 12;
export const GUTTER = 8;
const HALF = GUTTER / 2; // each cell pads half a gutter; the list pads the rest of the side margin
// Reanimated's wrapper, so a UI-thread scroll handler (useAppBarScroll) can drive the app bar.
const List = Animated.createAnimatedComponent(FlashList<Item>);

export const openItem = (item: Item) => router.push(`/item/${item.id}`);

export const retryItem = (item: Item) => {
  updateItem(item.id, { status: 'processing' });
  fill(item);
};

type Props = {
  items: Item[];
  bottom?: number;
  /** Content padding above the first row, e.g. useAppBarInset() under a floating app bar. */
  top?: number;
  /** From useAppBarScroll(). */
  onScroll?: ScrollHandlerProcessed<Record<string, unknown>>;
  header?: ReactElement; // scrolls with the grid (board title, results count…)
  empty?: ReactElement;
  onPress?: (item: Item) => void;
  onLongPress?: (item: Item) => void;
  /** Wraps each card, e.g. for multi-select rings; must not change the card's size. */
  wrap?: (item: Item, card: ReactElement) => ReactElement;
  /** Animate cards leaving and arriving when the set of items changes. */
  animate?: boolean;
};

const keyOf = (item: Item) => item.id;

type Motion = { layout?: LayoutAnimationFunction; entering?: EntryExitAnimationFunction; exiting: EntryExitAnimationFunction };
const GridMotion = createContext<Motion | null>(null);

/** FlashList's cell container (its ref and onLayout pass through), carrying the grid's motion. */
function Cell(props: ComponentProps<typeof Animated.View>) {
  const m = useContext(GridMotion);
  return <Animated.View {...props} layout={m?.layout} entering={m?.entering} exiting={m?.exiting} />;
}

const own = { reduceMotion: ReduceMotion.Never }; // reduced motion is handled here: opacity only

// A leaving card fades over 150ms; it is out of the layout at once, so the gap starts closing with it.
const exiting: EntryExitAnimationFunction = () => {
  'worklet';
  return { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, { duration: 150, easing: ease.out, ...own }) } };
};

/** Idle, a cell only carries `exiting` (a removal is always a real one). `layout` and `entering` ride
 *  only the render that adds or removes cards: on every pass FlashList's own re-layout fights them. */
function useMotion() {
  const reduced = useReducedMotion();
  return useMemo(() => {
    const idle: Motion = { exiting };
    const live: Motion = {
      exiting,
      // FLIP: the frame jumps to its new place and a translate carries it up the column on
      // spring-layout. Masonry can also move a card to the other column; sliding it across the
      // grid reads as noise, so that card fades in where it lands instead.
      layout: reduced ? undefined : (v) => {
        'worklet';
        const frame = { originX: v.targetOriginX, originY: v.targetOriginY, width: v.targetWidth, height: v.targetHeight };
        if (Math.abs(v.currentOriginX - v.targetOriginX) > 1) {
          return { initialValues: { ...frame, opacity: 0 }, animations: { opacity: withTiming(1, { duration: 200, easing: ease.out, ...own }) } };
        }
        return {
          initialValues: { ...frame, transform: [{ translateY: v.currentOriginY - v.targetOriginY }] },
          animations: { transform: [{ translateY: withSpring(0, { ...spring.layout, ...own }) }] },
        };
      },
      entering: () => {
        'worklet';
        const cfg = { duration: 200, easing: ease.out, ...own };
        return {
          initialValues: { opacity: 0, transform: [{ scale: reduced ? 1 : 0.95 }] },
          animations: { opacity: withTiming(1, cfg), transform: [{ scale: withTiming(1, cfg) }] },
        };
      },
    };
    return { idle, live };
  }, [reduced]);
}

export function Grid({ items, bottom = 24, top = 0, onScroll, header, empty, onPress = openItem, onLongPress, wrap, animate }: Props) {
  const { width } = useWindowDimensions();
  const colW = (width - MARGIN * 2 - GUTTER) / 2;
  const L = onScroll ? List : FlashList; // only screens that wire a scroll handler take the wrapper

  const list = useRef<FlashListRef<Item>>(null);
  const motion = useMotion();
  const seen = useRef<string | null>(null);
  const armedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [, settle] = useReducer((n: number) => n + 1, 0);
  if (animate) {
    // Must run before FlashList renders the new data, so it's in render: keys stay bound to their
    // items for this pass (no recycling), and the cells animate. The first set of items never does.
    const ids = items.map(keyOf).join(' ');
    if (seen.current !== null && seen.current !== ids) {
      list.current?.prepareForLayoutAnimationRender();
      armedAt.current = Date.now();
      clearTimeout(timer.current);
      timer.current = setTimeout(settle, 600); // covers the re-measure pass after an arrival
    }
    seen.current = ids;
  }
  const live = Date.now() - armedAt.current < 600;
  const renderItem = useCallback(({ item }: { item: Item }) => {
    const card = <Card item={item} width={colW} onRetry={retryItem} onPress={onPress} onLongPress={onLongPress} />;
    return <View style={styles.cell}>{wrap ? wrap(item, card) : card}</View>;
  }, [colW, onPress, onLongPress, wrap]);

  const grid = (
    <L
      ref={list as never}
      CellRendererComponent={animate ? Cell : undefined}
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
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingTop: top + 4, paddingHorizontal: MARGIN - HALF, paddingBottom: bottom }}
    />
  );
  // skipExiting: when the whole grid goes (screen pop, filter change), its cards don't each fade.
  return animate ? (
    <LayoutAnimationConfig skipExiting>
      <GridMotion.Provider value={live ? motion.live : motion.idle}>{grid}</GridMotion.Provider>
    </LayoutAnimationConfig>
  ) : grid;
}

const styles = StyleSheet.create({
  cell: { paddingHorizontal: HALF, paddingBottom: GUTTER },
  // Header and empty state keep the full width and sit flush on top, as they did above the old grid.
  header: { marginHorizontal: HALF - MARGIN, marginTop: -4, paddingBottom: 4 },
  empty: { marginHorizontal: HALF - MARGIN, marginTop: -4 },
});
