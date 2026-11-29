// Full-bleed M3 lists (MOBILE-PASS G2): stash.pen "List subheader", "List row · 56" and
// "List row · 72", plus the 1px section divider the Settings frames draw. Rows label themselves
// with a leading icon, so there are no form labels and no boxes around groups.
import { Image } from 'expo-image';
import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type as ty, useColors } from '../../theme';
import { Press } from '../Press';
import { SwitchFace } from './Switch';

/** 48dp section heading, 14/550 text-secondary, nothing boxed under it. */
export function ListSubheader({ title }: { title: string }) {
  const c = useColors();
  return (
    <View style={styles.subheader}>
      <Text numberOfLines={1} accessibilityRole="header" style={[ty.subheader, { color: c.textSecondary }]}>{title}</Text>
    </View>
  );
}

/** The hairline between list sections (8dp above and below). */
export function ListDivider() {
  const c = useColors();
  return <View style={styles.divider}><View style={[styles.line, { backgroundColor: c.border }]} /></View>;
}

type RowProps = {
  title: string;
  supporting?: string;
  /** Leading 20dp Lucide icon in text-secondary (danger when `danger`). */
  icon?: LucideIcon;
  /** Custom leading, e.g. <ListThumb>; wins over `icon`. */
  leading?: ReactNode;
  /** Trailing value before the chevron ("Auto"). */
  value?: string;
  chevron?: boolean;
  /** A trailing switch; the whole row toggles it. */
  toggle?: { value: boolean; onValueChange: (next: boolean) => void };
  /** Any other trailing node: a TextButton, a checkbox. */
  trailing?: ReactNode;
  /** 56 one line, 72 two lines, 88 with a two-line supporting text. Default 56, or 72 with `supporting`. */
  height?: 56 | 72 | 88;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Destructive rows ("Move to Trash"): title and icon in `danger`. */
  danger?: boolean;
  disabled?: boolean;
  /** Overrides the read-out name when the title alone is ambiguous. */
  accessibilityLabel?: string;
  /** Makes the row a checkbox for TalkBack (board picker); draw the box in `trailing`. */
  checked?: boolean;
};

export function ListRow({
  title, supporting, icon: Icon, leading, value, chevron, toggle, trailing, height, onPress, onLongPress, danger, disabled, accessibilityLabel, checked,
}: RowProps) {
  const c = useColors();
  const h = height ?? (supporting ? 72 : 56);
  const tint = danger ? c.danger : c.textSecondary;
  const press = toggle ? () => toggle.onValueChange(!toggle.value) : onPress;
  const body = (
    <>
      {leading ?? (Icon ? <Icon size={20} color={tint} strokeWidth={1.75} /> : null)}
      <View style={styles.text}>
        <Text numberOfLines={1} style={[ty.body, { color: danger ? c.danger : c.textPrimary }]}>{title}</Text>
        {supporting ? (
          <Text numberOfLines={h === 88 ? 2 : 1} style={[ty.supporting, { color: c.textSecondary }]}>{supporting}</Text>
        ) : null}
      </View>
      {value || chevron || trailing || toggle ? (
        <View style={styles.trailing}>
          {value ? <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{value}</Text> : null}
          {trailing}
          {toggle ? <SwitchFace value={toggle.value} /> : null}
          {chevron ? <ChevronRight size={20} color={c.textTertiary} strokeWidth={1.75} /> : null}
        </View>
      ) : null}
    </>
  );
  const row = [styles.row, { height: h }, disabled && styles.disabled];
  if (!press && !onLongPress) return <View style={row}>{body}</View>;
  return (
    <Press
      onPress={press}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole={toggle ? 'switch' : checked !== undefined ? 'checkbox' : 'button'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={toggle ? { checked: toggle.value, disabled } : { checked, disabled }}
      style={row}
    >
      {body}
    </Press>
  );
}

/** A 56dp square leading for 72dp rows (board picker): an image with the 10% media edge, or a
 *  `sunken` square with an optional icon ("New board"). */
export function ListThumb({ uri, icon: Icon }: { uri?: string | null; icon?: LucideIcon }) {
  const c = useColors();
  return (
    <View style={[styles.thumb, { backgroundColor: c.sunken }]}>
      {uri ? (
        <>
          <Image source={{ uri }} recyclingKey={uri} contentFit="cover" style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outline, { borderColor: c.mediaOutline }]} />
        </>
      ) : Icon ? <Icon size={20} color={c.textSecondary} strokeWidth={1.75} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  subheader: { height: 48, paddingHorizontal: 16, justifyContent: 'center' },
  divider: { paddingVertical: 8 },
  line: { height: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  text: { flex: 1, gap: 2 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  disabled: { opacity: 0.4 },
  thumb: { width: 56, height: 56, borderRadius: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  outline: { borderRadius: 8, borderWidth: 1 },
});
