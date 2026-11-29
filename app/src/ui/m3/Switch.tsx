// The settings toggle (stash.pen "Switch on" in "List row · 72"): a 52 × 32 track. On is the
// cobalt track with a 24dp white thumb; off is `sunken` with an outline and a 16dp thumb. The
// thumb slides over 160ms ease-out and the track colour changes over t-micro (motion-spec 3.5).
// Not a native Switch: Android's draws the older Material shape.
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cssEase, radius, t, useColors } from '../../theme';
import { Press } from '../Press';

type Props = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  /** Name it when the switch stands alone; inside a ListRow the row carries the label. */
  label?: string;
  disabled?: boolean;
};

export function Switch({ value, onValueChange, label, disabled }: Props) {
  return (
    <Press
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      style={disabled && styles.disabled}
    >
      <SwitchFace value={value} />
    </Press>
  );
}

/** The track alone, for a row that owns the press (ListRow `switch`). */
export function SwitchFace({ value }: { value: boolean }) {
  const c = useColors();
  return (
    <Animated.View
      style={[
        styles.track,
        {
          backgroundColor: value ? c.accent : c.sunken,
          borderColor: value ? c.accent : c.textSecondary,
          transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: t.micro, transitionTimingFunction: 'ease',
        },
      ]}
    >
      <Animated.View
        style={{
          transform: [{ translateX: value ? 20 : 0 }, { scale: value ? 1 : 16 / 24 }],
          transitionProperty: 'transform', transitionDuration: 160, transitionTimingFunction: cssEase.out,
        }}
      >
        <View style={[styles.thumb, { backgroundColor: value ? '#FFFFFF' : c.textSecondary }]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: { width: 52, height: 32, borderRadius: radius.pill, borderWidth: 2, padding: 2, justifyContent: 'center' },
  thumb: { width: 24, height: 24, borderRadius: 12 },
  disabled: { opacity: 0.4 },
});
