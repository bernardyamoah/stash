// A07 Boards: a 2-column grid of board tiles (2x2 collage of the latest four pictures, name,
// count), ending in "New board" (A07b sheet).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Board, allBoards, createBoard, subscribe } from '../../db';
import { FieldSheet } from '../../organise/BoardSheets';
import { plural } from '../../organise/data';
import { radius, type as ty, useColors } from '../../theme';
import { Press } from '../../ui/Press';

const MARGIN = 12;
const GAP = 8;

export default function Boards() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [boards, setBoards] = useState(allBoards);
  const [creating, setCreating] = useState(false);
  useEffect(() => subscribe(() => setBoards(allBoards())), []);
  const w = (width - MARGIN * 2 - GAP) / 2;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={styles.topBar}>
        <Text style={[ty.display, { color: c.textPrimary }]}>Boards</Text>
        {boards.length ? <Text style={[ty.label, { color: c.textSecondary, fontVariant: ['tabular-nums'] }]}>{plural(boards.length, 'board')}</Text> : null}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
        {boards.map((b) => <Tile key={b.id} board={b} size={w} />)}
        <Press onPress={() => setCreating(true)} accessibilityRole="button" style={{ width: w, gap: 10 }}>
          <View style={[styles.collage, styles.center, { width: w, height: w, backgroundColor: c.sunken }]}>
            <View style={[styles.plus, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Plus size={20} color={c.textPrimary} strokeWidth={1.75} />
            </View>
          </View>
          <View style={styles.text}>
            <Text style={[styles.name, { color: c.textSecondary }]}>New board</Text>
            <Text style={[ty.label, { color: c.textTertiary }]}>Empty</Text>
          </View>
        </Press>
      </ScrollView>
      <FieldSheet
        visible={creating}
        title="New board"
        label="Name"
        action="Create"
        onClose={() => setCreating(false)}
        onSubmit={(name) => { createBoard(name); setCreating(false); }}
      />
    </View>
  );
}

function Tile({ board, size }: { board: Board; size: number }) {
  const c = useColors();
  return (
    <Press onPress={() => router.push(`/board/${board.id}`)} accessibilityRole="button" accessibilityLabel={`${board.name}, ${plural(board.count, 'item')}`} style={{ width: size, gap: 10 }}>
      <View style={[styles.collage, { width: size, height: size }]}>
        {[0, 1].map((r) => (
          <View key={r} style={styles.half}>
            {[0, 1].map((k) => {
              const uri = board.covers[r * 2 + k];
              return (
                <View key={k} style={[styles.half, { backgroundColor: c.sunken }]}>
                  {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </View>
              );
            })}
          </View>
        ))}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, borderWidth: 1, borderColor: c.mediaOutline }]} />
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: c.textPrimary }]}>{board.name}</Text>
        <Text style={[ty.label, { color: c.textSecondary }]}>{plural(board.count, 'item')}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  topBar: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 20, paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: 24 },
  collage: { borderRadius: radius.card, overflow: 'hidden', gap: 2 },
  half: { flex: 1, flexDirection: 'row', gap: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
  plus: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { gap: 2, paddingHorizontal: 2 },
  name: { fontFamily: ty.cardTitle.fontFamily, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 },
});
