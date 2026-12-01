// A21 scanner (Pairing v2): the camera opens straight away, with the hint under it. A Stash code
// connects at once: the camera swaps to a tick with the haptic, then A23. A24a–c: the camera dims
// under a state icon with FLOW.md's words; A24d: no camera, so typing the code comes first.
import { type BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CameraOff, CirclePlay, Keyboard, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import StashShare from '../../../modules/stash-share';
import {
  Badge, type Fail, Hint, HowSheet, NOT_A_CODE, Primary, Quiet, Swap, Tick, claimFail, say,
} from '../../settings/PairKit';
import { deviceName } from '../../settings/Pairing';
import { parsePairLink } from '../../settings/pairlink';
import { posthog } from '../../analytics/posthog';
import { readInvite } from '../../sync/shared';
import { claimCode } from '../../sync';
import { useColors } from '../../theme';
import { Spinner } from '../../ui/Card';
import { Press } from '../../ui/Press';

type State = 'scan' | 'busy' | 'done' | Fail;
const FRAME = 240; // the viewfinder's corners

export default function Scan() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [perm, ask, check] = useCameraPermissions();
  const [asked, setAsked] = useState(false);
  const [state, setState] = useState<State>('scan');
  const [how, setHow] = useState(false);
  const seen = useRef(''); // the camera reports the same code many times a second
  const last = useRef<{ url: string; code: string } | null>(null);

  // Asked once, as the screen opens; after that "Allow camera" asks again or opens system settings.
  // `asked` turns on once answered, so A24d never shows behind the system prompt.
  const asking = useRef(false);
  useEffect(() => {
    // Always ask once, whatever canAskAgain says: some phones report false before Stash ever asked, which skipped the
    // system prompt. If Android has blocked it, the request just comes back denied and A24d offers system settings.
    if (perm && !perm.granted && !asking.current) { asking.current = true; ask().finally(() => setAsked(true)); }
  }, [perm]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);
  // Back from typing the code: scanning again, not the old error.
  useFocusEffect(useCallback(() => { seen.current = ''; setState((s) => (typeof s === 'object' ? 'scan' : s)); }, []));

  const denied = !!perm && !perm.granted && (asked || !perm.canAskAgain);

  const claim = async (link: { url: string; code: string }) => {
    last.current = link;
    setState('busy');
    try {
      await claimCode(link.url, link.code, deviceName());
      posthog?.capture('device_paired', { pairing_method: 'qr_scan' });
      StashShare.haptic('confirm'); // lands with the tick
      setState('done');
      setTimeout(() => router.replace('/pair/connected'), 700);
    } catch (e) {
      setState(claimFail(e));
    }
  };
  const onScan = ({ data }: BarcodeScanningResult) => {
    if (state !== 'scan' || how || data === seen.current) return;
    seen.current = data;
    const link = parsePairLink(data);
    // A board invite's QR opens Join rather than failing as "not a code".
    const invite = link ? null : readInvite(data);
    if (link) claim(link);
    else if (invite) router.replace({ pathname: '/join', params: { u: invite.base, c: invite.code } });
    else setState(NOT_A_CODE);
  };
  const again = () => { seen.current = ''; setState('scan'); };
  const typeIt = () => router.push('/pair/type');

  const fail = typeof state === 'object' ? state : null;
  const camH = Math.min(((width - 24) * 560) / 388, height - insets.top - insets.bottom - 8 - 230);

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="auto" />
      <View style={[styles.camera, { height: camH, backgroundColor: denied ? c.sunken : '#0D0D12' }]}>
        {perm?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={state === 'scan' && !how ? onScan : undefined}
          />
        ) : null}
        {perm?.granted && state === 'scan' ? <Viewfinder /> : null}
        {fail || state === 'busy' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0D0D12D9' }]} /> : null}
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          {denied ? <Badge icon={CameraOff} size={72} off />
            : fail ? <Badge icon={fail.icon} />
            : state === 'busy' || state === 'done' ? (
              <Swap on={state === 'done'} off={<View style={[styles.spin, styles.center]}><Spinner color="#221E27" size={30} /></View>} onNode={<Tick />} />
            ) : null}
        </View>
        <Press
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          outerStyle={styles.close}
          style={[styles.closeFace, { backgroundColor: denied ? 'transparent' : '#00000040' }]}
        >
          <X size={22} color={denied ? c.textPrimary : '#FFFFFF'} strokeWidth={1.75} />
        </Press>
      </View>

      <View style={styles.below}>
        {denied ? (
          <Next text="Stash can't use the camera." primary={{ label: 'Type the code', onPress: typeIt }}
            quiet={{ label: 'Allow camera', onPress: () => (perm?.canAskAgain ? ask() : Linking.openSettings()) }} />
        ) : fail?.kind === 'offline' ? (
          <Next text={fail.text} primary={{ label: 'Try again', onPress: () => (last.current ? claim(last.current) : again()) }} />
        ) : fail ? (
          <Next text={fail.text} primary={{ label: 'Scan again', onPress: again }} quiet={{ label: 'Type the code', onPress: typeIt }} />
        ) : (
          <>
            <Hint />
            <View style={styles.actions}>
              <Quiet icon={Keyboard} label="Type the code" onPress={typeIt} />
              <Quiet icon={CirclePlay} label="How do I connect?" onPress={() => setHow(true)} />
            </View>
          </>
        )}
      </View>
      <HowSheet visible={how} onClose={() => setHow(false)} />
    </View>
  );
}

/** A24: the words, the one ink button, an optional quiet one. */
function Next({ text, primary, quiet }: { text: string; primary: { label: string; onPress: () => void }; quiet?: { label: string; onPress: () => void } }) {
  const c = useColors();
  return (
    <View style={styles.next}>
      <Text style={[say, { color: c.textPrimary }]} accessibilityRole="alert">{text}</Text>
      <View style={styles.buttons}>
        <Primary {...primary} />
        {quiet ? <Quiet label={quiet.label} onPress={quiet.onPress} style={styles.centerSelf} /> : null}
      </View>
    </View>
  );
}

/** Four white corners and a cobalt line sweeping between them (linear: time passing). Reduced motion holds it still. */
function Viewfinder() {
  const c = useColors();
  const reduced = useReducedMotion();
  const y = useSharedValue(0.5);
  useEffect(() => {
    if (reduced) return;
    y.set(0);
    y.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, true));
    return () => cancelAnimation(y);
  }, [reduced]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: (y.get() - 0.5) * (FRAME - 24) }] }));
  const corner = (k: string, s: object) => <View key={k} style={[styles.corner, s]} />;
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { paddingBottom: 48 }]} pointerEvents="none">
      <View style={styles.frame}>
        {corner('tl', { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 })}
        {corner('tr', { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 })}
        {corner('bl', { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 })}
        {corner('br', { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 })}
        <Animated.View style={[styles.line, { backgroundColor: c.accent }, line]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  camera: { marginHorizontal: 12, marginTop: 8, borderRadius: 28, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerSelf: { alignSelf: 'center' },
  spin: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#FFFFFF' },
  close: { position: 'absolute', top: 8, left: 8 },
  closeFace: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  below: { paddingHorizontal: 24, paddingTop: 28 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 20, marginLeft: -12 },
  next: { gap: 20 },
  buttons: { gap: 4 },
  frame: { width: FRAME, height: FRAME, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 32, height: 32, borderColor: '#FFFFFF', borderRadius: 2 },
  line: { width: FRAME - 24, height: 2, borderRadius: 1 },
});
