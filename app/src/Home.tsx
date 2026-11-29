// A02 Home: wordmark and count, type filter chips, 2-column masonry, FAB (A11 Add).
// Long-press a card for multi-select (A12, motion-spec 2.4); the action bar sits in the nav.
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { AppState, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import StashShare from '../modules/stash-share';
import { FILTERS } from './classify';
import { type Item, allItems, subscribe } from './db';
import { AddSheet } from './organise/AddSheet';
import { purgeExpired } from './organise/data';
import { Fab } from './organise/Fab';
import { SelectedCount, Selectable, selection, useSelecting } from './organise/selection';
import { Grid, MARGIN, openItem } from './ui/Grid';
import { FirstRise, IlloHome } from './ui/Illo';
import { ClipboardRow, closeGap } from './capture/ClipboardRow';
import { Press } from './ui/Press';
import { IconButton } from './ui/TopBar';
import { cssEase, ease, radius, t, type as ty, useColors } from './theme';

function useItems() {
  const [items, setItems] = useState<Item[]>(allItems);
  useEffect(() => {
    const reload = () => setItems(allItems());
    const off = subscribe(reload);
    const app = AppState.addEventListener('change', (s) => s === 'active' && reload());
    purgeExpired();
    return () => { off(); app.remove(); };
  }, []);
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

export function Home() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const items = useItems();
  const selecting = useSelecting();
  const [filter, setFilter] = useState(0);
  const [adding, setAdding] = useState(false);

  const shown = useMemo(() => {
    const types = FILTERS[filter].types;
    return types ? items.filter((i) => types.includes(i.type)) : items;
  }, [items, filter]);

  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (selection.end(), true));
    return () => sub.remove();
  }, [selecting]);
  useFocusEffect(useCallback(() => () => selection.end(), []));

  // Top bar crossfades "Stash" to "1 selected" over 180ms ease-out; everything leaves in 160ms (2.4).
  const swap = (visible: boolean) => ({
    opacity: visible ? 1 : 0,
    transitionProperty: 'opacity' as const, transitionDuration: selecting ? 180 : 160, transitionTimingFunction: cssEase.out,
  });

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View style={styles.topBar}>
        <Animated.View pointerEvents={selecting ? 'none' : 'auto'} style={[styles.row, styles.plain, swap(!selecting)]}>
          <Text style={[ty.wordmark, { color: c.textPrimary }]}>Stash</Text>
          {items.length ? <Text style={[ty.label, { color: c.textSecondary, fontVariant: ['tabular-nums'] }]}>{items.length.toLocaleString()} saved</Text> : null}
        </Animated.View>
        <Animated.View
          pointerEvents={selecting ? 'auto' : 'none'}
          importantForAccessibility={selecting ? 'auto' : 'no-hide-descendants'}
          style={[StyleSheet.absoluteFill, styles.row, styles.select, swap(selecting)]}
        >
          <IconButton onPress={selection.end} label="Close"><X size={22} color={c.textPrimary} strokeWidth={1.75} /></IconButton>
          <View style={{ flex: 1 }}><SelectedCount /></View>
          <Press onPress={() => selection.set(shown.filter((i) => i.status === 'ready').map((i) => i.id))} hitSlop={12}>
            <Text style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 14, lineHeight: 17, color: c.textPrimary }}>Select all</Text>
          </Press>
        </Animated.View>
      </View>

      {items.length === 0 ? (
        <Empty />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.filters}>
            {FILTERS.map((f, i) => (
              <Chip key={f.label} label={f.label} selected={i === filter} onPress={() => setFilter(i)} />
            ))}
          </ScrollView>
          <ClipboardRow />
          <Animated.View layout={closeGap} style={{ flex: 1 }}>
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
                  bottom={88}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  wrap={wrap}
                  empty={<Text style={[ty.body, { color: c.textSecondary, textAlign: 'center', marginTop: 48 }]}>Nothing here yet</Text>}
                />
              </Animated.View>
            </LayoutAnimationConfig>
          </Animated.View>
        </>
      )}

      {items.length ? <Fab onPress={() => setAdding(true)} bottom={31} hidden={selecting} lift /> : null}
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

function Empty() {
  const c = useColors();
  return (
    <View style={styles.empty}>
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
  topBar: { height: 56 },
  row: { flexDirection: 'row', alignItems: 'center' },
  plain: { flex: 1, paddingHorizontal: 16, justifyContent: 'space-between' },
  select: { paddingLeft: 4, paddingRight: 16, gap: 4 },
  filters: { paddingVertical: 8, paddingHorizontal: MARGIN, gap: 8 },
  chip: { minHeight: 32, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 24 },
});
