// A22 Add a device (Pairing v2), from Settings › Devices: a big QR code and the same code as text,
// with "New code in 9:41". At 0:00 the code swaps for a fresh one (contextual icon swap). When the new
// device joins, the QR swaps to the tick with the haptic, and the screen shows its name (A23).
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CirclePlay, Timer } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import StashShare from '../../../modules/stash-share';
import {
  type Device, DeviceChip, ErrorLine, type Fail, HowSheet, Primary, QR, Quiet, Swap, Tick, claimFail,
} from '../../settings/PairKit';
import { listDevices, makePairCode } from '../../sync';
import { ease, font, spring, type as ty, useColors } from '../../theme';
import { AppBar } from '../../ui/m3/AppBar';

const LIFE = 10 * 60_000; // a code lasts 10 minutes (worker/API.md)
type Code = Awaited<ReturnType<typeof makePairCode>>;

export default function AddDevice() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState<Code | null>(null);
  const [fail, setFail] = useState<Fail | null>(null);
  const [joined, setJoined] = useState<Device | null>(null);
  const [how, setHow] = useState(false);
  const [now, setNow] = useState(Date.now);
  const known = useRef<Set<string> | null>(null);

  const load = () => makePairCode().then((r) => { setCode(r); setFail(null); }, (e) => setFail(claimFail(e)));
  useEffect(() => {
    load();
    listDevices().then((ds) => { known.current = new Set(ds.map((d) => d.id)); }, () => { known.current = new Set(); });
  }, []);

  // The countdown ticks once a second; at 0:00 a new code replaces the old one.
  const expired = !!code && now >= code.expiresAt;
  useEffect(() => {
    if (joined) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [joined]);
  useEffect(() => { if (expired && !joined) load(); }, [expired]);

  // A device that wasn't there when the code was made has joined with it.
  useEffect(() => {
    if (joined) return;
    const id = setInterval(async () => {
      if (!known.current) return;
      const fresh = (await listDevices().catch(() => [])).find((d) => !known.current?.has(d.id));
      if (fresh) { StashShare.haptic('confirm'); setJoined(fresh); }
    }, 2000);
    return () => clearInterval(id);
  }, [joined]);

  const left = code ? Math.min(LIFE, Math.max(0, code.expiresAt - now)) : 0; // a clock a little behind the Worker's never shows 10:01
  const clock = `${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')}`;
  const [a, b] = (code?.code ?? '').split('-');

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="auto" />
      <AppBar title="Add a device" back />
      <View style={styles.body}>
        <Swap
          on={!!joined}
          off={(
            <View style={[styles.card, { borderColor: c.border }]}>
              <View style={[styles.qr, { borderColor: c.border }]}>
                {code ? <Fresh k={code.code}><QR text={code.qr} size={168} /></Fresh> : null}
              </View>
            </View>
          )}
          onNode={<Tick />}
        />
        {joined ? (
          <Animated.View entering={FadeIn.duration(180).easing(ease.out)} style={styles.joined}>
            <Text style={[ty.display, { color: c.textPrimary }]}>Connected</Text>
            <DeviceChip device={joined} />
          </Animated.View>
        ) : (
          <>
            <Fresh k={code?.code ?? ''}>
              <View style={styles.code} accessible accessibilityLabel={code ? `Code ${code.code.replace('-', '').split('').join(' ')}` : 'Getting a code'}>
                <Text style={[styles.group, { color: c.textPrimary }]}>{a ?? ' '}</Text>
                <Text style={[styles.group, { color: c.textPrimary }]}>{b ?? ' '}</Text>
              </View>
            </Fresh>
            {fail ? (
              <View style={styles.fail}>
                <ErrorLine fail={fail} />
                <Quiet label="Try again" onPress={load} />
              </View>
            ) : (
              <View style={styles.countdown}>
                <View style={styles.clock}>
                  <Timer size={16} color={c.textSecondary} strokeWidth={1.75} />
                  <Text style={[styles.clockText, { color: c.textSecondary }]}>{code ? `New code in ${clock}` : ' '}</Text>
                </View>
                <Track left={left} c={c.sunken} fill={c.textTertiary} />
              </View>
            )}
            <Text style={[styles.caption, { color: c.textSecondary }]}>The new device scans it (or types it).</Text>
          </>
        )}
      </View>
      <View style={styles.footer}>
        {joined ? <Primary label="Done" onPress={() => router.back()} />
          : <Quiet icon={CirclePlay} label="How do I connect?" onPress={() => setHow(true)} style={styles.centerSelf} />}
      </View>
      <HowSheet visible={how} onClose={() => setHow(false)} />
    </View>
  );
}

/**
 * A new code arrives with the contextual icon swap: scale 0.9 to 1 and opacity on spring-snap.
 * shortcut: no 4px blur; entering animations don't take filters. Reduced motion jumps (System).
 */
function Fresh({ k, children }: { k: string; children: ReactNode }) {
  return <Animated.View key={k} entering={k ? arrive : undefined}>{children}</Animated.View>;
}
const arrive = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.9 }] },
    animations: { opacity: withSpring(1, spring.snap), transform: [{ scale: withSpring(1, spring.snap) }] },
  };
};

/** 120 × 3: shrinks linearly over the code's 10 minutes. No colour change, no warning state. */
function Track({ left, c, fill }: { left: number; c: string; fill: string }) {
  const p = useSharedValue(left / LIFE);
  useEffect(() => {
    p.set(left / LIFE);
    p.set(withTiming(0, { duration: left, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
  }, [Math.round(left / 5000)]); // re-synced every 5s, so a slow frame never drifts it
  const s = useAnimatedStyle(() => ({ transform: [{ scaleX: p.get() }] }));
  return (
    <View style={[styles.track, { backgroundColor: c }]}>
      <Animated.View style={[styles.remaining, { backgroundColor: fill }, s]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, alignItems: 'center', paddingTop: 80, paddingHorizontal: 24 },
  card: { width: 248, height: 248, borderRadius: 24, borderWidth: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  qr: { width: 200, height: 200, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  code: { flexDirection: 'row', gap: 20, marginTop: 36 },
  group: { fontFamily: font.mono, fontSize: 40, lineHeight: 53, letterSpacing: 3 },
  countdown: { alignItems: 'center', gap: 10, marginTop: 20 },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clockText: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  track: { width: 120, height: 3, borderRadius: 1.5, overflow: 'hidden' },
  remaining: { width: 120, height: 3, borderRadius: 1.5, transformOrigin: 'left' },
  fail: { alignItems: 'center', marginTop: 20, gap: 4 },
  caption: { fontFamily: font.w400, fontSize: 16, lineHeight: 22, letterSpacing: -0.15, marginTop: 40, textAlign: 'center' },
  joined: { alignItems: 'center', gap: 16, marginTop: -68 }, // 16 under the tick, which sits mid-card where the QR was
  footer: { paddingHorizontal: 24 },
  centerSelf: { alignSelf: 'center' },
});
