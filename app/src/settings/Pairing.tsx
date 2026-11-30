// Pairing pieces shared with the desktop app: the code boxes and the sync line. The phone's
// pairing screens (app/pair/*) and their parts (PairKit.tsx) keep the camera and QR code out of
// the desktop bundle.
import Constants from 'expo-constants';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { timeAgo } from '../sources';
import { type Pairing, savedName } from '../sync';
import { normalizeCode } from '../sync/engine';
import { friendlyName } from './pairlink';
import { ease, font, radius, useColors } from '../theme';

const sys = (Platform.constants ?? {}) as { Brand?: string; Model?: string };
/** This device's name: the one given in Devices, else a friendly one from the system. */
export const deviceName = () => savedName() || friendlyName(Constants.deviceName, sys.Brand, sys.Model);
/** The hardware model code Android reports, for the Devices page's "This phone · …" line. */
export const deviceModel = () => sys.Model?.trim() || null;

/** "just now", "5m ago", "3 Nov". */
export function ago(t: number, now = Date.now()) {
  const a = timeAgo(t, now);
  return a === 'now' ? 'just now' : /\d[mhd]$/.test(a) ? `${a} ago` : a;
}

/** "Synced · just now", "Synced · 5m ago", "Not synced". */
export function syncLine(p: Extract<Pairing, { state: 'paired' }>, now = Date.now()) {
  if (p.error) return 'Not synced';
  return p.lastSync ? `Synced · ${ago(p.lastSync, now)}` : 'Syncing';
}

/**
 * DESIGN.md "Pairing code" (A21c): eight JetBrains Mono boxes in two groups of four, a cobalt caret in the
 * next box. Editable when given onChange. `error`: a wrong code outlines the boxes in red and shakes the
 * row 3 times over 300ms (motion-spec 3.8); with reduced motion only the outline shows.
 */
/** `length` 16 is a recovery code: two rows of the same two groups. */
export function CodeBoxes({ value, onChange, onSubmit, error, autoFocus, length = 8 }: {
  value: string; onChange?: (v: string) => void; onSubmit?: () => void; error?: boolean; autoFocus?: boolean; length?: 8 | 16;
}) {
  const c = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState(false);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!error) return;
    const go = (to: number, duration: number) => withTiming(to, { duration, easing: ease.inOut });
    x.set(withRepeat(withSequence(go(-4, 25), go(4, 50), go(0, 25)), 3));
  }, [error]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const at = Math.min(value.length, length - 1);
  const box = (i: number) => {
    const active = !!onChange && focus && i === at;
    return (
      <View
        key={i}
        style={[styles.box, { backgroundColor: c.sunken, borderColor: error ? c.danger : active ? c.accent : 'transparent' }]}
      >
        {value[i] ? <Text style={[styles.boxChar, { color: c.textPrimary }]}>{value[i]}</Text>
          : active ? <View style={[styles.caret, { backgroundColor: c.accent }]} /> : null}
      </View>
    );
  };
  const boxes = (
    <Animated.View style={[styles.rows, shake]} pointerEvents="none">
      {Array.from({ length: length / 8 }, (_, r) => (
        <View key={r} style={styles.code}>
          <View style={styles.group}>{[0, 1, 2, 3].map((i) => box(r * 8 + i))}</View>
          <View style={styles.group}>{[4, 5, 6, 7].map((i) => box(r * 8 + i))}</View>
        </View>
      ))}
    </Animated.View>
  );
  if (!onChange) {
    return <View accessible accessibilityLabel={`Code ${value.split('').join(' ')}`}>{boxes}</View>;
  }
  // One real input laid over the boxes: typing, deleting and pasting "ABCD-EFGH" all work natively.
  return (
    <Pressable onPress={() => input.current?.focus()}>
      {boxes}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => onChange(normalizeCode(t, length))}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onSubmitEditing={onSubmit}
        submitBehavior={onSubmit ? 'submit' : undefined}
        returnKeyType="done"
        autoFocus={autoFocus}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        caretHidden
        accessibilityLabel={length === 16 ? 'Recovery code, 16 characters' : 'Pairing code, 8 characters'}
        style={[StyleSheet.absoluteFill, { opacity: 0 }]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 12 },
  code: { flexDirection: 'row', gap: 24 },
  group: { flex: 1, flexDirection: 'row', gap: 6 },
  box: { flex: 1, height: 56, borderRadius: radius.input, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: font.mono, fontSize: 24, lineHeight: 32, includeFontPadding: false },
  caret: { width: 2, height: 26, borderRadius: 1 },
});
