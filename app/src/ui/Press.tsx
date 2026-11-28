// Press feedback for every pressable (motion-spec 2.3): scale 0.97 in 120ms on
// touch down, back in 160ms, both ease-out; appears after 60ms so a fling
// across the grid doesn't light up every card. No ripple.
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { cssEase, t } from '../theme';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  style?: StyleProp<ViewStyle>; // on the scaling layer
  outerStyle?: StyleProp<ViewStyle>;
  children: ReactNode | ((pressed: boolean) => ReactNode);
};

export function Press({ style, outerStyle, children, ...rest }: Props) {
  return (
    <Pressable unstable_pressDelay={60} style={outerStyle} {...rest}>
      {({ pressed }) => <Scale pressed={pressed} style={style}>{typeof children === 'function' ? children(pressed) : children}</Scale>}
    </Pressable>
  );
}

export function Scale({ pressed, style, children }: { pressed: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [{ scale: pressed ? 0.97 : 1 }],
          transitionProperty: 'transform',
          transitionDuration: pressed ? t.pressDown : t.pressUp,
          transitionTimingFunction: cssEase.out,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
