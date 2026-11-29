// 56dp top app bar for pushed screens: back arrow, optional title, trailing actions.
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type as ty, useColors } from '../theme';
import { Press } from './Press';

export function TopBar({ title, right, onBack = () => router.back() }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top, height: 56 + insets.top }]}>
      <Press onPress={onBack} accessibilityLabel="Back" hitSlop={8} style={styles.icon}>
        <ArrowLeft size={22} color={c.textPrimary} strokeWidth={1.75} />
      </Press>
      {title ? <Text numberOfLines={1} style={[ty.title, styles.title, { color: c.textPrimary }]}>{title}</Text> : <View style={{ flex: 1 }} />}
      <View style={styles.right}>{right}</View>
    </View>
  );
}

/** A 40dp icon button with a 48dp hit area (DESIGN.md touch targets). */
export function IconButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return <Press onPress={onPress} accessibilityLabel={label} hitSlop={4} style={styles.icon}>{children}</Press>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', margin: 4 },
  title: { flex: 1, marginLeft: 4 },
  right: { flexDirection: 'row', alignItems: 'center' },
});
