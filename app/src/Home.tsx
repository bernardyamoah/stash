// A02 Home: large "Stash" bar that collapses to 64dp on scroll, type filter chips pinned under it,
// 2-column masonry, FAB (A11 Add). Long-press a card for multi-select (A12, motion-spec 2.4): the
// bar crossfades to the selection bar and the action bar sits in the nav.
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { ListChecks, X } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { AppState, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import StashShare from '../modules/stash-share';
import { FILTERS } from './classify';
import { type Item, allItems, subscribe } from './db';
import { AddSheet } from './organise/AddSheet';
import { purgeExpired } from './organise/data';
import { Fab } from './organise/Fab';
import { SelectedCount, Selectable, selection, useSelecting } from './organise/selection';
import { Grid, MARGIN, openItem } from './ui/Grid';
import { FirstRise, IlloHome } from './ui/Illo';
import { ClipboardRow } from './capture/ClipboardRow';
import { Press } from './ui/Press';
import { sheetStore } from './ui/Sheet';
import { AppBar, useAppBarInset, useAppBarScroll } from './ui/m3/AppBar';
import { IconButton } from './ui/m3/IconButton';
import { cssEase, ease, radius, spring, t, type as ty, useColors } from './theme';

function useItems() {
  const focused = useIsFocused();
  const [items, setItems] = useState<Item[]>(allItems);
  const live = useRef(focused);
  live.current = focused;
  const stale = useRef(false);
  useEffect(() => {
    // A change made elsewhere (a delete in item detail) lands once Home is back in view, so the
    // grid animates it where it can be seen.
    const reload = () => (live.current ? setItems(allItems()) : (stale.current = true));
    const off = subscribe(reload);
    const app = AppState.addEventListener('change', (s) => s === 'active' && reload());
    purgeExpired();
    return () => { off(); app.remove(); };
  }, []);
  useEffect(() => {
    if (focused && stale.current) { stale.current = false; setItems(allItems()); }
  }, [focused]);
  return items;
}

// Stable, so a toggle re-renders only the cards it touches, never the grid.
const onPress = (item: Item) => (selection.active ? selection.toggle(item.id) : openItem(item));
const onLongPress = (item: Item) => {
  if (selection.active) return selection.toggle(item.id);
  if (item.status !== 'ready') return;
  StashShare.haptic('long-press'); // lands with the ring
  selection.start(item.id);
};
const wrap = (item: Item, card: ReactElement) => <Selectable item={item}>{card}</Selectable>;
const CHIPS = 48; // the filter row pinned under the bar

export function Home() {
  const c = useColors();
  const items = useItems();
  const selecting = useSelecting();
  const [filter, setFilter] = useState(0);
  const [adding, setAdding] = useState(false);
  const bar = useAppBarScroll();
  const top = useAppBarInset('large', items.length ? CHIPS : 0);

  // The clipboard row comes and goes above the cards: hold them where they were, then close
  // (or open) the gap on spring-layout (motion-spec 2.7). Transform only.
  const [clipH, setClipH] = useState(0);
  const lastClip = useRef(0);
  const shift = useSharedValue(0);
  useLayoutEffect(() => {
    const d = clipH - lastClip.current;
    lastClip.current = clipH;
    if (d) shift.set(withSequence(withTiming(-d, { duration: 0 }), withSpring(0, spring.layout)));
  }, [clipH]);
  const gap = useAnimatedStyle(() => ({ transform: [{ translateY: shift.get() }] }));
  const ride = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.max(bar.scrollY.get(), 0) }] }));

  const shown = useMemo(() => {
    const types = FILTERS[filter].types;
    return types ? items.filter((i) => types.includes(i.type)) : items;
  }, [items, filter]);

  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (selection.end(), true));
    return () => sub.remove();
  }, [selecting]);
  // Leaving Home ends selecting, but an in-app sheet (the board picker, a route of its own) doesn't.
  useFocusEffect(useCallback(() => () => { if (!sheetStore.get()) selection.end(); }, []));

  const pick = (i: number) => {
    bar.scrollY.set(0); // the fresh grid starts at the top, so the bar reopens with it (2.5)
    setFilter(i);
  };

  // Chips sit out selection: dimmed and inert, on the bar's crossfade timing (2.4).
  const chips = (
    <Animated.View
      pointerEvents={selecting ? 'none' : 'auto'}
      style={{ opacity: selecting ? 0.38 : 1, transitionProperty: 'opacity', transitionDuration: selecting ? 180 : 160, transitionTimingFunction: cssEase.out }}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {FILTERS.map((f, i) => (
          <Chip key={f.label} label={f.label} selected={i === filter} onPress={() => pick(i)} />
        ))}
      </ScrollView>
    </Animated.View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      {items.length === 0 ? (
        <Empty top={top} />
      ) : (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, gap]}>
            {/* Filter change: old grid fades out 120ms while the new one fades in 180ms from 60ms.
                A fresh grid starts at the top; nothing reflows or staggers (motion-spec 2.5). */}
            <LayoutAnimationConfig skipEntering>
              <Animated.View
                key={filter}
                style={StyleSheet.absoluteFill}
                entering={FadeIn.duration(180).delay(60).easing(ease.out).reduceMotion(ReduceMotion.Never)}
                exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.Never)}
              >
                <Grid
                  items={shown}
                  top={top + clipH}
                  bottom={88}
                  animate
                  onScroll={bar.onScroll}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  wrap={wrap}
                  empty={<Text style={[ty.body, { color: c.textSecondary, textAlign: 'center', marginTop: 48 }]}>Nothing here yet</Text>}
                />
              </Animated.View>
            </LayoutAnimationConfig>
          </Animated.View>
          {/* Outside the keyed grid, so a filter change doesn't remount it and re-read the clipboard.
              It rides the scroll like the first row of the feed; the grid pads for it. */}
          <Animated.View pointerEvents="box-none" onLayout={(e) => setClipH(Math.round(e.nativeEvent.layout.height))} style={[styles.clip, { top }, ride]}>
            <ClipboardRow />
          </Animated.View>
        </>
      )}
      <AppBar
        variant="large"
        title="Stash"
        wordmark
        scrollY={bar.scrollY}
        below={items.length ? chips : undefined}
        context={{
          visible: selecting,
          leading: <IconButton icon={X} label="Close" onPress={selection.end} />,
          title: (big) => <SelectedCount big={big} />,
          actions: <IconButton icon={ListChecks} label="Select all" onPress={() => selection.set(shown.filter((i) => i.status === 'ready').map((i) => i.id))} />,
        }}
      />

      {items.length ? <Fab onPress={() => setAdding(true)} hidden={selecting} lift /> : null}
      <AddSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} hitSlop={8}>
      <Animated.View
        style={[
          styles.chip,
          {
            backgroundColor: selected ? c.ink : 'transparent',
            borderColor: selected ? c.ink : c.border,
            transitionProperty: ['backgroundColor', 'borderColor'],
            transitionDuration: t.micro,
            transitionTimingFunction: 'ease',
          },
        ]}
      >
        <Animated.Text
          style={{
            fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16,
            color: selected ? c.onInk : c.textPrimary,
            transitionProperty: 'color', transitionDuration: t.micro, transitionTimingFunction: 'ease',
          }}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Press>
  );
}

function Empty({ top }: { top: number }) {
  const c = useColors();
  return (
    <View style={[styles.empty, { paddingTop: top }]}>
      <ClipboardRow />
      <FirstRise id="home"><IlloHome /></FirstRise>
      <Text style={{ fontFamily: ty.body.fontFamily, fontSize: 17, lineHeight: 24, letterSpacing: -0.17, color: c.textPrimary, textAlign: 'center', maxWidth: 300 }}>
        Share or copy something worth keeping. It lands here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  clip: { position: 'absolute', left: 0, right: 0 },
  filters: { paddingVertical: 8, paddingHorizontal: MARGIN, gap: 8 },
  chip: { minHeight: 32, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 24 },
});
