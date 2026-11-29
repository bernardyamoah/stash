// A03b / A05: the ink snackbar inside the see-through share activity, over the app the user is in.
// Same motion as ui/Snackbar (motion-spec 2.2) without the bottom nav and FAB. A tap anywhere
// else, or back, sends it away; onGone fires once it has left so the activity can close.
import { CircleCheck } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { AppState, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Press } from '../ui/Press';
import { radius, type as ty, useColors } from '../theme';

const IN = { duration: 400, easing: Easing.ease, reduceMotion: ReduceMotion.Never };
const OUT = { duration: 320, easing: Easing.ease, reduceMotion: ReduceMotion.Never };

export type Toast = { text: string; ok?: boolean; action?: { label: string; onPress: () => void }; ms?: number };
type Props = Toast & { onGone: () => void };

export function ShareSnack({ text, ok, action, ms = 4000, onGone }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion(); // reduced motion: fades in place, no slide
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
    y.set(withTiming(1, OUT, (f) => { 'worklet'; if (f) scheduleOnRN(onGone); }));
  };
  const resume = () => { if (gone.current) return; started.current = Date.now(); timer.current = setTimeout(leave, left.current); };
  const pause = () => { clearTimeout(timer.current); left.current -= Date.now() - started.current; };

  useEffect(() => {
    y.set(withTiming(0, IN));
    resume();
    const app = AppState.addEventListener('change', (st) => (st === 'active' ? resume() : pause()));
    const back = BackHandler.addEventListener('hardwareBackPress', () => (leave(), true));
    return () => { clearTimeout(timer.current); app.remove(); back.remove(); };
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

  return (
    <View style={[StyleSheet.absoluteFill, styles.root, { paddingBottom: insets.bottom + 20 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={leave} accessibilityLabel="Close" />
      <GestureDetector gesture={pan}>
        <Animated.View onLayout={(e) => h.set(e.nativeEvent.layout.height)} style={[styles.bar, { backgroundColor: c.ink }, style]}>
          {ok ? <CircleCheck size={18} color={c.accentOnInk} strokeWidth={1.75} /> : null}
          <Text numberOfLines={1} style={[ty.cardTitle, styles.text, { color: c.onInk }]}>{text}</Text>
          {action ? (
            <Press onPress={() => { action.onPress(); leave(); }} hitSlop={12}>
              <Text style={[ty.cardTitle, { color: c.accentOnInk }]}>{action.label}</Text>
            </Press>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: 'flex-end', paddingHorizontal: 12 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: radius.input, boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
  },
  text: { flex: 1, marginRight: 6 },
});
