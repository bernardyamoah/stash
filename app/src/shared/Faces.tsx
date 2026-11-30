// Shared boards (DESIGN.md Shared boards): overlapping initials on ink tints. No accounts, so no photos.
import { StyleSheet, Text, View } from 'react-native';
import { type Colors, type as ty, useColors } from '../theme';

// Four steps of the one ink, picked by name so a person keeps their tint.
const tint = (name: string, c: Colors) => {
  const steps = [c.border, c.sunken, `${c.textTertiary}40`, `${c.textTertiary}66`];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return steps[h % steps.length];
};

const initial = (name: string) => Array.from(name.trim() || '?')[0].toUpperCase();

export function Face({ name, size, ring }: { name: string; size: number; ring?: string }) {
  const c = useColors();
  return (
    <View
      style={[styles.face, {
        width: size, height: size, borderRadius: size / 2, backgroundColor: tint(name, c),
        borderWidth: ring ? 2 : 0, borderColor: ring,
      }]}
    >
      <Text style={[ty.labelStrong, { fontSize: Math.round(size * 0.42), lineHeight: Math.round(size * 0.5), color: c.textPrimary }]}>{initial(name)}</Text>
    </View>
  );
}

/** Up to four faces, each tucked 8px under the one before. */
export function Faces({ names, size = 28, ring }: { names: string[]; size?: number; ring?: string }) {
  const c = useColors();
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {names.slice(0, 4).map((n, i) => (
        <View key={`${n}${i}`} style={{ marginLeft: i ? -8 : 0 }}>
          <Face name={n} size={size + 4} ring={ring ?? c.bg} />
        </View>
      ))}
    </View>
  );
}

/** "Ama, Kofi, Esi and you", owner and others first. */
export function namesLine(names: string[], meName = 'you') {
  const others = names.filter((n) => n !== meName);
  if (!others.length) return 'Just you';
  if (others.length <= 3) return `${others.join(', ')} and ${meName}`;
  return `${others.slice(0, 2).join(', ')} and ${others.length - 2} more`;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  face: { alignItems: 'center', justifyContent: 'center' },
});
