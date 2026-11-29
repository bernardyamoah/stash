// Android tab bar: stash.pen "Nav bar variants · phone", A · Floating dock. A white pill 12dp above the gesture
// inset holds the four peers (icons only; the active one widens to icon + label on a sunken pill), with a cobalt
// Add circle beside it. Content runs underneath, behind a fade. Multi-select crossfades the dock and Add into the
// ink SelectionBar pill in the same place (motion-spec 2.4). Tab switches don't animate (2.7).
import { House, LayoutGrid, Plus, Search, Settings } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Keyboard, StyleSheet, Text, View, useColorScheme, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn, LinearTransition, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Tabs } from 'expo-router';
import { AddSheet } from '../organise/AddSheet';
import { SelectionBar } from '../organise/SelectionBar';
import { useSelecting } from '../organise/selection';
import { cssEase, ease, font, useColors } from '../theme';
import { useUpdate } from '../update/store';
import { Press } from './Press';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export const DOCK = 64;
export const DOCK_GAP = 12; // above the gesture inset
const FADE = 136; // above the gesture inset; the pen's 160 includes it
export const DOCK_SHADOW = '0 10px 28px rgba(13,13,18,0.14)';

/** Bottom padding a tab screen's scroll content needs so its last row clears the dock. */
export const useDockInset = () => useSafeAreaInsets().bottom + DOCK_GAP + DOCK + 16;

// Add is per tab: one that adds something else (Boards: a new board) registers here; the rest open the Add sheet.
const adders: Record<string, () => void> = {};
export function useDockAdd(route: string, add: () => void) {
  const latest = useRef(add);
  latest.current = add;
  useEffect(() => {
    const run = () => latest.current();
    adders[route] = run;
    return () => { if (adders[route] === run) delete adders[route]; };
  }, [route]);
}

const ICONS = { index: House, boards: LayoutGrid, search: Search, settings: Settings } as const;

const TAB = 52; // an inactive tab, and the gap of 2 between tabs
const LABELLED = 120; // the active tab with its label: fits "Settings"
const ICON_ONLY = 64;
// Dock (6 + 6 padding, 2 border, 3 gaps) + 12 + Add 64, with 12 at each side.
const fits = (screen: number, active: number) => 14 + 6 + active + 3 * TAB + 12 + 64 + 24 <= screen;
// The pill slides and the tabs resize together: transform for the pill, a layout transition for the tabs.
const MOVE = { duration: 200, easing: ease.out };

export function BottomNav({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const selecting = useSelecting();
  const keyboard = useKeyboardShown();
  const [adding, setAdding] = useState(false);
  const route = state.routes[state.index].name;
  const update = useUpdate().update;
  const add = () => (adders[route] ?? (() => setAdding(true)))();
  // One width on every tab, so the dock never resizes; narrow phones keep the active tab to its icon.
  const { width } = useWindowDimensions();
  const labelled = fits(width, LABELLED);
  const active = labelled ? LABELLED : ICON_ONLY;
  const reduced = useReducedMotion();
  // Dark: the raised surface for the dock and the border tone for the pill; sunken on surface was invisible.
  const dark = useColorScheme() === 'dark';
  const x = useSharedValue(state.index * (TAB + 2));
  useEffect(() => {
    const to = state.index * (TAB + 2);
    x.set(reduced ? to : withTiming(to, { ...MOVE, reduceMotion: ReduceMotion.Never }));
  }, [state.index, reduced]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const resize = reduced ? undefined : LinearTransition.duration(MOVE.duration).easing(MOVE.easing).reduceMotion(ReduceMotion.Never);

  return (
    <>
    {/* Off while typing, at once: nothing animates on keyboard actions. */}
    <View pointerEvents="box-none" style={[styles.root, { height: FADE + insets.bottom, display: keyboard ? 'none' : 'flex' }]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
            <Stop offset="0.55" stopColor={c.bg} stopOpacity={0.95} />
            <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>

      <Animated.View
        pointerEvents={selecting ? 'none' : 'box-none'}
        importantForAccessibility={selecting ? 'no-hide-descendants' : 'auto'}
        style={[styles.row, {
          bottom: insets.bottom + DOCK_GAP, opacity: selecting ? 0 : 1,
          transitionProperty: 'opacity', transitionDuration: selecting ? 160 : 200, transitionTimingFunction: cssEase.out,
        }]}
      >
        <View style={[styles.dock, { backgroundColor: dark ? c.surfaceRaised : c.surface, borderColor: c.border }]}>
          <Animated.View pointerEvents="none" style={[styles.pill, { width: active, backgroundColor: dark ? c.border : c.sunken }, pill]} />
          {state.routes.map((r, i) => {
            const on = state.index === i;
            const Icon = ICONS[r.name as keyof typeof ICONS] ?? House;
            const label = descriptors[r.key].options.title ?? r.name;
            const go = () => {
              const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) navigateToTab(r.key);
            };
            return (
              <Animated.View key={r.key} layout={resize} style={{ width: on ? active : TAB, overflow: 'hidden' }}>
                <Press onPress={go} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={styles.tab}>
                  <Icon size={22} color={on ? c.textPrimary : c.textSecondary} strokeWidth={1.75} />
                  {/* A newer release waits in Settings (stash.pen A1). */}
                  {r.name === 'settings' && update && !on ? (
                    <View style={[styles.dot, { backgroundColor: c.accent, borderColor: dark ? c.surfaceRaised : c.surface }]} />
                  ) : null}
                  {on && labelled ? (
                    <Animated.Text
                      // The old label goes at once (fading, it spilled over the next icon as its tab shrank).
                      entering={reduced ? undefined : FadeIn.duration(150).delay(60).reduceMotion(ReduceMotion.Never)}
                      numberOfLines={1} style={[styles.label, { color: c.textPrimary }]}
                    >{label}</Animated.Text>
                  ) : null}
                </Press>
              </Animated.View>
            );
          })}
        </View>
        <Press onPress={add} accessibilityRole="button" accessibilityLabel={route === 'boards' ? 'New board' : 'Add'}
          style={[styles.add, { backgroundColor: c.accent }]}>
          <Plus size={24} color="#FFFFFF" strokeWidth={2} />
        </Press>
      </Animated.View>

      <View pointerEvents="box-none" style={[styles.row, { bottom: insets.bottom + DOCK_GAP }]}>
        <SelectionBar />
      </View>
    </View>
    {/* Outside the part that hides for the keyboard: its note composer is a Modal, and hiding it took the
        focus, so the keyboard closed as soon as it opened. */}
    <AddSheet visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => { up.remove(); down.remove(); };
  }, []);
  return shown;
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  row: { position: 'absolute', left: 0, right: 0, height: DOCK, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  dock: { height: DOCK, flexDirection: 'row', alignItems: 'center', gap: 2, padding: 6, borderRadius: 32, borderWidth: 1, boxShadow: DOCK_SHADOW },
  // Radii are exactly half the height: Android drew radius.pill (999) square once a fill toggled.
  tab: { height: TAB, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pill: { position: 'absolute', left: 6, top: 5, height: TAB, borderRadius: 26 },
  label: { fontFamily: font.w450, fontSize: 14, lineHeight: 18 },
  dot: { position: 'absolute', left: 30, top: 10, width: 13, height: 13, borderRadius: 6.5, borderWidth: 2 },
  add: { width: DOCK, height: DOCK, borderRadius: 32, alignItems: 'center', justifyContent: 'center', boxShadow: DOCK_SHADOW },
});
