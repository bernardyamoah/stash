// Popover anchored under a top-right trigger: the A06c more menu and the A10 text size panel.
// Grows from its trigger (origin top right): scale 0.96 to 1 plus opacity over t-pop ease-out,
// closes on opacity alone in 120ms (motion-spec 3.5). Reduced motion: a 200ms fade, no scale.
// Render it as a direct child of the screen's root view so its exit animation can run.
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, Keyframe, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { ease, font, t, useColors } from '../theme';
import { Press } from '../ui/Press';

const popIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.96 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: ease.out },
}).duration(t.pop);
const fadeIn = FadeIn.duration(200).reduceMotion(ReduceMotion.Never);
const out = FadeOut.duration(120).reduceMotion(ReduceMotion.Never);

type Props = { visible: boolean; onClose: () => void; top: number; right?: number; width: number; padding?: number; radius?: number; bordered?: boolean; children: ReactNode };

export function Popover({ visible, onClose, top, right = 16, width, padding = 0, radius = 14, bordered, children }: Props) {
  const c = useColors();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (onClose(), true));
    return () => sub.remove();
  }, [visible, onClose]);
  if (!visible) return null;
  return (
    <>
      <Pressable style={[StyleSheet.absoluteFill, styles.over]} onPress={onClose} accessibilityLabel="Close menu" />
      <Animated.View
        entering={reduced ? fadeIn : popIn}
        exiting={out}
        style={[styles.card, { top, right, width, padding, borderRadius: radius, backgroundColor: c.surfaceRaised, borderColor: c.border, borderWidth: bordered ? 1 : 0 }]}
      >
        {children}
      </Animated.View>
    </>
  );
}

export type MenuItem = { label: string; icon: LucideIcon; onPress: () => void; danger?: boolean } | 'separator';

/** A06c rows: 18px icon, 15px label, 48dp tall; the destructive row in danger. */
export function MenuList({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  const c = useColors();
  return (
    <View style={{ paddingVertical: 8 }} accessibilityRole="menu">
      {items.map((it, i) => it === 'separator' ? (
        <View key={i} style={{ paddingVertical: 8 }}><View style={{ height: 1, backgroundColor: c.border }} /></View>
      ) : (
        <Press key={it.label} accessibilityRole="menuitem" onPress={() => { onClose(); it.onPress(); }} style={styles.row}>
          <it.icon size={18} color={it.danger ? c.danger : c.textSecondary} strokeWidth={1.75} />
          <Text style={{ fontFamily: font.w400, fontSize: 15, lineHeight: 19, color: it.danger ? c.danger : c.textPrimary }}>{it.label}</Text>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { zIndex: 2 }, // above the floating app bar (zIndex 1) whose button opened it
  card: { position: 'absolute', zIndex: 2, transformOrigin: 'top right', boxShadow: '0 12px 32px rgba(13,13,18,0.16)' }, // Float shadow
  row: { height: 48, paddingHorizontal: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
});
