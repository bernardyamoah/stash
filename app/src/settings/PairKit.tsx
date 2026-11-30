// Pairing v2 parts for the phone's pairing screens (app/onboarding.tsx, app/pair/*): the hint, quiet
// buttons, the tick, the QR code, error badges, "How do I connect?", what a failed claim says, and
// where Done goes. Copy is FLOW.md's, word for word. Phone only: the camera and QR code stay out of
// the desktop bundle.
import { router } from 'expo-router';
import {
  ArrowRight, Check, CircleX, CloudOff, Laptop, type LucideIcon, Puzzle, ScanLine, Smartphone, TimerOff, WifiOff,
} from 'lucide-react-native';
import qrcode from 'qrcode-generator';
import { type ReactNode, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { Button } from '../organise/BoardSheets';
import { listDevices } from '../sync';
import { SyncError } from '../sync/engine';
import { font, spring, t, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { PairDemo } from './PairDemo';
import { onboarded, setOnboarded } from './prefs';

export const RULE = 'The device you already use shows a code. The new device scans it (or types it).';

/** 20/450 statement text: the hint lines, error messages and the rule. */
export const say = { fontFamily: font.w450, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 } as const;

/** A21: "Open Stash on your other device → Add a device", the second step under the first. */
export function Hint() {
  const c = useColors();
  return (
    <View style={styles.hint} accessible accessibilityLabel="Open Stash on your other device, then Add a device">
      <Text style={[say, { color: c.textPrimary }]}>Open Stash on your other device</Text>
      <View style={styles.step}>
        <ArrowRight size={20} color={c.textSecondary} strokeWidth={1.75} />
        <Text style={[say, { color: c.textPrimary }]}>Add a device</Text>
      </View>
    </View>
  );
}

/** A quiet 44dp text button with an 18dp icon (48dp target). */
export function Quiet({ icon: Icon, label, onPress, style }: { icon?: LucideIcon; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Press onPress={onPress} hitSlop={2} accessibilityRole="button" outerStyle={style} style={styles.quiet}>
      {Icon ? <Icon size={18} color={c.textSecondary} strokeWidth={1.75} /> : null}
      <Text numberOfLines={1} style={[ty.cardTitle, { color: c.textSecondary }]}>{label}</Text>
    </Press>
  );
}

/** The ink button at a screen's foot: 52dp, full width, 40% when disabled. */
export const Primary = (p: { label: string; onPress: () => void; disabled?: boolean }) => <Button full {...p} />;

/** The cobalt tick (A20b, A23). */
export function Tick({ size = 80 }: { size?: number }) {
  const c = useColors();
  return (
    <View style={[styles.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent }]}>
      <Check size={size / 2} color="#FFFFFF" strokeWidth={1.75} />
    </View>
  );
}

/**
 * Contextual icon swap (motion-spec 1): `onNode` arrives from scale 0.9, opacity 0 and blur 4px as `off`
 * leaves the reverse way, stacked, on spring-snap. Reduced motion keeps the fade only.
 */
export function Swap({ on, off, onNode, style }: { on: boolean; off: ReactNode; onNode: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? withTiming(on ? 1 : 0, { duration: t.micro, reduceMotion: ReduceMotion.Never }) : withSpring(on ? 1 : 0, spring.snap));
  }, [on]);
  const a = useAnimatedStyle(() => ({
    opacity: 1 - p.get(), transform: [{ scale: reduced ? 1 : 1 - 0.1 * p.get() }], filter: reduced ? [] : [{ blur: 4 * p.get() }],
  }));
  const b = useAnimatedStyle(() => ({
    opacity: p.get(), transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }], filter: reduced ? [] : [{ blur: 4 * (1 - p.get()) }],
  }));
  return (
    <View style={style}>
      <Animated.View style={a} pointerEvents={on ? 'none' : 'auto'}>{off}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, b]} pointerEvents={on ? 'auto' : 'none'}>{onNode}</Animated.View>
    </View>
  );
}

/** A tick arriving on its own (A20b, A23): the icon swap from nothing, after `delay`. */
export function TickIn({ delay = 0 }: { delay?: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(delay, reduced ? withTiming(1, { duration: t.micro, reduceMotion: ReduceMotion.Never }) : withSpring(1, spring.snap)));
  }, []);
  const a = useAnimatedStyle(() => ({
    opacity: p.get(), transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }], filter: reduced ? [] : [{ blur: 4 * (1 - p.get()) }],
  }));
  return <Animated.View style={a}><Tick /></Animated.View>;
}

/** A20b and A26's end: the tick and "You're set". */
export function YoureSet() {
  const c = useColors();
  return (
    <View style={[styles.set, { backgroundColor: c.bg }]}>
      <TickIn />
      <Text style={[ty.display, { color: c.textPrimary }]}>You're set</Text>
    </View>
  );
}

/** A24: a state icon in a circle over the dimmed camera (white, ink icon), or on the sunken card when the camera is off. */
export function Badge({ icon: Icon, size = 80, off }: { icon: LucideIcon; size?: number; off?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: off ? c.surface : '#FFFFFF' }]}>
      <Icon size={30} color={off ? c.textSecondary : '#221E27'} strokeWidth={1.75} />
    </View>
  );
}

/** E04's error line: an icon and the words. Red only for a wrong typed code. */
export function ErrorLine({ fail }: { fail: Fail }) {
  const c = useColors();
  const Icon = fail.typedIcon ?? fail.icon;
  return (
    <View style={styles.errorLine} accessibilityRole="alert">
      <Icon size={16} color={fail.kind === 'invalid' ? c.danger : c.textPrimary} strokeWidth={1.75} />
      <Text style={[ty.supporting, { color: c.textPrimary, flex: 1 }]}>{fail.text}</Text>
    </View>
  );
}

export type Fail = { kind: 'expired' | 'offline' | 'invalid' | 'other'; text: string; icon: LucideIcon; typedIcon?: LucideIcon };

/** What a failed claim (or a scan that isn't a pairing code) says, in FLOW.md's words. */
export function claimFail(e: unknown): Fail {
  const status = e instanceof SyncError ? e.status : -1;
  if (status === 410) return { kind: 'expired', text: 'This code expired. Ask for a new one.', icon: TimerOff };
  // shortcut: React Native has no navigator.onLine, so the phone always says the library; add expo-network if "No internet." matters there.
  if (status === 0) return globalThis.navigator?.onLine === false
    ? { kind: 'offline', text: 'No internet.', icon: WifiOff }
    : { kind: 'offline', text: 'Can’t reach your library.', icon: CloudOff };
  if (status === 400 || status === 404 || e === 'invalid') return NOT_A_CODE;
  if (status === 429) return { kind: 'other', text: 'Too many tries. Wait a while, then ask for a new code.', icon: TimerOff };
  return { kind: 'other', text: (e instanceof Error && e.message) || 'That didn’t work. Try again.', icon: CircleX };
}
export const NOT_A_CODE: Fail = { kind: 'invalid', text: 'That’s not a Stash code.', icon: ScanLine, typedIcon: CircleX };

/** "How do I connect?" (A21b): the demo loop, the rule, Got it. */
export function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <PairDemo top={84} height={330} style={styles.demo} />
      <Text style={[say, styles.inset, { color: c.textPrimary }]}>{RULE}</Text>
      <View style={[styles.inset, { paddingTop: 16 }]}><Primary label="Got it" onPress={onClose} /></View>
    </Sheet>
  );
}

export type Device = Awaited<ReturnType<typeof listDevices>>[number];
export const KIND_ICON: Record<string, LucideIcon> = { phone: Smartphone, desktop: Laptop, extension: Puzzle };

/** A23's device: its icon and name in a hairline box. */
export function DeviceChip({ device }: { device: Pick<Device, 'name' | 'kind'> }) {
  const c = useColors();
  const Icon = KIND_ICON[device.kind] ?? Laptop;
  return (
    <View style={[styles.chip, { borderColor: c.border }]}>
      <Icon size={18} color={c.textSecondary} strokeWidth={1.75} />
      <Text numberOfLines={1} style={[styles.chipText, { color: c.textPrimary }]}>{device.name}</Text>
    </View>
  );
}

/**
 * The device this one just joined through: the other device seen most recently (it made the code).
 * shortcut: the claim doesn't name the code's maker and lastSeen moves once a minute; if the Worker
 * ever returns the maker from /v1/pair/claim, use that.
 */
export async function pairedWith(): Promise<Device | null> {
  const others = (await listDevices().catch(() => [])).filter((d) => !d.current);
  return others.sort((a, b) => b.lastSeen - a.lastSeen)[0] ?? null;
}

/** Done after pairing: first launch goes Home; from Settings, back to Settings. */
export function finishPairing() {
  const first = !onboarded();
  setOnboarded();
  if (router.canDismiss()) router.dismissAll();
  if (first) router.replace('/');
}

/**
 * The pairing QR (A22): dark modules on white in both themes, rounded finders, the Stagger mark in
 * the middle. Error correction Q, so the modules under the mark aren't missed.
 */
export function QR({ text, size }: { text: string; size: number }) {
  const c = useColors();
  const { d, n } = useMemo(() => {
    const q = qrcode(0, 'Q');
    q.addData(text);
    q.make();
    const count = q.getModuleCount();
    const finder = (r: number, col: number) => (r < 7 && (col < 7 || col >= count - 7)) || (r >= count - 7 && col < 7);
    const mid = count / 2;
    const hole = count * 0.12;
    let path = '';
    for (let r = 0; r < count; r++) {
      for (let col = 0; col < count; col++) {
        if (!q.isDark(r, col) || finder(r, col) || (Math.abs(r + 0.5 - mid) < hole && Math.abs(col + 0.5 - mid) < hole)) continue;
        path += `M${col} ${r}h1v1h-1z`;
      }
    }
    return { d: path, n: count };
  }, [text]);
  const ink = '#1A1A1F';
  const finder = (x: number, y: number) => (
    <>
      {/* The pen's corners (6 on 8px modules). Rounder, and the corner modules read as light: scanners miss the finder. */}
      <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={0.25} stroke={ink} strokeWidth={1} fill="none" />
      <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.375} fill={ink} />
    </>
  );
  const m = n * 0.2; // the mark
  const o = (n - m) / 2;
  const u = m / 16; // the logo's 16-unit grid
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityRole="image" accessibilityLabel="Pairing QR code">
      <Path d={d} fill={ink} />
      {finder(0, 0)}
      {finder(n - 7, 0)}
      {finder(0, n - 7)}
      <Rect x={o} y={o} width={m} height={m} rx={m * 0.25} fill={c.accent} stroke="#FFFFFF" strokeWidth={m * 0.09} />
      <Rect x={o + 3 * u} y={o + 3 * u} width={4 * u} height={7 * u} rx={1.25 * u} fill="#FFFFFF" />
      <Rect x={o + 9 * u} y={o + 6 * u} width={4 * u} height={7 * u} rx={1.25 * u} fill="#FFFFFF" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  hint: { gap: 6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quiet: { height: 44, paddingHorizontal: 12, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  set: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  errorLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  demo: { marginHorizontal: -16, aspectRatio: 412 / 330 },
  inset: { paddingHorizontal: 8 },
  chip: { height: 36, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', maxWidth: '100%' },
  chipText: { fontFamily: font.w450, fontSize: 15, lineHeight: 19, flexShrink: 1 },
});
