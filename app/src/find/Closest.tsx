// Search B (stash.pen "AI search variants · phone", B · Closest, with why): the three saves nearest in meaning,
// each with what the AI saw in it as the reason, then "Also matching" over the masonry below.
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { Item } from '../db';
import { syncedMedia } from '../sync';
import { type as ty, useColors } from '../theme';
import { Media } from '../ui/Card';
import { ListSubheader } from '../ui/m3/List';
import { Press } from '../ui/Press';

export const why = (i: Item) => i.seen ?? i.title ?? i.text?.slice(0, 80) ?? i.source ?? '';

export function Closest({ items, more, onPress }: { items: Item[]; more: boolean; onPress: (i: Item) => void }) {
  const c = useColors();
  return (
    <View>
      <ListSubheader title="Closest" />
      <View style={styles.row}>
        {items.map((i) => (
          <Press key={i.id} onPress={() => onPress(i)} accessibilityLabel={why(i)} outerStyle={styles.cell}>
            {i.media ? (
              <Media uri={syncedMedia(i.media)} thumb={i.thumb} c={c} style={styles.pic} />
            ) : (
              <View style={[styles.pic, styles.words, { backgroundColor: c.sunken }]}>
                <Text numberOfLines={6} style={[ty.label, { color: c.textPrimary }]}>{i.title ?? i.text ?? ''}</Text>
              </View>
            )}
            {/* A text save already shows its words; the reason line is for pictures. */}
            {i.media ? <Text numberOfLines={2} style={[ty.supporting, { color: c.textSecondary }]}>{why(i)}</Text> : null}
          </Press>
        ))}
        {/* Fewer than three keep their width. */}
        {Array.from({ length: 3 - items.length }, (_, k) => <View key={k} style={styles.cell} />)}
      </View>
      {more ? <ListSubheader title="Also matching" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  cell: { flex: 1, gap: 6 },
  pic: { aspectRatio: 0.83 },
  words: { borderRadius: 14, padding: 10 },
  bar: { height: 10, borderRadius: 5 },
});

/** Search B states: while the library finds the closest saves, three tiles hold their place, pulsing on opacity only. */
export function ClosestSkeleton({ more }: { more: boolean }) {
  const c = useColors();
  const o = useSharedValue(1);
  useEffect(() => { o.set(withRepeat(withTiming(0.55, { duration: 1200, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.System }), -1, true)); }, []);
  const pulse = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <View accessibilityLabel="Finding the closest saves">
      <ListSubheader title="Closest" />
      <Animated.View style={[styles.row, pulse]}>
        {[0, 1, 2].map((k) => (
          <View key={k} style={styles.cell}>
            <View style={[styles.pic, { backgroundColor: c.sunken, borderRadius: 14 }]} />
            <View style={[styles.bar, { backgroundColor: c.sunken }]} />
            <View style={[styles.bar, { backgroundColor: c.sunken, width: `${45 + k * 12}%` }]} />
          </View>
        ))}
      </Animated.View>
      {more ? <ListSubheader title="Also matching" /> : null}
    </View>
  );
}
