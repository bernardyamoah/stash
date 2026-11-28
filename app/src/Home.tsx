// A02 Home: wordmark and count, type filter chips, 2-column masonry, bottom nav + FAB.
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FILTERS } from './classify';
import { type Item, allItems, subscribe, updateItem } from './db';
import { fill } from './save';
import { Card, estimateHeight } from './ui/Card';
import { IlloHome } from './ui/Illo';
import { Press } from './ui/Press';
import { ease, radius, t, type as ty, useColors } from './theme';

const MARGIN = 12;
const GUTTER = 8;
function useItems() {
  const [items, setItems] = useState<Item[]>(allItems);
  useEffect(() => {
    const reload = () => setItems(allItems());
    const off = subscribe(reload);
    const app = AppState.addEventListener('change', (s) => s === 'active' && reload());
    return () => { off(); app.remove(); };
  }, []);
  return items;
}

export function Home() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const items = useItems();
  const [filter, setFilter] = useState(0);
  const navHeight = 0; // the tab bar sits below this screen

  const shown = useMemo(() => {
    const types = FILTERS[filter].types;
    return types ? items.filter((i) => types.includes(i.type)) : items;
  }, [items, filter]);

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View style={styles.topBar}>
        <Text style={[ty.wordmark, { color: c.textPrimary }]}>Stash</Text>
        {items.length ? <Text style={[ty.label, { color: c.textSecondary, fontVariant: ['tabular-nums'] }]}>{items.length.toLocaleString()} saved</Text> : null}
      </View>

      {items.length === 0 ? (
        <Empty bottom={navHeight} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.filters}>
            {FILTERS.map((f, i) => (
              <Chip key={f.label} label={f.label} selected={i === filter} onPress={() => setFilter(i)} />
            ))}
          </ScrollView>
          <View style={{ flex: 1 }}>
            {/* Filter change: old grid fades out 120ms while the new one fades in 180ms from 60ms.
                A fresh grid starts at the top; nothing reflows or staggers (motion-spec 2.5). */}
            <LayoutAnimationConfig skipEntering>
              <Animated.View
                key={filter}
                style={StyleSheet.absoluteFill}
                entering={FadeIn.duration(180).delay(60).easing(ease.out).reduceMotion(ReduceMotion.Never)}
                exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.Never)}
              >
                <Grid items={shown} width={width} bottom={navHeight + 88} />
              </Animated.View>
            </LayoutAnimationConfig>
          </View>
        </>
      )}

      {items.length ? (
        // shortcut: the Add sheet (A11) is M2, so the FAB only gives press feedback for now.
        <Press accessibilityLabel="Add" outerStyle={[styles.fab, { bottom: navHeight + 31 }]} style={[styles.fabFace, { backgroundColor: c.accent, boxShadow: `0 6px 16px ${c.accent}40` }]}>
          <Plus size={24} color="#FFFFFF" strokeWidth={1.75} />
        </Press>
      ) : null}
    </View>
  );
}

// shortcut: plain two-column ScrollView, no virtualization; move to FlashList masonry past a few hundred saves.
function Grid({ items, width, bottom }: { items: Item[]; width: number; bottom: number }) {
  const c = useColors();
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

  if (!items.length) {
    return <Text style={[ty.body, { color: c.textSecondary, textAlign: 'center', marginTop: 48 }]}>Nothing here yet</Text>;
  }
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.grid, { paddingBottom: bottom }]}>
      {columns.map((col, k) => (
        <View key={k} style={{ width: colW, gap: GUTTER }}>
          {col.map((it) => <Card key={it.id} item={it} width={colW} onRetry={retry} onPress={open} />)}
        </View>
      ))}
    </ScrollView>
  );
}

const open = (item: Item) => router.push(`/item/${item.id}`);

const retry = (item: Item) => {
  updateItem(item.id, { status: 'processing' });
  fill(item);
};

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

function Empty({ bottom }: { bottom: number }) {
  const c = useColors();
  return (
    // shortcut: no first-run rise yet (motion-spec 2.7 wants it once ever, which needs a stored flag).
    <View style={[styles.empty, { paddingBottom: bottom }]}>
      <IlloHome />
      <Text style={{ fontFamily: ty.body.fontFamily, fontSize: 17, lineHeight: 24, letterSpacing: -0.17, color: c.textPrimary, textAlign: 'center', maxWidth: 300 }}>
        Share or copy something worth keeping. It lands here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filters: { paddingVertical: 8, paddingHorizontal: MARGIN, gap: 8 },
  chip: { minHeight: 32, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', gap: GUTTER, paddingHorizontal: MARGIN, paddingTop: 4 },
  fab: { position: 'absolute', right: 16 },
  fabFace: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 24 },
});
