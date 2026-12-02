// Boards in the quick-save sheet (A01, "B · Receipt"): a "Boards" heading with a "New" text button,
// then recent boards as rows (cover, name, count, a check circle). Tapping a row toggles the item in
// that board; the check uses the contextual icon swap (motion-spec 2.1). Past three rows the list
// scrolls, a half row showing that there is more. "New" turns the list into a name field in place.
import { Image } from 'expo-image';
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { type Board, addToBoard, allBoards, createBoard, db, itemBoards, removeFromBoard } from '../db';
import { TextButton } from '../ui/m3/TextButton';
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
    setBoards([{ id, name, description: null, created: Date.now(), count: 0, covers: [], cover: null }, ...boards]);
    setPicked(new Set(picked).add(id));
  };

  return (
    <View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[ty.subheader, { color: c.textSecondary }]}>Boards</Text>
        <View style={styles.new}><TextButton label="New" tone="primary" onPress={() => setNaming(true)} /></View>
      </View>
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
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={[styles.list, { maxHeight: ROW * 3.5 }]}>
          {boards.map((b) => <Row key={b.id} board={b} on={picked.has(b.id)} onPress={() => toggle(b.id)} />)}
        </ScrollView>
      )}
    </View>
  );
}

function Row({ board, on, onPress }: { board: Board; on: boolean; onPress: () => void }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? withTiming(on ? 1 : 0, { duration: t.micro, reduceMotion: ReduceMotion.Never }) : withSpring(on ? 1 : 0, spring.snap));
  }, [on]);
  // Contextual icon swap: scale 0.9 to 1, opacity and blur 4px to 0; reduced motion keeps the fade only.
  const tick = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * p.get() }],
    filter: reduced ? [] : [{ blur: 4 * (1 - p.get()) }],
  }));
  const cover = board.covers[0];

  return (
    <Press onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={board.name} style={styles.row}>
      <View style={[styles.cover, { backgroundColor: c.sunken }]}>
        {/* Screenshots are tall: their tops say what they are. */}
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" /> : null}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderColor: c.mediaOutline }]} />
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[ty.body, { color: c.textPrimary }]}>{board.name}</Text>
        <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{board.count}</Text>
      </View>
      <View style={[styles.circle, { borderColor: c.border }]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.checked, { backgroundColor: c.accent }, tick]}>
          <Check size={14} color="#FFFFFF" strokeWidth={2} />
        </Animated.View>
      </View>
    </Press>
  );
}

const ROW = 56;
const styles = StyleSheet.create({
  heading: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  new: { marginRight: -12 }, // the label's right edge sits on the sheet's 16dp margin
  list: { flexGrow: 0 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowSpace: { minHeight: ROW }, // one row's height, so the sheet doesn't jump
  cover: { width: 40, height: 40, borderRadius: 8, overflow: 'hidden' },
  edge: { borderRadius: 8, borderWidth: 1 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5 },
  checked: { margin: -1.5, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 52, borderRadius: radius.input, borderWidth: 1.5, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minHeight: 48, padding: 0 },
});
