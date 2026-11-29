// Press feedback for every pressable (motion-spec 2.3): scale 0.97 in 120ms on
// touch down, back in 160ms, both ease-out; appears after 60ms so a fling
// across the grid doesn't light up every card. No ripple.
import { useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { cssEase, t } from '../theme';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  style?: StyleProp<ViewStyle>; // on the scaling layer
  outerStyle?: StyleProp<ViewStyle>;
  children: ReactNode | ((pressed: boolean) => ReactNode);
};

export function Press({ style, outerStyle, children, onLongPress, onPressOut, ...rest }: Props) {
  const [held, setHeld] = useState(false);
  return (
    <Pressable
      unstable_pressDelay={60}
      delayLongPress={400}
      style={outerStyle}
      onLongPress={onLongPress && ((e) => { setHeld(true); onLongPress(e); })}
      onPressOut={(e) => { setHeld(false); onPressOut?.(e); }}
      {...rest}
    >
      {({ pressed }) => (
        <Scale pressed={pressed && !held} hold={!!onLongPress} style={style}>
          {typeof children === 'function' ? children(pressed) : children}
        </Scale>
      )}
    </Pressable>
  );
}

export function Scale({ pressed, hold, style, children }: { pressed: boolean; hold?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  // A long-pressable squeezes to 0.96 linearly (time passing); everything else presses to 0.97.
  const down = hold ? { scale: 0.96, ms: 400, fn: 'linear' as const } : { scale: 0.97, ms: t.pressDown, fn: cssEase.out };
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [{ scale: pressed ? down.scale : 1 }],
          transitionProperty: 'transform',
          transitionDuration: pressed ? down.ms : t.pressUp,
          transitionTimingFunction: pressed ? down.fn : cssEase.out,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
