// A12 multi-select. One store shared by the grids (Home, a board, search results), their cards and
// the action bar, so a toggle re-renders only the cards whose state changed. Motion: motion-spec 2.4.
import { Check } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactElement } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, LayoutAnimationConfig, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import StashShare from '../../modules/stash-share';
import type { Item } from '../db';
import { sheetStore } from '../ui/Sheet';
import { cssEase, ease, radius, spring, t, type as ty, useColors } from '../theme';

let ids: ReadonlySet<string> = new Set();
let active = false;
let session = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export const selection = {
  get active() { return active; },
  get ids() { return [...ids]; },
  start(id: string) {
    ids = new Set([id]);
    active = true;
    session++;
    emit();
  },
  toggle(id: string) {
    // Unticking the last card leaves selection mode; the ids stay so everything fades out as it was.
    if (ids.size === 1 && ids.has(id)) return selection.end();
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    ids = next;
    emit();
  },
  set(list: string[]) {
    ids = new Set(list);
    emit();
  },
  end() {
    if (!active) return;
    active = false;
    emit();
  },
};

export const useSelecting = () => useSyncExternalStore(subscribe, () => active);

/**
 * A12 on any grid: long-press starts selecting, a tap toggles while it lasts, otherwise `open`.
 * Back ends it, and so does leaving the screen, unless an in-app sheet (the board picker) opened over it.
 */
export function useSelectableGrid(open: (item: Item) => void) {
  const selecting = useSelecting();
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (selection.end(), true));
    return () => sub.remove();
  }, [selecting]);
  useFocusEffect(useCallback(() => () => { if (!sheetStore.get()) selection.end(); }, []));
  // Stable, so a toggle re-renders only the cards it touches, never the grid.
  return useMemo(() => ({
    onPress: (item: Item) => (active ? selection.toggle(item.id) : openRef.current(item)),
    onLongPress: (item: Item) => {
      if (active) return selection.toggle(item.id);
      if (item.status !== 'ready') return;
      StashShare.haptic('long-press'); // lands with the ring
      selection.start(item.id);
    },
    wrap: (item: Item, card: ReactElement) => <Selectable item={item}>{card}</Selectable>,
  }), []);
}

/** Select all on whatever the grid shows. */
export const selectAll = (items: Item[]) => selection.set(items.filter((i) => i.status === 'ready').map((i) => i.id));
const useSelected = (id: string) => useSyncExternalStore(subscribe, () => ids.has(id));
const useCount = () => useSyncExternalStore(subscribe, () => ids.size);
const useSession = () => useSyncExternalStore(subscribe, () => session);

// Everything leaves at once over 160ms ease-out (2.4 Exit).
const leave = FadeOut.duration(160).easing(ease.out).reduceMotion(ReduceMotion.Never);
const ringIn = FadeIn.duration(120).easing(ease.out).reduceMotion(ReduceMotion.Never);
const circleIn = FadeIn.duration(t.micro).delay(40).reduceMotion(ReduceMotion.Never);

type El = { children: ArrayLike<El>; offsetTop: number; offsetHeight: number };

/** Grid `wrap`: draws the selection ring and check badge on the card's content block. */
export function Selectable({ item, children }: { item: Item; children: ReactElement }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const selecting = useSelecting();
  const on = useSelected(item.id);
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);

  const measure = useCallback(() => {
    // Card.tsx renders [block, caption], or [meta, block] for notes; the ring sits on the block only.
    // shortcut: reads Card's view tree; give Card a `selected` prop if its structure changes.
    let root = (ref.current as unknown as El | null)?.children[0];
    while (root && root.children.length === 1) root = root.children[0]; // the crossfade wrapper
    const block = root?.children[item.type === 'note' ? 1 : 0];
    const whole = (ref.current as unknown as El | null)?.offsetHeight ?? 0;
    setBox(block && block.offsetHeight > 0 ? { top: block.offsetTop, height: block.offsetHeight } : { top: 0, height: whole });
  }, [item.id, item.type]); // the id too: the grid recycles a cell for another item

  useLayoutEffect(() => {
    if (selecting) measure();
  }, [selecting, measure]);

  return (
    <View ref={ref} onLayout={selecting ? measure : undefined}>
      {children}
      {/* Processing and Failed cards take no taps (Card.tsx), so they can't be selected. */}
      {selecting && box && item.status === 'ready' ? <Overlay top={box.top} height={box.height} on={on} /> : null}
    </View>
  );
}

function Overlay({ top, height, on }: { top: number; height: number; on: boolean }) {
  const c = useColors();
  const held = useRef(on); // the long-pressed card: its ring lands with the haptic; the rest get empty circles at 40ms
  return (
    <Animated.View pointerEvents="none" entering={held.current ? ringIn : circleIn} exiting={leave} style={[styles.overlay, { top, height }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius.card, borderWidth: 2, borderColor: c.accent, opacity: on ? 1 : 0,
            transitionProperty: 'opacity', transitionDuration: 120, transitionTimingFunction: cssEase.out,
          },
        ]}
      />
      <Badge on={on} />
    </Animated.View>
  );
}

/** Empty circle to check: the contextual icon swap on spring-snap (scale 0.9 to 1 and opacity; no blur on Android). */
function Badge({ on }: { on: boolean }) {
  const c = useColors();
  const reduced = useReducedMotion(); // reduced motion: opacity only
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withSpring(on ? 1 : 0, { ...spring.snap, reduceMotion: ReduceMotion.Never }));
  }, [on]);
  const checked = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }] }));
  const empty = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ scale: reduced ? 1 : 1 - 0.1 * p.get() }] }));
  return (
    <View style={styles.badge}>
      <Animated.View style={[styles.dot, styles.empty, empty]} />
      <Animated.View style={[styles.dot, { backgroundColor: c.accent }, checked]}>
        <Check size={14} color="#FFFFFF" strokeWidth={1.75} />
      </Animated.View>
    </View>
  );
}

/** "3 selected": tabular figures; a changed digit rolls 6dp over 180ms, the others stay put.
 *  `big`: the large app bar's 28dp title, before the bar collapses. */
export function SelectedCount({ big = false }: { big?: boolean }) {
  const c = useColors();
  const n = useCount();
  const s = useSession();
  const selecting = useSelecting();
  const reduced = useReducedMotion();
  const cfg = { duration: 180, easing: ease.out, reduceMotion: ReduceMotion.Never };
  const dy = reduced ? 0 : 6;
  const rollIn = () => {
    'worklet';
    return { initialValues: { opacity: 0, transform: [{ translateY: dy }] }, animations: { opacity: withTiming(1, cfg), transform: [{ translateY: withTiming(0, cfg) }] } };
  };
  const rollOut = () => {
    'worklet';
    return { initialValues: { opacity: 1, transform: [{ translateY: 0 }] }, animations: { opacity: withTiming(0, cfg), transform: [{ translateY: withTiming(-dy, cfg) }] } };
  };
  const digits = String(n).split('');
  const style = [big ? ty.display : ty.title, { color: c.textPrimary, fontVariant: ['tabular-nums' as const] }];
  return (
    <View style={styles.count} accessibilityLabel={`${n} selected`} accessible>
      {/* Per session: the first count arrives with the bar's crossfade, and the last one never rolls out. */}
      <LayoutAnimationConfig key={s} skipEntering>
        {digits.map((d, i) => (
          <Animated.Text key={`${digits.length - i}:${d}`} entering={rollIn} exiting={selecting ? rollOut : undefined} style={style}>{d}</Animated.Text>
        ))}
      </LayoutAnimationConfig>
      <Text style={style}> selected</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, right: 0 },
  badge: { position: 'absolute', top: 8, right: 8, width: 22, height: 22 },
  dot: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 11, borderWidth: 1.5, borderColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
  empty: { backgroundColor: '#0D0D1233' },
  count: { flexDirection: 'row', alignItems: 'center' },
});
