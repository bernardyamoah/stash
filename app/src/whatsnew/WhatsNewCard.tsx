// C · Card on Home (stash.pen "What's new variants · phone", picked 30 Nov 2026): after an update, a card at the
// top of Home until it's opened or closed. See opens the pages (app/whats-new.tsx, B · One at a time).
import { router } from 'expo-router';
import { Gift, X } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { ease, radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { useUpdate } from '../update/store';
import { markSeen, useUnseen } from './seen';

export function WhatsNewCard() {
  const c = useColors();
  const reduced = useReducedMotion();
  const { installed } = useUpdate();
  const release = useUnseen(installed);
  if (!release) return null;
  const more = release.notes.length - 1;
  const enter = reduced
    ? FadeIn.duration(220).easing(ease.out).reduceMotion(ReduceMotion.Never)
    : FadeInUp.withInitialValues({ translateY: -8 }).duration(220).easing(ease.out).reduceMotion(ReduceMotion.Never);
  return (
    <Animated.View entering={enter} exiting={FadeOut.duration(150).easing(ease.out).reduceMotion(ReduceMotion.Never)} style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: c.sunken }]}>
        <View style={[styles.tile, { backgroundColor: c.surface }]}><Gift size={20} color={c.textPrimary} strokeWidth={1.75} /></View>
        <View style={styles.text}>
          <Text numberOfLines={1} style={[ty.cardTitle, { color: c.textPrimary }]}>What's new in {release.version}</Text>
          <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{release.notes[0].title}{more ? ` and ${more} more` : ''}</Text>
        </View>
        <Press onPress={() => { markSeen(release.version); router.push('/whats-new'); }} hitSlop={{ top: 6, bottom: 6 }} style={[styles.see, { backgroundColor: c.ink }]}>
          <Text style={[ty.cardTitle, { color: c.onInk }]}>See</Text>
        </Press>
        <Press onPress={() => markSeen(release.version)} hitSlop={{ top: 6, bottom: 6, left: 4, right: 12 }} accessibilityLabel="Dismiss" style={styles.dismiss}>
          <X size={18} color={c.textSecondary} strokeWidth={1.75} />
        </Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 8 },
  card: { borderRadius: radius.card, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 48, height: 48, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  see: { height: 36, paddingHorizontal: 14, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  dismiss: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
});
