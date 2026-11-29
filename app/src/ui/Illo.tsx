// Spot illustrations from stash.pen (03 Illustrations), redrawn with tokens so dark mode follows.
// One cobalt accent each (DESIGN.md). Also the shared empty state (A15) and its entrance.
import { Storage } from 'expo-sqlite/kv-store';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { ease, radius, type as ty, useColors } from '../theme';
import { Press } from './Press';

export function IlloHome() {
  const c = useColors();
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Rect transform="matrix(0.984808 -0.173648 0.173648 0.984808 36 44)" width={72} height={96} rx={12} fill={c.border} />
      <Rect transform="matrix(0.984808 0.173648 -0.173648 0.984808 94 32)" width={72} height={96} rx={12} fill={c.textTertiary} />
      <Rect x={64} y={28} width={76} height={104} rx={12} fill={c.surface} stroke={c.border} strokeWidth={1.5} />
      <Rect x={71} y={35} width={62} height={48} rx={7} fill={c.border} />
      <Rect x={71} y={90} width={46} height={6} rx={3} fill={c.textTertiary} />
      <Rect x={71} y={103} width={30} height={6} rx={3} fill={c.border} />
      <Circle cx={139} cy={31} r={15} fill={c.accent} />
      <Path d="M139 25v12M133 31h12" stroke="#FFFFFF" strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

/** "Illo board": a 2x2 board with one empty slot. */
export function IlloBoard() {
  const c = useColors();
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Rect x={34} y={14} width={63} height={63} rx={6} fill={c.border} />
      <Rect x={34} y={82} width={63} height={63} rx={6} fill={c.border} />
      <Rect x={102} y={14} width={63} height={63} rx={6} fill={c.textTertiary} />
      <Rect x={102.75} y={82.75} width={62.5} height={62.5} rx={6} fill={c.surface} stroke={c.border} strokeWidth={1.5} />
      <Circle cx={134} cy={114} r={5} fill={c.accent} />
    </Svg>
  );
}

/** "Illo search": a lens over three cards. The bg-coloured strokes cut the gap that puts it in front. */
export function IlloSearch() {
  const c = useColors();
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Rect x={15} y={51} width={54} height={65} rx={6} fill={c.border} />
      <Rect x={72} y={51} width={55} height={65} rx={6} fill={c.textTertiary} />
      <Rect x={131} y={51} width={54} height={65} rx={6} fill={c.border} />
      <Line x1={77} y1={82} x2={24} y2={126} stroke={c.bg} strokeWidth={16} strokeLinecap="round" />
      <Circle cx={100} cy={62.5} r={37} fill={c.bg} />
      <Line x1={77} y1={82} x2={24} y2={126} stroke={c.textPrimary} strokeWidth={10} strokeLinecap="round" />
      <Circle cx={100} cy={62.5} r={32} fill={c.surface} stroke={c.textPrimary} strokeWidth={5.5} />
      <Circle cx={100} cy={62.5} r={28.5} fill="none" stroke={c.border} strokeWidth={1.5} />
      <Circle cx={100} cy={62.5} r={2} fill={c.accent} />
    </Svg>
  );
}

/** "Illo clipboard": an empty clip board, its page corner folded in cobalt. */
export function IlloClipboard() {
  const c = useColors();
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Rect x={49} y={20} width={103} height={126} rx={6} fill={c.border} />
      <Path d="M58 35.5H143V118.5L124.2 137.2H58Z" fill={c.surface} />
      <Path d="M124.2 118.5H143L124.2 137.2Z" fill={c.accent} />
      <Rect x={71.4} y={65.6} width={57.2} height={4} rx={2} fill={c.textTertiary} />
      <Rect x={71.4} y={78.5} width={57.2} height={4} rx={2} fill={c.textTertiary} />
      <Rect x={71.4} y={91.3} width={42.8} height={4} rx={2} fill={c.textTertiary} />
      <Circle cx={100} cy={24} r={10} fill={c.textPrimary} />
      <Rect x={77} y={24} width={46} height={16} rx={3} fill={c.textPrimary} />
      <Circle cx={100} cy={21.5} r={3} fill={c.surface} />
    </Svg>
  );
}

/** Entering animation: opacity plus a rise, ease-out (motion-spec 2.7). dy 0 gives a plain fade. */
export const rise = (dy: number, duration: number, delay = 0) => () => {
  'worklet';
  const to = (v: number) => withDelay(delay, withTiming(v, { duration, easing: ease.out, reduceMotion: ReduceMotion.Never }));
  return {
    initialValues: { opacity: 0, transform: [{ translateY: dy }] },
    animations: { opacity: to(1), transform: [{ translateY: to(0) }] },
  };
};

/** Rises 8dp over 300ms the first time `id` ever shows, never on return visits (motion-spec 2.7). */
export function FirstRise({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const key = `seen:${id}`;
  const [first] = useState(() => !Storage.getItemSync(key));
  useEffect(() => { if (first) Storage.setItemSync(key, '1'); }, [first, key]);
  return <Animated.View entering={first ? rise(reduced ? 0 : 8, 300) : undefined}>{children}</Animated.View>;
}

const ILLO = { board: IlloBoard, search: IlloSearch, clipboard: IlloClipboard };

/** A15 empty state: illustration, one line, an optional quiet button. */
export function EmptyState({ kind, line, action }: {
  kind: keyof typeof ILLO; line: string; action?: { label: string; onPress: () => void };
}) {
  const c = useColors();
  const Illo = ILLO[kind];
  return (
    <View style={styles.empty}>
      <FirstRise id={kind}><Illo /></FirstRise>
      <Text style={[ty.body, styles.line, { color: c.textPrimary }]}>{line}</Text>
      {action ? (
        <Press onPress={action.onPress} hitSlop={4} style={[styles.button, { backgroundColor: c.sunken }]}>
          <Text style={[ty.cardTitle, { color: c.textPrimary }]}>{action.label}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  line: { textAlign: 'center', maxWidth: 332 },
  button: { height: 40, paddingHorizontal: 16, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
