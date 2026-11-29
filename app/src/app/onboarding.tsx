// A13a–c onboarding, shown once on first launch. Pages track the finger 1:1 and settle on
// spring-release; each page's illustration rises first, then its title and body (motion-spec 2.7).
// There's no sync Worker or camera library yet, so "Use this phone on its own" is the way in.
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CircleCheck, Clapperboard, QrCode, RefreshCw, ScanLine } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { setOnboarded } from '../settings/prefs';
import { type Colors, font, radius, spring, type as ty, useColors } from '../theme';
import { rise } from '../ui/Illo';
import { Press } from '../ui/Press';

const PAGES = [
  { title: 'Save from anywhere', body: 'Share from any app, or copy text, links and images. Stash works out what each one is.', Stage: SaveStage },
  { title: 'Everything syncs', body: 'Save on your phone, find it on your laptop. Clipboard saves from your desktop land here too.', Stage: SyncStage },
  { title: 'Connect your computer', body: 'Open Stash on your Mac or PC, go to Settings → Devices and scan the code it shows. No account needed.', Stage: ScanStage },
];
const LAST = PAGES.length - 1;

export default function Onboarding() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [page, setPage] = useState(0);
  const [seen, setSeen] = useState(1); // pages whose entrance has played
  const x = useSharedValue(0);
  const start = useSharedValue(0);

  const settle = (p: number) => { setPage(p); setSeen((s) => Math.max(s, p + 1)); };
  const own = { reduceMotion: ReduceMotion.Never };

  // A button moves the page without a finger's force, so no bounce (motion-spec 1, springs).
  const goTo = (p: number) => {
    settle(p);
    x.set(reduced ? withTiming(-p * W, { ...own, duration: 150 }) : withSpring(-p * W, { ...spring.release, dampingRatio: 1 }));
  };
  const finish = () => { setOnboarded(); router.replace('/'); };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (page > 0 ? (goTo(page - 1), true) : false));
    return () => sub.remove();
  }, [page, W]);

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-15, 15],
    onActivate: () => { 'worklet'; cancelAnimation(x); start.set(x.get()); },
    onUpdate: (e) => {
      'worklet';
      const raw = start.get() + e.translationX;
      const min = -LAST * W;
      x.set(raw > 0 ? raw * 0.2 : raw < min ? min + (raw - min) * 0.2 : raw); // rubber-band past the ends
    },
    onDeactivate: (e) => {
      'worklet';
      const v = e.velocityX;
      const at = -x.get() / W;
      // A flick (0.4 dp/ms) turns the page; otherwise the nearer page wins.
      const p = Math.min(LAST, Math.max(0, Math.abs(v) > 400 ? (v < 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) : Math.round(at)));
      scheduleOnRN(settle, p);
      x.set(reduced ? withTiming(-p * W, { ...own, duration: 150 }) : withSpring(-p * W, { ...spring.release, velocity: v }));
    },
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const enter = (delay: number) => (reduced ? rise(0, 200) : rise(16, 500, delay));

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <GestureDetector gesture={pan}>
        <View style={styles.viewport}>
          <Animated.View style={[styles.row, { width: W * PAGES.length }, rowStyle]}>
            {PAGES.map(({ title, body, Stage }, i) => {
              const shown = i < seen;
              // Unseen pages keep their layout but stay hidden until their entrance plays.
              const part = (delay: number, style: ViewStyle | undefined, child: ReactNode) => (
                <Animated.View key={shown ? 'in' : 'out'} entering={shown ? enter(delay) : undefined} style={[style, !shown && { opacity: 0 }]}>
                  {child}
                </Animated.View>
              );
              return (
                <View key={title} style={{ width: W }} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
                  <Fit>{part(0, StyleSheet.absoluteFill, <Stage c={c} />)}</Fit>
                  <View style={styles.copy}>
                    {part(100, undefined, <Text style={[ty.display, { color: c.textPrimary }]}>{title}</Text>)}
                    {part(160, undefined, <Text style={[styles.body, { color: c.textSecondary }]}>{body}</Text>)}
                  </View>
                </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((p, i) => (
            <View key={p.title} style={[styles.dot, { width: i === page ? 20 : 6, backgroundColor: i === page ? c.ink : c.border }]} />
          ))}
        </View>
        <Press onPress={page < LAST ? () => goTo(page + 1) : finish} style={[styles.button, { backgroundColor: c.ink }]}>
          <Text style={[styles.buttonText, { color: c.onInk }]}>{page < LAST ? 'Next' : 'Use this phone on its own'}</Text>
        </Press>
        {/* Reserved on every page so the stage above never shifts. */}
        <View style={styles.note}>
          {page === LAST ? (
            <>
              <ScanLine size={18} color={c.textSecondary} strokeWidth={1.75} />
              <Text style={[styles.noteText, { color: c.textSecondary }]}>Scanning a code comes with sync</Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Lays out a stage at the pen's 412 × 470 and scales it down on shorter screens. */
function Fit({ children }: { children: ReactNode }) {
  const [s, setS] = useState(1);
  return (
    <View style={styles.stage} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setS(Math.min(1, width / 412, height / 470)); }}>
      <View style={{ width: 412, height: 470, transform: [{ scale: s }] }}>{children}</View>
    </View>
  );
}

const box = (left: number, top: number, width: number, height: number, backgroundColor: string, borderRadius = 0): ViewStyle =>
  ({ position: 'absolute', left, top, width, height, backgroundColor, borderRadius });

// The pen's stages use photos; these keep its layout in token blocks, the illustrations' language.
function SaveStage({ c }: { c: Colors }) {
  return (
    <>
      <View style={box(66, 24, 280, 420, c.border, 28)} />
      <View style={box(82, 40, 248, 196, c.textTertiary, 18)} />
      <View style={box(90, 392, 150, 6, c.textTertiary, 3)} />
      <View style={box(90, 406, 96, 6, c.textTertiary, 3)} />
      <View style={[styles.mini, { backgroundColor: c.surface }]}>
        <View style={styles.miniHead}>
          <View style={{ width: 34, height: 46, borderRadius: 7, backgroundColor: c.textTertiary }} />
          <View style={{ gap: 2 }}>
            <View style={styles.saved}>
              <Text style={[styles.savedText, { color: c.textPrimary }]}>Saved</Text>
              <CircleCheck size={16} color={c.success} strokeWidth={1.75} />
            </View>
            <Text style={[ty.label, { color: c.textSecondary }]}>From TikTok</Text>
          </View>
        </View>
        <View style={styles.chips}>
          <View style={[styles.chip, { backgroundColor: c.sunken, paddingLeft: 8, gap: 5 }]}>
            <Clapperboard size={12} color={c.textPrimary} strokeWidth={1.75} />
            <Text style={[ty.labelStrong, { color: c.textPrimary }]}>Video</Text>
          </View>
          {['#ui-tips', '#spacing'].map((tag) => (
            <View key={tag} style={[styles.chip, { borderWidth: 1, borderColor: c.border }]}>
              <Text style={[ty.labelStrong, { color: c.textPrimary }]}>{tag}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

function SyncStage({ c }: { c: Colors }) {
  const col = (left: number, top: number, w: number, hs: number[], fills: string[], r: number) =>
    hs.map((h, k) => <View key={k} style={box(left, top + hs.slice(0, k).reduce((a, b) => a + b + 6, 0), w, h, fills[k], r)} />);
  return (
    <>
      <View style={[box(24, 90, 340, 220, c.border), { borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }]}>
        <View style={[box(6, 6, 328, 208, c.surface), { borderTopLeftRadius: 7, borderTopRightRadius: 7 }]} />
        <View style={box(10, 14, 30, 5, c.textPrimary, 2)} />
        {[25, 36, 47, 58, 69].map((top) => <View key={top} style={box(10, top, 44, 5, c.sunken, 2)} />)}
        {col(72, 10, 82, [96, 78], [c.border, c.textTertiary], 5)}
        {col(160, 10, 82, [96, 78], [c.textTertiary, c.border], 5)}
        {col(248, 10, 82, [96, 78], [c.border, c.textTertiary], 5)}
      </View>
      <View style={[box(4, 310, 380, 12, c.border), { borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }]} />
      <View style={[box(262, 170, 126, 250, c.surface, 22), { borderWidth: 4, borderColor: c.textPrimary }]}>
        {col(4, 14, 53, [84, 110], [c.textTertiary, c.border], 6)}
        {col(62, 14, 53, [84, 110], [c.accent, c.textTertiary], 6)}
      </View>
      <View style={[styles.pill, { backgroundColor: c.surface, borderColor: c.border }]}>
        <RefreshCw size={14} color={c.success} strokeWidth={1.75} />
        <Text style={[styles.pillText, { color: c.textPrimary }]}>Synced just now</Text>
      </View>
    </>
  );
}

function ScanStage({ c }: { c: Colors }) {
  return (
    // A camera view stays dark in both themes.
    <View style={box(76, 105, 260, 260, '#2A2630', 28)}>
      <Svg width={260} height={260} viewBox="0 0 260 260">
        <Path
          d="M28 68V38a10 10 0 0 1 10-10h30M192 28h30a10 10 0 0 1 10 10v30M28 192v30a10 10 0 0 0 10 10h30M232 192v30a10 10 0 0 1-10 10h-30"
          stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none"
        />
        <Rect x={80} y={80} width={100} height={100} rx={8} fill="#FFFFFF14" />
        <Rect x={40} y={128} width={180} height={2} rx={1} fill={c.accent} />
      </Svg>
      <View style={styles.qr}><QrCode size={56} color="#FFFFFF59" strokeWidth={1.75} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden' },
  row: { flex: 1, flexDirection: 'row' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  copy: { paddingTop: 28, paddingHorizontal: 24, paddingBottom: 24, gap: 12 },
  body: { fontFamily: font.w400, fontSize: 16, lineHeight: 24, letterSpacing: -0.15 },
  footer: { paddingHorizontal: 24, gap: 20 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  button: { height: 52, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: font.w450, fontSize: 15, lineHeight: 19 },
  note: { height: 40, marginTop: -8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  noteText: { fontFamily: font.w450, fontSize: 14, lineHeight: 17 },
  mini: {
    position: 'absolute', left: 46, top: 254, width: 320, borderRadius: 20, padding: 16, gap: 12,
    boxShadow: '0 16px 40px rgba(0,0,0,0.2)',
  },
  miniHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  savedText: { fontFamily: font.w450, fontSize: 15, lineHeight: 19 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { height: 26, borderRadius: radius.pill, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  pill: {
    position: 'absolute', left: 120, top: 36, height: 32, borderRadius: radius.pill, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12,
  },
  pillText: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  qr: { position: 'absolute', left: 102, top: 102 },
});
