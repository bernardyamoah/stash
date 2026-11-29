// The cobalt FAB (stash.pen "FAB", 56dp) and, with a `label`, the extended FAB (stash.pen
// "Extended FAB": icon + label, "New board"). It sits 16dp above the bottom nav and 16dp from the
// right edge (MOBILE-PASS G8). On Home it rides up with the snackbar (motion-spec 2.2) and fades
// out while selecting, when the selection rings own the screen's one cobalt.
// Given `scrollY`, the extended FAB folds to the 56dp FAB while the list scrolls down and opens
// again on the way up or at the top (Material 3). The fold is a crossfade at the right anchor:
// the pill fades and shrinks to 0.92 towards its trailing edge while the 56dp FAB fades in, so
// only transform and opacity animate (motion-spec 5.10). Reduced motion: opacity only.
import { Plus, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { cssEase, ease, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { fabLift } from '../ui/Snackbar';

/** Default `bottom`: 16dp above the bottom nav, for a tab screen (it ends at the nav's top). */
export const FAB_GAP = 16;
const SIZE = 56;

type Props = {
  onPress: () => void;
  /** Turns it into the extended FAB; also the accessibility label. */
  label?: string;
  icon?: LucideIcon;
  /** Distance from the screen's bottom edge. A screen without the nav passes insets.bottom + 16. */
  bottom?: number;
  hidden?: boolean;
  /** Rise with the snackbar. */
  lift?: boolean;
  /** Extended FAB only: from useAppBarScroll(); folds on scroll down. */
  scrollY?: SharedValue<number>;
};

export function Fab({ onPress, label, icon: Icon = Plus, bottom = FAB_GAP, hidden = false, lift = false, scrollY }: Props) {
  const c = useColors();
  const reduced = useReducedMotion();
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: lift ? -fabLift.get() : 0 }] }));

  const open = useSharedValue(1); // 1 extended, 0 folded
  const want = useSharedValue(1);
  const [folded, setFolded] = useState(false); // which face takes taps and TalkBack
  useAnimatedReaction(
    () => scrollY?.get() ?? 0,
    (y, prev) => {
      if (prev === null || !label) return;
      const d = y - prev;
      const next = y <= 8 || d < -4 ? 1 : d > 4 ? 0 : want.get();
      if (next === want.get()) return;
      want.set(next);
      // Reduced motion drops the scale below; the fade always runs.
      open.set(withTiming(next, { duration: next ? 200 : 160, easing: ease.out, reduceMotion: ReduceMotion.Never }));
      scheduleOnRN(setFolded, next === 0);
    },
  );
  const pill = useAnimatedStyle(() => ({ opacity: open.get(), transform: [{ scale: reduced ? 1 : 0.92 + 0.08 * open.get() }] }));
  const small = useAnimatedStyle(() => ({ opacity: 1 - open.get() }));

  const face = { backgroundColor: c.accent, boxShadow: `0 6px 16px ${c.accent}40` };
  const icon = <Icon size={24} color="#FFFFFF" strokeWidth={1.75} />;
  const button = (on: boolean, style: StyleProp<ViewStyle>, child: ReactNode) => (
    <Press
      onPress={onPress}
      disabled={!on}
      accessibilityLabel={label ?? 'Add'}
      accessibilityRole="button"
      importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}
      style={style}
    >
      {child}
    </Press>
  );

  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[styles.fab, { bottom }, rise]}>
      <Animated.View
        pointerEvents="box-none"
        style={{ opacity: hidden ? 0 : 1, transitionProperty: 'opacity', transitionDuration: hidden ? 200 : 160, transitionTimingFunction: cssEase.out }}
      >
        {label ? (
          <View pointerEvents="box-none">
            <Animated.View pointerEvents={folded ? 'none' : 'auto'} style={[styles.anchor, pill]}>
              {button(!folded, [styles.extended, face], <>{icon}<Text numberOfLines={1} style={[ty.button, styles.label]}>{label}</Text></>)}
            </Animated.View>
            <Animated.View pointerEvents={folded ? 'auto' : 'none'} style={[styles.small, small]}>
              {button(folded, [styles.face, face], icon)}
            </Animated.View>
          </View>
        ) : (
          button(true, [styles.face, face], icon)
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16 },
  face: { width: SIZE, height: SIZE, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  // Shrinks towards the right edge, where the folded FAB sits.
  anchor: { transformOrigin: 'right center' },
  small: { position: 'absolute', right: 0, bottom: 0 },
  extended: { height: SIZE, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 20 },
  label: { color: '#FFFFFF' },
});
