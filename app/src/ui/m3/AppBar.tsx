// Top app bar (stash.pen "Top app bar · small" 64dp and "Top app bar · large" 152dp; MOBILE-PASS
// G1, G4). Large collapses into the small bar as the screen scrolls: the title block rides up 1:1
// with the content (M3 exit-until-collapsed) and the inline title fades in at the end. The bar
// fills with `surface` plus a hairline once content is under it, over t-micro. Everything runs on
// the UI thread from one scroll offset, see useAppBarScroll().
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cssEase, font, t, type as ty, useColors } from '../../theme';
import { IconButton } from './IconButton';

export const BAR_SMALL = 64;
// 112, M3's medium height: at 152 the title sat low under an empty 64dp row.
export const BAR_LARGE = 112;
/** How far the large bar scrolls before it is the small bar. */
export const BAR_COLLAPSE = BAR_LARGE - BAR_SMALL;

/** One scroll offset for the bar (and the extended FAB). Pass `onScroll` to an Animated.ScrollView,
 *  or to <Grid onScroll>; pass `scrollY` to <AppBar> and <Fab>. */
export function useAppBarScroll() {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  return { scrollY, onScroll };
}

/** Top padding for content under a floating bar (large, or small with `overlay`): the status bar,
 *  the bar, and the `below` row's height. Not needed for an in-flow small bar. */
export function useAppBarInset(variant: 'small' | 'large' = 'large', below = 0) {
  return useSafeAreaInsets().top + (variant === 'large' ? BAR_LARGE : BAR_SMALL) + below;
}

/** A string renders in the house style; a node (e.g. a rolling count) renders as given. A large bar
 *  draws its title twice (big, then inline once collapsed): a function gets `true` for the big one. */
type Title = ReactNode | ((big: boolean) => ReactNode);

type Props = {
  variant?: 'small' | 'large';
  title?: Title;
  /** Large only: one line under the large title ("42 items · updated 2h ago"). */
  supporting?: string;
  /** A contextual bar (Home's selection mode) that crossfades over this one in place: 180ms in,
   *  160ms out, ease-out (motion-spec 2.4). Collapse, fill and `below` stay shared. */
  context?: { visible: boolean; leading?: ReactNode; title?: Title; actions?: ReactNode };
  /** The 600 wordmark weight, for Home's "Stash". */
  wordmark?: boolean;
  /** Leading back arrow; `true` goes router.back(). */
  back?: boolean | (() => void);
  /** Custom leading button (e.g. a close X); wins over `back`. */
  leading?: ReactNode;
  /** Trailing IconButtons or a TextButton, in reading order. */
  actions?: ReactNode;
  /** Pinned under the bar (Home's filter chips); collapses with it and shares its fill. */
  below?: ReactNode;
  /** From useAppBarScroll(). Without it the bar never collapses or fills. */
  scrollY?: SharedValue<number>;
  /** Small only: transparent over a hero, and the title shows only once the bar fills. */
  overlay?: boolean;
  /** Scroll offset past which the bar fills. Default 0 (small) or BAR_COLLAPSE (large); for
   *  `overlay`, the hero's height minus the bar's. */
  fillAt?: number;
};

/** Large and overlay bars float over the content (pad it by useAppBarInset); small sits in flow. */
export function AppBar({ variant = 'small', title, supporting, wordmark, back, leading, actions, below, scrollY, overlay = false, fillAt, context }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const large = variant === 'large';
  const at = fillAt ?? (large ? BAR_COLLAPSE : 0);
  const still = useSharedValue(0);
  const y = scrollY ?? still;

  // M3 switches the container colour when content goes under the bar; a timed fade, not scroll-linked.
  const fill = useSharedValue(0);
  useAnimatedReaction(
    () => y.get() > at,
    (on, was) => {
      if (on !== was) fill.set(withTiming(on ? 1 : 0, { duration: t.micro }));
    },
  );

  const travel = useAnimatedStyle(() => ({
    transform: [{ translateY: large ? -Math.min(Math.max(y.get(), 0), BAR_COLLAPSE) : 0 }],
  }));
  const pinned = useAnimatedStyle(() => ({
    transform: [{ translateY: large ? Math.min(Math.max(y.get(), 0), BAR_COLLAPSE) : 0 }],
  }));
  const filled = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const bigTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [0, BAR_COLLAPSE * 0.6], [1, 0], Extrapolation.CLAMP),
  }));
  const smallTitle = useAnimatedStyle(() => ({
    opacity: large
      ? interpolate(y.get(), [BAR_COLLAPSE * 0.7, BAR_COLLAPSE], [0, 1], Extrapolation.CLAMP)
      : overlay ? fill.get() : 1,
  }));

  const lead = leading ?? (back
    ? <IconButton icon={ArrowLeft} label="Back" onPress={typeof back === 'function' ? back : () => router.back()} />
    : null);
  const text = (value: Title, big: boolean, style: object, lines: number) => {
    const node = typeof value === 'function' ? value(big) : value;
    return typeof node === 'string'
      ? <Text numberOfLines={lines} accessibilityRole="header" style={[style, { color: c.textPrimary }]}>{node}</Text>
      : node;
  };
  const on = !!context?.visible;
  // Both layers stay mounted so they can crossfade; the hidden one takes no taps and no TalkBack.
  const layer = (shown: boolean) => ({
    pointerEvents: shown ? 'auto' as const : 'none' as const,
    importantForAccessibility: shown ? 'auto' as const : 'no-hide-descendants' as const,
    style: { opacity: shown ? 1 : 0, transitionProperty: 'opacity' as const, transitionDuration: on ? 180 : 160, transitionTimingFunction: cssEase.out },
  });
  const row = (l: ReactNode, value: Title, a: ReactNode, mark: boolean) => (
    <>
      {l}
      <Animated.View
        importantForAccessibility={large ? 'no-hide-descendants' : 'auto'}
        style={[styles.title, !l && styles.titleAlone, smallTitle]}
      >
        {text(value, false, mark ? [ty.title, { fontFamily: font.w600 }] : ty.title, 1)}
      </Animated.View>
      {a ? <View style={styles.actions}>{a}</View> : null}
    </>
  );
  const rowStyle = [styles.row, StyleSheet.absoluteFill, { paddingTop: insets.top }];

  return (
    <Animated.View
      style={[
        (large || overlay) && styles.floating,
        { paddingTop: insets.top + BAR_SMALL, backgroundColor: overlay ? 'transparent' : c.bg },
        travel,
      ]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border }, filled]} />
      {large ? (
        <Animated.View style={[styles.block, bigTitle]}>
          {context ? null : text(title, true, wordmark ? ty.wordmark : ty.display, supporting ? 1 : 2)}
          {context ? (
            <View>
              <Animated.View {...layer(!on)}>{text(title, true, wordmark ? ty.wordmark : ty.display, supporting ? 1 : 2)}</Animated.View>
              <Animated.View {...layer(on)} style={[styles.over, layer(on).style]}>{text(context.title, true, ty.display, 1)}</Animated.View>
            </View>
          ) : null}
          {supporting ? <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{supporting}</Text> : null}
        </Animated.View>
      ) : null}
      {below}
      {/* Last, so the title block slides under it. */}
      <Animated.View pointerEvents="box-none" style={[styles.pinned, { height: insets.top + BAR_SMALL }, pinned]}>
        {context ? (
          <>
            <Animated.View {...layer(!on)} style={[rowStyle, layer(!on).style]}>{row(lead, title, actions, !!wordmark)}</Animated.View>
            <Animated.View {...layer(on)} style={[rowStyle, layer(on).style]}>{row(context.leading, context.title, context.actions, false)}</Animated.View>
          </>
        ) : (
          <View style={rowStyle}>{row(lead, title, actions, !!wordmark)}</View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floating: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  pinned: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  title: { flex: 1 },
  titleAlone: { marginLeft: 12 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  // flex-end: a supporting line grows the block upward, still clear of the back arrow's row.
  block: { height: BAR_COLLAPSE, justifyContent: 'flex-end', gap: 4, paddingHorizontal: 16, paddingBottom: 8 },
  // The contextual title sits over the normal one, bottom-aligned.
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
