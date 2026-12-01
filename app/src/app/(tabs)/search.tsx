// A09 Search and A09b results (mobile pass). At rest: a large "Search" title over the 56dp pill
// bar and the Type / Source / Board filter chips, then Recent rows and your tags. Tapping the bar
// opens the search view: a docked bar with a back arrow, the chips under it, and the results in
// the masonry grid with no count row. No results is A15.
import { useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowUpLeft, Check, ChevronDown, History, ListChecks, X } from 'lucide-react-native';
import { useCallback, useDeferredValue, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Item, allItems } from '../../db';
import { SelectedCount, selectAll, selection, useSelectableGrid, useSelecting } from '../../organise/selection';
import {
  type FilterKey, type Filters, type Option, addRecent, filterOptions, find, recentSearches, topTags, useLibraryVersion, useMeaning,
} from '../../find/query';
import { Closest, ClosestSkeleton } from '../../find/Closest';
import { ease, font, radius, t, type as ty, useColors } from '../../theme';
import { Grid, openItem } from '../../ui/Grid';
import { EmptyState } from '../../ui/Illo';
import { useDockInset } from '../../ui/BottomNav';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';
import { IconButton } from '../../ui/m3/IconButton';
import { ListRow, ListSubheader } from '../../ui/m3/List';
import { PillSearchBar } from '../../ui/m3/PillSearchBar';
import { Press } from '../../ui/Press';
import { Sheet } from '../../ui/Sheet';

const CHIPS: { key: FilterKey; label: string; any: string }[] = [
  { key: 'type', label: 'Type', any: 'Any type' },
  { key: 'source', label: 'Source', any: 'Any source' },
  { key: 'board', label: 'Board', any: 'Any board' },
];
const PLACEHOLDER = 'Search titles, notes, tags, links';
const BELOW = 64 + 40; // pill row + chips row under the large title

export default function SearchScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bar = useAppBarScroll();
  const top = useAppBarInset('large', BELOW);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [open, setOpen] = useState(false); // the search view, as opposed to the resting screen
  const [autoFocus, setAutoFocus] = useState(false);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [picking, setPicking] = useState<FilterKey | null>(null);
  const [recent, setRecent] = useState(recentSearches);
  const version = useLibraryVersion();
  const query = useDeferredValue(q);

  // Tabs stay mounted: re-read the whole library on writes only while Search shows.
  const live = useIsFocused() ? version : -1;
  const library = useMemo(() => allItems(), [live]);
  const options = useMemo(() => filterOptions(library), [library]);
  const tags = useMemo(() => topTags(library), [library]);
  const results = useMemo(() => find(query, filters), [query, filters, live]);
  const { ranked, loading: finding } = useMeaning(query, filters, results);

  const show = (focus: boolean) => { setAutoFocus(focus); setOpen(true); if (focus) input.current?.focus(); };
  const close = () => { Keyboard.dismiss(); setQ(''); setFilters({}); setOpen(false); bar.scrollY.set(0); };
  // Back closes the search view before it leaves the tab.
  useFocusEffect(useCallback(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (close(), true));
    return () => sub.remove();
  }, [open]));

  const remember = (s: string) => { addRecent(s); setRecent(recentSearches()); };
  const run = (s: string) => { show(false); setQ(s); remember(s); Keyboard.dismiss(); };
  const edit = (s: string) => { setQ(s); show(true); };
  const openResult = (item: Item) => { remember(q); openItem(item); };
  const sel = useSelectableGrid(openResult);
  const dockInset = useDockInset();
  const selecting = useSelecting();
  const label = (k: FilterKey) => options[k].find((o) => o.value === filters[k])?.label;
  const filtered = !!(filters.type || filters.source || filters.board);

  const chips = (style: object) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={[styles.filters, style]}>
      {CHIPS.map((f) => (
        <FilterChip key={f.key} label={label(f.key) ?? f.label} selected={!!filters[f.key]} onPress={() => { Keyboard.dismiss(); setPicking(f.key); }} />
      ))}
    </ScrollView>
  );

  const suggestions = (
    <>
      {recent.length ? (
        <>
          <ListSubheader title="Recent" />
          {recent.map((r) => (
            <ListRow
              key={r}
              icon={History}
              title={r}
              onPress={() => run(r)}
              trailing={<View style={styles.fill}><IconButton icon={ArrowUpLeft} label={`Edit “${r}”`} color={c.textTertiary} onPress={() => edit(r)} /></View>}
            />
          ))}
        </>
      ) : null}
      {tags.length ? (
        <>
          <ListSubheader title="Tags" />
          <View style={styles.tags}>
            {tags.map((tag) => (
              <Press key={tag} onPress={() => run(`#${tag}`)} hitSlop={9} style={[styles.tag, { borderColor: c.border }]}>
                <Text style={[styles.chipText, { color: c.textPrimary }]}>#{tag}</Text>
              </Press>
            ))}
          </View>
        </>
      ) : null}
    </>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      {open ? (
        <>
          <View style={{ paddingTop: insets.top }}>
            <View style={[styles.docked, { borderBottomColor: c.border }]}>
              <PillSearchBar
                inputRef={input}
                value={q}
                onChangeText={setQ}
                onSubmit={remember}
                onBack={close}
                onClear={() => { setQ(''); input.current?.focus(); }}
                autoFocus={autoFocus}
                placeholder={PLACEHOLDER}
                style={styles.dockedBar}
              />
            </View>
            {/* Chips sit out selection, dimmed and inert, as on Home (2.4). */}
            <View pointerEvents={selecting ? 'none' : 'auto'} style={{ opacity: selecting ? 0.38 : 1 }}>{chips(styles.filtersOpen)}</View>
            {selecting ? (
              // The contextual bar takes the docked search bar's place: close, count, select all.
              <Animated.View
                entering={FadeIn.duration(180).easing(ease.out).reduceMotion(ReduceMotion.Never)}
                exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.Never)}
                style={[styles.docked, styles.context, { top: insets.top, backgroundColor: c.bg, borderBottomColor: c.border }]}
              >
                <IconButton icon={X} label="Close" onPress={selection.end} />
                <View style={styles.grow}><SelectedCount /></View>
                <IconButton icon={ListChecks} label="Select all" onPress={() => results && selectAll(results)} />
              </Animated.View>
            ) : null}
          </View>
          <View style={{ flex: 1 }}>
            {results ? (
              // Filter change: old results fade out 120ms, new ones in 180ms from 60ms; typing doesn't animate (motion-spec 2.5).
              <LayoutAnimationConfig skipEntering skipExiting>
                <Animated.View
                  key={JSON.stringify(filters)}
                  style={StyleSheet.absoluteFill}
                  entering={FadeIn.duration(180).delay(60).easing(ease.out).reduceMotion(ReduceMotion.Never)}
                  exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.Never)}
                >
                  {ranked ? (
                    <Grid items={ranked.rest} bottom={dockInset} {...sel} header={<Closest items={ranked.closest} more={!!ranked.rest.length} onPress={openResult} />} />
                  ) : finding ? (
                    // Search B states: word matches show at once while three tiles hold Closest's place.
                    <Grid items={results} bottom={dockInset} {...sel} header={<ClosestSkeleton more={!!results.length} />} />
                  ) : results.length ? (
                    <Grid items={results} bottom={dockInset} {...sel} />
                  ) : (
                    <View style={styles.none}>
                      <EmptyState
                        kind="search"
                        line={query.trim() ? `Nothing close to “${query.trim()}”` : 'Nothing matches these filters.'}
                        action={filtered ? { label: 'Clear filters', onPress: () => setFilters({}) } : undefined}
                      />
                    </View>
                  )}
                </Animated.View>
              </LayoutAnimationConfig>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.body, { paddingBottom: dockInset }]}>{suggestions}</ScrollView>
            )}
          </View>
        </>
      ) : (
        <>
          <Animated.ScrollView onScroll={bar.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingTop: top + 4, paddingBottom: dockInset }]}>
            {suggestions}
          </Animated.ScrollView>
          <AppBar
            variant="large"
            title="Search"
            scrollY={bar.scrollY}
            below={
              <>
                {/* At rest the bar is a button (M3 search bar); the field itself lives in the search view. */}
                <Press onPress={() => show(true)} accessibilityRole="search" accessibilityLabel={PLACEHOLDER} outerStyle={styles.pillWrap}>
                  <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
                    <PillSearchBar value="" onChangeText={() => {}} placeholder={PLACEHOLDER} />
                  </View>
                </Press>
                {chips(styles.filtersRest)}
              </>
            }
          />
        </>
      )}

      {CHIPS.map((f) => (
        <OptionsSheet
          key={f.key}
          visible={picking === f.key}
          title={f.label}
          any={f.any}
          options={options[f.key]}
          value={filters[f.key]}
          onPick={(v) => { setFilters((cur) => ({ ...cur, [f.key]: v })); setPicking(null); if (v) show(false); }}
          onClose={() => setPicking(null)}
        />
      ))}
    </View>
  );
}

/** Same chip as Home's filters: fill and label colour change over 150ms, nothing else moves (motion-spec 2.5). */
function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  const colour = { transitionDuration: t.micro, transitionTimingFunction: 'ease' } as const;
  return (
    <Press onPress={onPress} hitSlop={8} accessibilityState={{ selected }}>
      <Animated.View
        style={[
          styles.chip,
          { backgroundColor: selected ? c.ink : 'transparent', borderColor: selected ? c.ink : c.border, transitionProperty: ['backgroundColor', 'borderColor'], ...colour },
        ]}
      >
        <Animated.Text numberOfLines={1} style={[styles.chipText, { maxWidth: 160, color: selected ? c.onInk : c.textPrimary, transitionProperty: 'color', ...colour }]}>
          {label}
        </Animated.Text>
        <ChevronDown size={14} color={selected ? c.onInk : c.textSecondary} strokeWidth={1.75} />
      </Animated.View>
    </Press>
  );
}

function OptionsSheet({ visible, title, any, options, value, onPick, onClose }: {
  visible: boolean; title: string; any: string; options: Option[]; value?: string;
  onPick: (value: string | undefined) => void; onClose: () => void;
}) {
  const c = useColors();
  const rows: { value?: string; label: string }[] = [{ label: any }, ...options];
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        {rows.map((o) => (
          <Press key={o.value ?? ''} onPress={() => onPick(o.value)} accessibilityState={{ selected: o.value === value }} style={styles.option}>
            <Text numberOfLines={1} style={[ty.body, { flex: 1, color: c.textPrimary }]}>{o.label}</Text>
            {o.value === value ? <Check size={20} color={c.textPrimary} strokeWidth={1.75} /> : null}
          </Press>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pillWrap: { paddingHorizontal: 16, paddingBottom: 8 },
  docked: { height: 72, justifyContent: 'center', borderBottomWidth: 1 },
  grow: { flex: 1 },
  context: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, gap: 4 },
  dockedBar: { backgroundColor: 'transparent', borderRadius: 0 },
  filters: { paddingHorizontal: 12, gap: 8 },
  filtersRest: { height: 40, paddingBottom: 8 },
  filtersOpen: { paddingTop: 12, paddingBottom: 4 },
  chip: {
    height: 32, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    gap: 4, paddingLeft: 12, paddingRight: 10,
  },
  chipText: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  none: { paddingTop: 48 },
  body: { paddingTop: 4, paddingBottom: 16 },
  fill: { marginRight: -12 }, // the 48dp target's icon lines up with the 16dp edge
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 12, paddingHorizontal: 16, paddingBottom: 16 },
  tag: { height: 30, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 12, justifyContent: 'center' },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
