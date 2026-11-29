// stash.pen "Assist chip" ("+ Tag", MOBILE-PASS G3): sits after the tag chips and matches them,
// drawn at 30dp with a 48dp hit area (DESIGN.md "Tag chips"). Opening a field is the caller's job.
import { Plus } from 'lucide-react-native';
import { StyleSheet, Text } from 'react-native';
import { font, radius, useColors } from '../../theme';
import { Press } from '../Press';

export function AddTagChip({ onPress, label = 'Tag' }: { onPress: () => void; label?: string }) {
  const c = useColors();
  return (
    <Press onPress={onPress} hitSlop={9} accessibilityRole="button" accessibilityLabel="Add tag" style={[styles.chip, { borderColor: c.border }]}>
      <Plus size={16} color={c.textSecondary} strokeWidth={1.75} />
      <Text style={[styles.label, { color: c.textPrimary }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  chip: { height: 30, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 8, paddingRight: 12, gap: 4, flexDirection: 'row', alignItems: 'center' },
  // Same face as TagChip (item/TypeSheet.tsx).
  label: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
});
