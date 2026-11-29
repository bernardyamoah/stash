// A01 board row in the quick-save sheet: "New", then recent boards by their cover. Tapping a board
// toggles the item in it: the ring fades over t-micro and the check uses the contextual icon swap
// (motion-spec 2.1). Nothing else moves. "New" turns the row into a name field in place.
import { Image } from 'expo-image';
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { type Board, addToBoard, allBoards, createBoard, db, itemBoards, removeFromBoard } from '../db';
import { Press } from '../ui/Press';
import { radius, spring, t, type as ty, useColors } from '../theme';

/** Boards used most recently first (latest item added, else when made). Read once, so tiles never reorder under a finger. */
function recentBoards(): Board[] {
  const order = db.getAllSync<{ id: string }>(
    `SELECT b.id FROM boards b LEFT JOIN board_items bi ON bi.board_id = b.id
     GROUP BY b.id ORDER BY COALESCE(MAX(bi.added), b.created) DESC`,
  ).map((r) => r.id);
  return allBoards().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export function BoardRow({ itemId }: { itemId: string | null }) {
  const c = useColors();
  const [boards, setBoards] = useState(recentBoards);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [naming, setNaming] = useState(false);

  // Picks made while the save was still landing apply once the item exists; a duplicate shows the boards it's already in.
  useEffect(() => {
    if (!itemId) return;
    const have = new Set(itemBoards(itemId).map((b) => b.id));
    for (const id of picked) if (!have.has(id)) addToBoard(id, [itemId]);
    setPicked(new Set([...have, ...picked]));
  }, [itemId]);

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.delete(id)) { if (itemId) removeFromBoard(id, [itemId]); }
    else { next.add(id); if (itemId) addToBoard(id, [itemId]); }
    setPicked(next);
  };

  const create = (raw: string) => {
    setNaming(false);
    const name = raw.trim();
    if (!name) return;
    const id = createBoard(name);
    if (itemId) addToBoard(id, [itemId]);
    setBoards([{ id, name, description: null, created: Date.now(), count: 0, covers: [] }, ...boards]);
    setPicked(new Set(picked).add(id));
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.textSecondary }]}>Add to board</Text>
      {naming ? (
        <View style={styles.rowSpace}>
          <View style={[styles.field, { backgroundColor: c.sunken, borderColor: c.accent }]}>
            <Plus size={16} color={c.textSecondary} strokeWidth={1.75} />
            <TextInput
              autoFocus
              placeholder="Board name"
              placeholderTextColor={c.textSecondary}
              cursorColor={c.accent}
              selectionColor={c.accent}
              returnKeyType="done"
              maxLength={60}
              onSubmitEditing={(e) => create(e.nativeEvent.text)}
              onBlur={() => setNaming(false)}
              style={[ty.body, styles.input, { color: c.textPrimary }]}
            />
          </View>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.row}>
          <Press onPress={() => setNaming(true)} accessibilityLabel="New board" style={styles.tileCol}>
            <View style={[styles.tile, styles.newTile, { borderColor: c.textTertiary }]}>
              <Plus size={20} color={c.textSecondary} strokeWidth={1.75} />
            </View>
            <Text numberOfLines={1} style={[styles.name, { color: c.textSecondary }]}>New</Text>
          </Press>
          {boards.map((b) => <Tile key={b.id} board={b} on={picked.has(b.id)} onPress={() => toggle(b.id)} />)}
        </ScrollView>
      )}
    </View>
  );
}

function Tile({ board, on, onPress }: { board: Board; on: boolean; onPress: () => void }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? withTiming(on ? 1 : 0, { duration: t.micro, reduceMotion: ReduceMotion.Never }) : withSpring(on ? 1 : 0, spring.snap));
  }, [on]);
  // Contextual icon swap: scale 0.9 to 1, opacity and blur 4px to 0; reduced motion keeps the fade only.
  const badge = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }],
    filter: reduced ? [] : [{ blur: 4 * (1 - p.get()) }],
  }));
  const fade = { transitionDuration: t.micro, transitionTimingFunction: 'ease' } as const;
  const cover = board.covers[0];

  return (
    <Press onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={board.name} style={styles.tileCol}>
      <View>
        <View style={[styles.tile, { backgroundColor: c.sunken }]}>
          {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderColor: c.mediaOutline }]} />
        </View>
        <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: c.accent, opacity: on ? 1 : 0, transitionProperty: 'opacity', ...fade }]} />
        <Animated.View pointerEvents="none" style={[styles.badge, { backgroundColor: c.accent }, badge]}>
          <Check size={12} color="#FFFFFF" strokeWidth={1.75} />
        </Animated.View>
      </View>
      <Animated.Text numberOfLines={1} style={[styles.name, { color: on ? c.textPrimary : c.textSecondary, transitionProperty: 'color', ...fade }]}>
        {board.name}
      </Animated.Text>
    </Press>
  );
}

const TILE = 64;
const styles = StyleSheet.create({
  wrap: { gap: 10 },
  label: { fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16 },
  // The row runs to the screen edges, and 2dp past its own so the selection ring isn't clipped.
  bleed: { marginHorizontal: -16, marginVertical: -2 },
  row: { paddingHorizontal: 16, paddingVertical: 2, gap: 12 },
  rowSpace: { minHeight: TILE + 22 }, // same height as the tiles, so the sheet doesn't jump
  tileCol: { width: TILE, alignItems: 'center', gap: 6 },
  tile: { width: TILE, height: TILE, borderRadius: radius.input, overflow: 'hidden' },
  newTile: { borderWidth: 1.25, alignItems: 'center', justifyContent: 'center' },
  edge: { borderRadius: radius.input, borderWidth: 1 },
  ring: { position: 'absolute', top: -2, left: -2, right: -2, bottom: -2, borderRadius: radius.card, borderWidth: 2 },
  badge: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { ...ty.labelStrong, width: TILE + 8, textAlign: 'center' },
  field: { minHeight: 52, borderRadius: radius.input, borderWidth: 1.5, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minHeight: 48, padding: 0 },
});
