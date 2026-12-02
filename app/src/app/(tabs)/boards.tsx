// A07 Boards: large "Boards" bar that collapses on scroll, a 2-column grid of board tiles (name,
// count, and a cover: a 2x2 collage of the latest four pictures, or the latest one alone when
// there are fewer), and the extended FAB "New board" (A07b sheet), the screen's one cobalt.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { type Board, allBoards, createBoard, subscribe } from '../../db';
import { FieldSheet } from '../../organise/BoardSheets';
import { plural } from '../../organise/data';
import { radius, type as ty, useColors } from '../../theme';
import { useDockAdd, useDockInset } from '../../ui/BottomNav';
import { EmptyState } from '../../ui/Illo';
import { IconButton } from '../../ui/m3/IconButton';
import { Faces } from '../../shared/Faces';
import { type SharedBoard, sharedBoards, sharedMedia, unread } from '../../sync/shared';
import { Press } from '../../ui/Press';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';

const MARGIN = 12;
const GAP = 8;

export default function Boards() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [boards, setBoards] = useState(allBoards);
  const [shared, setShared] = useState(sharedBoards);
  const [dot, setDot] = useState(unread);
  const [creating, setCreating] = useState(false);
  const bar = useAppBarScroll();
  const top = useAppBarInset('large');
  useEffect(() => subscribe(() => { setBoards(allBoards()); setShared(sharedBoards()); setDot(unread()); }), []);
  const w = (width - MARGIN * 2 - GAP) / 2;
  const create = () => setCreating(true);
  useDockAdd('boards', create); // the dock's Add makes a board here
  const dockInset = useDockInset();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {boards.length || shared.length ? (
        <Animated.ScrollView
          onScroll={bar.onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.grid, { paddingTop: top, paddingBottom: dockInset }]}
        >
          {shared.map((b) => <Tile key={b.id} board={sharedTile(b)} size={w} shared={b} />)}
          {boards.map((b) => <Tile key={b.id} board={b} size={w} />)}
        </Animated.ScrollView>
      ) : (
        // The illustration carries the screen's one cobalt, so the FAB steps aside for a quiet button.
        <View style={[styles.empty, { paddingTop: top }]}>
          <EmptyState kind="board" line="No boards yet" action={{ label: 'New board', onPress: create }} />
        </View>
      )}
      <AppBar
        variant="large"
        title="Boards"
        scrollY={bar.scrollY}
        actions={
          <IconButton label={dot ? 'Activity, new' : 'Activity'} onPress={() => router.push('/activity')}>
            <Bell size={24} color={c.textPrimary} strokeWidth={1.75} />
            {dot ? <View style={[styles.dot, { backgroundColor: c.accent, borderColor: c.bg }]} /> : null}
          </IconButton>
        }
      />
      <FieldSheet
        visible={creating}
        title="New board"
        label="Board name"
        action="Create"
        onClose={() => setCreating(false)}
        onSubmit={(name) => { createBoard(name); setCreating(false); }}
      />
    </View>
  );
}

/** A shared board drawn as a board tile; its pictures load with the member key. */
const sharedTile = (b: SharedBoard): Board => ({ id: b.id, name: b.name, description: b.description, created: 0, count: b.count, covers: b.covers.map((u) => sharedMedia(u) ?? ''), cover: null });

function Tile({ board, size, shared }: { board: Board; size: number; shared?: SharedBoard }) {
  const c = useColors();
  // The 2x2 starts at four pictures, so a young board never shows empty grey cells.
  const collage = board.covers.length >= 4;
  const cell = (uri: string | undefined) => (
    <View style={[styles.cell, { backgroundColor: c.sunken }]}>
      {uri ? <Image source={{ uri }} recyclingKey={uri} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
    </View>
  );
  return (
    <Press onPress={() => router.push(shared ? `/shared/${board.id}` : `/board/${board.id}`)} accessibilityRole="button" accessibilityLabel={`${board.name}, ${plural(board.count, 'item')}`} style={{ width: size, gap: 10 }}>
      <View style={[styles.cover, { width: size, height: size }]}>
        {collage
          ? [0, 1].map((r) => <View key={r} style={styles.row}>{cell(board.covers[r * 2])}{cell(board.covers[r * 2 + 1])}</View>)
          : cell(board.covers[0])}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, borderWidth: 1, borderColor: c.mediaOutline }]} />
        {shared ? <View pointerEvents="none" style={styles.faces}><Faces names={shared.members.map((m) => m.name)} size={20} ring="#FFFFFF" /></View> : null}
        {shared?.fresh ? (
          <View pointerEvents="none" style={[styles.pill, { backgroundColor: c.ink }]}>
            <Text style={[ty.labelStrong, { color: c.onInk }]}>{shared.fresh} new</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: c.textPrimary }]}>{board.name}</Text>
        <Text style={[ty.label, { color: c.textSecondary }]}>{shared ? `${plural(board.count, 'save')} · ${plural(shared.members.length, 'person', 'people')}` : plural(board.count, 'item')}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  // 88 at the foot: the last row clears the FAB (16 gap + 56 + 16).
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 20, paddingHorizontal: MARGIN, paddingBottom: 88 },
  empty: { flex: 1, justifyContent: 'center' },
  cover: { borderRadius: radius.card, overflow: 'hidden', gap: 2 },
  row: { flex: 1, flexDirection: 'row', gap: 2 },
  cell: { flex: 1 },
  text: { gap: 2, paddingHorizontal: 2 },
  dot: { position: 'absolute', top: 10, right: 10, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  faces: { position: 'absolute', left: 8, bottom: 8 },
  pill: { position: 'absolute', top: 8, right: 8, height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center' },
  name: { fontFamily: ty.cardTitle.fontFamily, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 },
});
