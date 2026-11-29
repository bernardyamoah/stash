// Spot illustrations from stash.pen (Empty states · illustrations v2) in the theme's colours, so dark mode follows.
// The drawings live in IlloArt.tsx. Also the shared empty state (A15) and its entrance.
import { Storage } from 'expo-sqlite/kv-store';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated';
import { ease, radius, type as ty, useColors } from '../theme';
import { BoardArt, ClipboardArt, FilterArt, HomeArt, SearchArt, TrashArt } from './IlloArt';
import { Press } from './Press';

export const IlloHome = () => <HomeArt c={useColors()} />;
/** "Illo board": a stack of board covers, the front one with an open slot. */
export const IlloBoard = () => <BoardArt c={useColors()} />;
/** "Illo search": a lens over three cards. */
export const IlloSearch = () => <SearchArt c={useColors()} />;
/** "Illo clipboard": a clip board holding one page, its corner folded in cobalt. */
export const IlloClipboard = () => <ClipboardArt c={useColors()} />;
/** "Illo filter": filter chips, one picked, over a grid of empty slots. */
export const IlloFilter = () => <FilterArt c={useColors()} />;
/** "Illo trash": an empty bin with its lid lifted. */
export const IlloTrash = () => <TrashArt c={useColors()} />;

/** Entering animation: opacity plus a rise, ease-out (motion-spec 2.7). dy 0 gives a plain fade. */
export const rise = (dy: number, duration: number, delay = 0) => () => {
  'worklet';
  const to = (v: number) => withDelay(delay, withTiming(v, { duration, easing: ease.out, reduceMotion: ReduceMotion.Never }));
  return {
    initialValues: { opacity: 0, transform: [{ translateY: dy }] },
    animations: { opacity: to(1), transform: [{ translateY: to(0) }] },
  };
};

/** Rises 8dp over 300ms the first time `id` ever shows, never on return visits (motion-spec 2.7). */
export function FirstRise({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const key = `seen:${id}`;
  const [first] = useState(() => !Storage.getItemSync(key));
  useEffect(() => { if (first) Storage.setItemSync(key, '1'); }, [first, key]);
  return <Animated.View entering={first ? rise(reduced ? 0 : 8, 300) : undefined}>{children}</Animated.View>;
}

const ILLO = { board: IlloBoard, search: IlloSearch, clipboard: IlloClipboard, filter: IlloFilter, trash: IlloTrash };

/** A15 empty state: illustration, one line, an optional quiet button. */
export function EmptyState({ kind, line, action }: {
  kind: keyof typeof ILLO; line: string; action?: { label: string; onPress: () => void };
}) {
  const c = useColors();
  const Illo = ILLO[kind];
  return (
    <View style={styles.empty}>
      <FirstRise id={kind}><Illo /></FirstRise>
      <Text style={[ty.body, styles.line, { color: c.textPrimary }]}>{line}</Text>
      {action ? (
        <Press onPress={action.onPress} hitSlop={4} style={[styles.button, { backgroundColor: c.sunken }]}>
          <Text style={[ty.cardTitle, { color: c.textPrimary }]}>{action.label}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  line: { textAlign: 'center', maxWidth: 332 },
  button: { height: 40, paddingHorizontal: 16, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
