// Small pieces shared by item detail (A06) and the reader (A10).
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { subscribe } from '../db';
import { font, spring, useColors } from '../theme';
import { Press } from '../ui/Press';

/** Re-reads from the db whenever anything is saved, edited or trashed. */
export function useLive<T>(read: () => T, deps: unknown[]): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    setValue(read());
    return subscribe(() => setValue(read()));
  }, deps);
  return value;
}

/** Contextual icon swap (motion-spec 1): the new icon 0.9 to 1 with opacity, the old one the reverse,
 *  stacked so nothing shifts, on spring-snap. Reduced motion keeps the opacity only.
 *  shortcut: no 4px blur; RN's filter blur isn't animatable from Reanimated styles yet. */
export function Swap({ on, off, onNode }: { on: boolean; off: ReactNode; onNode: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => { p.set(withSpring(on ? 1 : 0, { ...spring.snap, reduceMotion: ReduceMotion.Never })); }, [on]);
  const a = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ scale: reduced ? 1 : 1 - 0.1 * p.get() }] }));
  const b = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }] }));
  return (
    <View>
      <Animated.View style={a}>{off}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, b]}>{onNode}</Animated.View>
    </View>
  );
}

/** "Type and tags", "Boards", "Note": the 12px section label from stash.pen. */
export function SectionLabel({ children }: { children: string }) {
  const c = useColors();
  return <Text style={{ fontFamily: font.w450, fontSize: 12, lineHeight: 15, letterSpacing: 0.24, color: c.textSecondary }}>{children}</Text>;
}

/** The ink button (DESIGN.md button-primary at Android height). One per view. */
export function PrimaryButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: ReactNode }) {
  const c = useColors();
  return (
    <Press onPress={onPress} style={[styles.primary, { backgroundColor: c.ink }]}>
      <Text style={{ fontFamily: font.w450, fontSize: 15, lineHeight: 20, color: c.onInk }}>{label}</Text>
      {icon}
    </Press>
  );
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const fullDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  primary: { height: 48, borderRadius: 10, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
