// A09 Search focused and A09b results: field, Type / Source / Board filter chips, recent
// searches and your tags, then results in the masonry grid. No results is A15.
import { useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowUpLeft, Check, ChevronDown, History, Search as SearchIcon, X } from 'lucide-react-native';
import { useCallback, useDeferredValue, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Item, allItems } from '../../db';
import {
  type FilterKey, type Filters, type Option, addRecent, filterOptions, find, recentSearches, topTags, useLibraryVersion,
} from '../../find/query';
import { ease, font, radius, t, type as ty, useColors } from '../../theme';
import { Grid, MARGIN, openItem } from '../../ui/Grid';
import { EmptyState } from '../../ui/Illo';
import { Press } from '../../ui/Press';
import { Sheet } from '../../ui/Sheet';

const CHIPS: { key: FilterKey; label: string; any: string }[] = [
  { key: 'type', label: 'Type', any: 'Any type' },
  { key: 'source', label: 'Source', any: 'Any source' },
  { key: 'board', label: 'Board', any: 'Any board' },
];

export default function SearchScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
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

  // Focus on open, but not when coming back to results from an item.
  useFocusEffect(useCallback(() => { if (!q) input.current?.focus(); }, [q]));

  const remember = (s: string) => { addRecent(s); setRecent(recentSearches()); };
  const run = (s: string) => { setQ(s); remember(s); Keyboard.dismiss(); };
  const open = (item: Item) => { remember(q); openItem(item); };
  const label = (k: FilterKey) => options[k].find((o) => o.value === filters[k])?.label;

  const board = label('board');
  const count = results ? `${results.length.toLocaleString()} ${board ? `in ${board}` : results.length === 1 ? 'result' : 'results'}` : '';
  const filtered = !!(filters.type || filters.source || filters.board);

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View style={styles.wrap}>
        <View style={[styles.field, focused ? { backgroundColor: c.surface, borderColor: c.textPrimary } : { backgroundColor: c.sunken, borderColor: 'transparent' }]}>
          <SearchIcon size={18} color={c.textPrimary} strokeWidth={1.75} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={setQ}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => remember(q)}
            placeholder="Search titles, notes, tags, links"
            placeholderTextColor={c.textSecondary}
            cursorColor={c.accent}
            selectionColor={c.accentSoft}
            selectionHandleColor={c.accent}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search"
            style={[ty.body, styles.input, { color: c.textPrimary }]}
          />
          {q ? (
            <Press onPress={() => { setQ(''); input.current?.focus(); }} accessibilityLabel="Clear search" hitSlop={7} style={styles.clear}>
              <X size={18} color={c.textSecondary} strokeWidth={1.75} />
            </Press>
          ) : null}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={styles.filters}>
        {CHIPS.map((f) => (
          <FilterChip key={f.key} label={label(f.key) ?? f.label} selected={!!filters[f.key]} onPress={() => { Keyboard.dismiss(); setPicking(f.key); }} />
        ))}
      </ScrollView>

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
              {results.length ? (
                <Grid items={results} onPress={open} header={<Text style={[ty.label, styles.count, { color: c.textSecondary }]}>{count}</Text>} />
              ) : (
                <View style={styles.none}>
                  <EmptyState
                    kind="search"
                    line={query.trim() ? `Nothing matches “${query.trim()}”.` : 'Nothing matches these filters.'}
                    action={filtered ? { label: 'Clear filters', onPress: () => setFilters({}) } : undefined}
                  />
                </View>
              )}
            </Animated.View>
          </LayoutAnimationConfig>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.body}>
            {recent.length ? (
              <View style={styles.section}>
                <Text style={[ty.labelStrong, { color: c.textSecondary }]}>Recent</Text>
                <View>
                  {recent.map((r) => (
                    <View key={r} style={styles.recent}>
                      <Press onPress={() => run(r)} hitSlop={{ top: 4, bottom: 4 }} outerStyle={{ flex: 1 }} style={styles.recentMain}>
                        <History size={18} color={c.textSecondary} strokeWidth={1.75} />
                        <Text numberOfLines={1} style={[ty.body, { flex: 1, color: c.textPrimary }]}>{r}</Text>
                      </Press>
                      <Press onPress={() => { setQ(r); input.current?.focus(); }} accessibilityLabel={`Edit “${r}”`} hitSlop={4} style={styles.fill}>
                        <ArrowUpLeft size={16} color={c.textTertiary} strokeWidth={1.75} />
                      </Press>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {tags.length ? (
              <View style={styles.section}>
                <Text style={[ty.labelStrong, { color: c.textSecondary }]}>Your tags</Text>
                <View style={styles.tags}>
                  {tags.map((tag) => (
                    <Press key={tag} onPress={() => run(`#${tag}`)} hitSlop={9} style={[styles.tag, { borderColor: c.border }]}>
                      <Text style={[styles.chipText, { color: c.textPrimary }]}>#{tag}</Text>
                    </Press>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>

      {CHIPS.map((f) => (
        <OptionsSheet
          key={f.key}
          visible={picking === f.key}
          title={f.label}
          any={f.any}
          options={options[f.key]}
          value={filters[f.key]}
          onPick={(v) => { setFilters((cur) => ({ ...cur, [f.key]: v })); setPicking(null); }}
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
  wrap: { paddingVertical: 8, paddingHorizontal: MARGIN },
  field: {
    height: 48, borderRadius: radius.input, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center',
    gap: 10, paddingLeft: 14, paddingRight: 6,
  },
  input: { flex: 1, paddingVertical: 0, height: 46 },
  clear: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  filters: { paddingHorizontal: MARGIN, paddingBottom: 8, gap: 8 },
  chip: {
    height: 32, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    gap: 4, paddingLeft: 12, paddingRight: 10,
  },
  chipText: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  count: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 10, fontVariant: ['tabular-nums'] },
  none: { paddingTop: 48 },
  body: { paddingVertical: 12, paddingHorizontal: 16, gap: 28 },
  section: { gap: 12 },
  recent: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  recentMain: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  fill: { width: 40, height: 40, alignItems: 'flex-end', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 12 },
  tag: { height: 30, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 12, justifyContent: 'center' },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
