// Ink snackbar (DESIGN.md "Snackbar and toast"; motion-spec 2.2). Call snack() from anywhere;
// <SnackHost /> sits once in the root layout. The FAB reads `fabLift` so the two move as one.
import { useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, makeMutable, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { radius, type as ty, useColors } from '../theme';
import { Press } from './Press';

export type Snack = { text: string; action?: { label: string; onPress: () => void }; undo?: () => void };

const NAV = 76; // the floating dock's top above the gesture inset (DOCK 64 + DOCK_GAP 12; importing it would cycle)
const IN = { duration: 400, easing: Easing.ease, reduceMotion: ReduceMotion.Never };
const OUT = { duration: 320, easing: Easing.ease, reduceMotion: ReduceMotion.Never };

/** How far the FAB rises while a snackbar shows (snackbar height + 8dp). */
export const fabLift = makeMutable(0);

let show: ((s: Snack) => void) | null = null;
export function snack(s: Snack) {
  show?.(s);
}

export function SnackHost() {
  const segments = useSegments();
  const overNav = segments[0] === '(tabs)';
  const [current, setCurrent] = useState<(Snack & { key: number }) | null>(null);
  useEffect(() => {
    show = (s) => setCurrent({ ...s, key: Date.now() });
    return () => { show = null; };
  }, []);
  // A second snackbar replaces the first in place (keyed remount).
  return current ? <Bar key={current.key} snack={current} overNav={overNav} onGone={() => setCurrent(null)} /> : null;
}

/** The snackbar's motion, shared with the share activity's (capture/ShareSnack): slides up, leaves
 *  after `ms` (paused while the app is in the background) or on a swipe down. Reduced motion fades in place. */
export function useSnackMotion(ms: number, onGone: () => void, onLeave?: () => void) {
  const reduced = useReducedMotion();
  const h = useSharedValue(64);
  const y = useSharedValue(1); // 0 shown, 1 hidden (fraction of its own height)
  const drag = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const left = useRef(ms);
  const started = useRef(0);
  const gone = useRef(false);

  const leave = () => {
    if (gone.current) return;
    gone.current = true;
    clearTimeout(timer.current);
    onLeave?.();
    y.set(withTiming(1, OUT, (f) => { 'worklet'; if (f) scheduleOnRN(onGone); }));
  };
  const resume = () => { if (gone.current) return; started.current = Date.now(); timer.current = setTimeout(leave, left.current); };
  const pause = () => { clearTimeout(timer.current); left.current -= Date.now() - started.current; };

  useEffect(() => {
    y.set(withTiming(0, IN));
    resume();
    const app = AppState.addEventListener('change', (st) => (st === 'active' ? resume() : pause()));
    return () => { clearTimeout(timer.current); app.remove(); };
  }, []);

  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onBegin: () => { 'worklet'; scheduleOnRN(pause); },
    onUpdate: (e) => { 'worklet'; drag.set(Math.max(0, e.translationY)); },
    onFinalize: (e) => {
      'worklet';
      // Leaves past half its height or on a short flick (0.11 dp/ms, Sonner's threshold).
      const vy = (e as unknown as { velocityY?: number }).velocityY ?? 0;
      if (drag.get() > h.get() / 2 || vy > 110) scheduleOnRN(leave);
      else { drag.set(withTiming(0, OUT)); scheduleOnRN(resume); }
    },
  });

  const style = useAnimatedStyle(() => ({
    opacity: 1 - y.get(),
    transform: [{ translateY: (reduced ? 0 : y.get() * h.get()) + drag.get() }],
  }));

  return { h, pan, style, leave };
}

function Bar({ snack: s, overNav, onGone }: { snack: Snack; overNav: boolean; onGone: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { h, pan, style, leave } = useSnackMotion(4000, onGone, () => fabLift.set(withTiming(0, OUT)));

  const tap = (fn?: () => void) => () => { fn?.(); leave(); };
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingBottom: insets.bottom + (overNav ? NAV : 0) + 12, paddingHorizontal: 12 }]}>
      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={(e) => { h.set(e.nativeEvent.layout.height); fabLift.set(withTiming(e.nativeEvent.layout.height + 8, IN)); }}
          style={[styles.bar, { backgroundColor: c.ink }, style]}
        >
          <Text style={[ty.body, styles.text, { color: c.onInk }]}>{s.text}</Text>
          {s.undo ? <Press onPress={tap(s.undo)} hitSlop={12}><Text style={[ty.cardTitle, { color: c.onInkMuted }]}>Undo</Text></Press> : null}
          {s.action ? <Press onPress={tap(s.action.onPress)} hitSlop={12}><Text style={[ty.cardTitle, { color: c.accentOnInk }]}>{s.action.label}</Text></Press> : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: radius.input, boxShadow: '0 12px 32px rgba(13,13,18,0.16)',
  },
  text: { flex: 1, fontSize: 14, lineHeight: 19 },
});
