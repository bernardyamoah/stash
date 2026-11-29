// stash.pen "Text button" (DESIGN.md "Quiet" button): a 14/450 label, 40dp tall with a 48dp hit
// area (MOBILE-PASS G5). `danger` is for destructive actions only ("Empty Trash").
import { StyleSheet, Text } from 'react-native';
import { radius, type as ty, useColors } from '../../theme';
import { Press } from '../Press';

type Props = {
  label: string;
  onPress: () => void;
  /** secondary (default, text-secondary), primary (text-primary) or danger. */
  tone?: 'secondary' | 'primary' | 'danger';
  disabled?: boolean;
};

export function TextButton({ label, onPress, tone = 'secondary', disabled }: Props) {
  const c = useColors();
  const color = tone === 'danger' ? c.danger : tone === 'primary' ? c.textPrimary : c.textSecondary;
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Text numberOfLines={1} style={[ty.cardTitle, { color }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  button: { height: 40, minWidth: 48, borderRadius: radius.button, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
