// stash.pen "Bottom app bar" (item detail, MOBILE-PASS G7): icon actions on the left, the screen's
// one ink primary action on the right. 80dp above the gesture inset, `surface` with a top hairline.
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, type as ty, useColors } from '../../theme';
import { Press } from '../Press';

type Props = {
  /** IconButtons, left-aligned. */
  actions?: ReactNode;
  primary?: { label: string; icon?: LucideIcon; onPress: () => void };
};

export function BottomAppBar({ actions, primary }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const Icon = primary?.icon;
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: insets.bottom, height: 80 + insets.bottom }]}>
      {actions}
      <View style={styles.spacer} />
      {primary ? (
        <Press onPress={primary.onPress} accessibilityRole="button" style={[styles.primary, { backgroundColor: c.ink }, !Icon && { paddingLeft: 20 }]}>
          {Icon ? <Icon size={20} color={c.onInk} strokeWidth={1.75} /> : null}
          <Text numberOfLines={1} style={[ty.button, { color: c.onInk }]}>{primary.label}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 16, borderTopWidth: 1 },
  spacer: { flex: 1 },
  primary: { height: 52, borderRadius: radius.button, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 20 },
});
