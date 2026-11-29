// "Demo · phone scans Mac" (stash.pen A25): a phone rises in front of a Mac's Add a device dialog,
// scans its QR code, a tick lands on both, then saves arrive on the phone. One 6.4s clock drives
// every part (FLOW.md, "Demo: in-app loop"); it runs while its screen is focused. Reduced motion
// steps through the four beats as stills. The pen's photos are token blocks here, as in A13.
import { useFocusEffect } from 'expo-router';
import { Check, QrCode } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { font, type Colors, useColors } from '../theme';

const W = 412;
const H = 470;
const LOOP = 6400;
const STILLS = [600, 2300, 3100, 5000]; // reduced motion: the clock time of each beat's still
const CAMERA = '#1B1A20'; // a camera feed stays dark in both themes
const QR_INK = '#1A1A1F';

const riseEase = Easing.bezierFn(0.45, 0, 0.1, 1);
const outEase = Easing.bezierFn(0.23, 1, 0.32, 1);

/** 0 to 1 between a and b (ms), eased. */
function seg(t: number, a: number, b: number, fn?: (x: number) => number) {
  'worklet';
  const p = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return fn ? fn(p) : p;
}
/** spring-snap (0.30s, bounce 0) released at `at`: a critically damped spring, solved for t. */
function snap(t: number, at: number) {
  'worklet';
  if (t < at) return 0;
  const x = ((t - at) * 2 * Math.PI) / 300;
  return 1 - (1 + x) * Math.exp(-x);
}
/** Contextual icon swap styles for a part arriving (p 0 to 1) or leaving (1 - p). */
function swapIn(p: number) {
  'worklet';
  return { opacity: p, transform: [{ scale: 0.9 + 0.1 * p }], filter: [{ blur: 4 * (1 - p) }] };
}

/**
 * The demo, scaled to fit its box. `top` and `height` crop the 412 × 470 stage (A21b shows 84 to 414).
 */
export function PairDemo({ top = 0, height = H, style }: { top?: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const s = box ? Math.min(box.width / W, box.height / height) : 0;
  return (
    <View
      style={[styles.outer, style]}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      accessible
      accessibilityRole="image"
      accessibilityLabel="A phone scans the code on a laptop. Both show a tick."
    >
      {s > 0 ? (
        <View style={{ width: W * s, height: height * s, overflow: 'hidden' }}>
          <View style={[styles.stage, { top: -top * s, transform: [{ scale: s }] }]}>
            <Stage />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function useClock() {
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? STILLS[2] : 0);
  useFocusEffect(useCallback(() => {
    if (reduced) {
      let i = 0;
      t.set(STILLS[0]);
      const id = setInterval(() => { i = (i + 1) % STILLS.length; t.set(STILLS[i]); }, LOOP / STILLS.length);
      return () => clearInterval(id);
    }
    t.set(0);
    t.set(withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear, reduceMotion: ReduceMotion.Never }), -1));
    return () => cancelAnimation(t);
  }, [reduced]));
  return t;
}

function Stage() {
  const c = useColors();
  const t = useClock();
  return (
    <>
      <Laptop c={c} t={t} />
      <View style={[box(4, 310, 380, 12, c.border), { borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }]} />
      <Phone c={c} t={t} />
    </>
  );
}

const box = (left: number, top: number, width: number, height: number, backgroundColor: string, borderRadius = 0): ViewStyle =>
  ({ position: 'absolute', left, top, width, height, backgroundColor, borderRadius });

function Laptop({ c, t }: { c: Colors; t: SharedValue<number> }) {
  // The Mac's QR swaps to a tick 120ms after the phone's; both swap back as the loop resets.
  const tick = (v: number) => { 'worklet'; return v < 5800 ? snap(v, 2720) : 1 - seg(v, 5800, 6050); };
  const qrStyle = useAnimatedStyle(() => swapIn(1 - tick(t.get())));
  const tickStyle = useAnimatedStyle(() => swapIn(tick(t.get())));
  const codeStyle = useAnimatedStyle(() => ({ opacity: 1 - tick(t.get()) }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: tick(t.get()) }));
  const col = (left: number, fills: [string, string]) => (
    <>
      <View style={box(left, 4, 82, 96, fills[0], 5)} />
      <View style={box(left, 106, 82, 78, fills[1], 5)} />
    </>
  );
  return (
    <View style={[box(24, 90, 340, 220, c.border), { borderBottomLeftRadius: 4, borderBottomRightRadius: 4, borderTopLeftRadius: 12, borderTopRightRadius: 12 }]}>
      <View style={[box(6, 6, 328, 208, c.surface), { borderTopLeftRadius: 7, borderTopRightRadius: 7, overflow: 'hidden' }]}>
        <View style={box(4, 8, 30, 5, c.textPrimary, 2)} />
        {[19, 30, 41, 52, 63].map((y) => <View key={y} style={box(4, y, 44, 5, c.sunken, 2)} />)}
        {col(66, [c.border, c.textTertiary])}
        {col(154, [c.textTertiary, c.border])}
        {col(242, [c.border, c.textTertiary])}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0D0D1240' }]} />
        <View style={[box(104, 16, 120, 176, c.surfaceRaised, 12), styles.dialog]}>
          <View style={box(34, 21, 52, 6, c.border, 3)} />
          <Animated.View style={[box(22, 35, 76, 76, '#FFFFFF', 6), styles.qr, { borderColor: c.border }, qrStyle]}>
            <QrCode size={60} color={QR_INK} strokeWidth={1.75} />
          </Animated.View>
          <Animated.View style={[box(36, 49, 48, 48, c.accent, 24), styles.center, tickStyle]}>
            <Check size={26} color="#FFFFFF" strokeWidth={2} />
          </Animated.View>
          <Animated.Text style={[styles.code, { color: c.textPrimary }, codeStyle]}>K7QM 8XPL</Animated.Text>
          <Animated.Text style={[styles.code, styles.name, { color: c.textPrimary }, nameStyle]}>Pixel 9</Animated.Text>
          <View style={box(16, 142, 88, 14, c.ink, 4)} />
        </View>
      </View>
    </View>
  );
}

const CORNERS: [number, number, number, number][] = [
  [19, 61, 14, 3], [19, 61, 3, 14], [75, 61, 14, 3], [87, 61, 3, 14],
  [19, 129, 14, 3], [19, 117, 3, 14], [75, 129, 14, 3], [87, 117, 3, 14],
];

function Phone({ c, t }: { c: Colors; t: SharedValue<number> }) {
  // Beat 1 waits 44 below; beat 2 rises in 600ms; the reset drops it back in 400ms ease-out.
  const phoneStyle = useAnimatedStyle(() => {
    const v = t.get();
    return { transform: [{ translateY: v < 5800 ? 44 * (1 - seg(v, 1200, 1800, riseEase)) : 44 * seg(v, 5800, 6200, outEase) }] };
  });
  // The camera fades as saves arrive (beat 4) and comes back with the reset.
  const cameraStyle = useAnimatedStyle(() => {
    const v = t.get();
    return { opacity: v < 5800 ? 1 - seg(v, 3200, 3400) : seg(v, 5800, 6050) };
  });
  const seenStyle = useAnimatedStyle(() => {
    const v = t.get();
    return swapIn(v < 2600 ? seg(v, 1500, 1800) : 1 - snap(v, 2600));
  });
  // One sweep, 700ms linear, from the top corners to the bottom ones.
  const lineStyle = useAnimatedStyle(() => {
    const v = t.get();
    return {
      opacity: v < 2600 ? seg(v, 1800, 1850) : 1 - snap(v, 2600),
      transform: [{ translateY: -39 + 68 * seg(v, 1800, 2500) }],
    };
  });
  const tickStyle = useAnimatedStyle(() => {
    const v = t.get();
    return swapIn(v < 3400 ? snap(v, 2600) : 0);
  });
  // The pen's 4px stroke is centred on its 126 × 250 frame, so a 2px white ring shows inside it.
  return (
    <Animated.View style={[box(260, 168, 130, 254, c.surface, 24), styles.phone, { borderColor: c.textPrimary }, phoneStyle]}>
      <Cards c={c} t={t} />
      <Animated.View style={[box(2, 2, 118, 242, CAMERA, 18), { overflow: 'hidden' }, cameraStyle]}>
        <Animated.View style={[box(29, 71, 60, 60, '#FFFFFFE6', 4), styles.center, seenStyle]}>
          <QrCode size={48} color={QR_INK} strokeWidth={1.75} />
        </Animated.View>
        {CORNERS.map(([x, y, w, h], i) => <View key={i} style={box(x, y, w, h, '#FFFFFF', 1.25)} />)}
        <Animated.View style={[box(23, 100, 72, 2, c.accent, 1), lineStyle]} />
        <Animated.View style={[box(35, 77, 48, 48, c.accent, 24), styles.center, tickStyle]}>
          <Check size={26} color="#FFFFFF" strokeWidth={2} />
        </Animated.View>
        <View style={box(24, 206, 70, 6, '#FFFFFF59', 3)} />
      </Animated.View>
    </Animated.View>
  );
}

const CARDS: [number, number, number, keyof Colors][] = [
  [6, 16, 84, 'textTertiary'], [64, 16, 84, 'accentSoft'], [6, 105, 110, 'border'], [64, 105, 110, 'textTertiary'],
];

/** Saves rise 8px, 300ms ease-out, 60ms apart (beat 4), then fade with the reset. */
function Cards({ c, t }: { c: Colors; t: SharedValue<number> }) {
  return CARDS.map(([x, y, h, fill], i) => <Card key={i} i={i} style={box(x, y, 53, h, c[fill], 6)} t={t} />);
}

function Card({ i, style, t }: { i: number; style: ViewStyle; t: SharedValue<number> }) {
  const a = useAnimatedStyle(() => {
    const v = t.get();
    const p = seg(v, 3200 + 60 * i, 3500 + 60 * i, outEase);
    return { opacity: v < 5800 ? p : 1 - seg(v, 5800, 6050), transform: [{ translateY: v < 5800 ? 8 * (1 - p) : 0 }] };
  });
  return <Animated.View style={[style, a]} />;
}

const styles = StyleSheet.create({
  outer: { alignItems: 'center', justifyContent: 'center' },
  stage: { position: 'absolute', left: 0, width: W, height: H, transformOrigin: 'top left' },
  center: { alignItems: 'center', justifyContent: 'center' },
  dialog: { boxShadow: '0 8px 20px #0D0D1229' },
  qr: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  code: { position: 'absolute', left: 0, right: 0, top: 118, textAlign: 'center', fontFamily: font.mono, fontSize: 11, lineHeight: 15, letterSpacing: 0.5 },
  name: { fontFamily: font.w450, letterSpacing: 0 },
  phone: { borderWidth: 4, boxShadow: '0 16px 32px #00000033' },
});
