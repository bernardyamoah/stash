// stash.pen "Icon button": a 24dp Lucide icon centred in a 48dp target, reached by layout, not
// hitSlop (MOBILE-PASS G5). No container colour: the house press scale is the feedback.
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '../../theme';
import { Press } from '../Press';

type Props = {
  /** Read by TalkBack; also names the action, so keep it a verb or noun ("Back", "More"). */
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  /** Defaults to text-primary. */
  color?: string;
  disabled?: boolean;
  /** Replaces the icon, e.g. for an icon swap; keep it 24dp. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({ label, onPress, icon: Icon, color, disabled, children, style }: Props) {
  const c = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.button, disabled && styles.disabled, style]}
    >
      {children ?? (Icon ? <Icon size={24} color={color ?? c.textPrimary} strokeWidth={1.75} /> : null)}
    </Press>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
