// A1 Shared board (DESIGN.md Shared boards): the large bar with Invite and More, the faces line (opens
// People), and the masonry where each card says who added it. Saves that arrived since the last visit keep
// their dot while the board is open; leaving the screen marks them seen.
import { router, useLocalSearchParams } from 'expo-router';
import { EllipsisVertical, UserPlus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribe } from '../../db';
import { plural } from '../../organise/data';
import { Faces, namesLine } from '../../shared/Faces';
import { InviteSheet } from '../../shared/InviteSheet';
import { type SharedItem, markSeen, sharedBoard, sharedItems, sharedMedia } from '../../sync/shared';
import { radius, type as ty, useColors } from '../../theme';
import { Grid } from '../../ui/Grid';
import { IlloBoard } from '../../ui/Illo';
import { Press } from '../../ui/Press';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';
import { IconButton } from '../../ui/m3/IconButton';

export default function SharedBoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState(() => sharedBoard(id));
  const [items, setItems] = useState(() => sharedItems(id));
  const [inviting, setInviting] = useState(false);
  const bar = useAppBarScroll();
  const top = useAppBarInset('large');
  useEffect(() => subscribe(() => { setBoard(sharedBoard(id)); setItems(sharedItems(id)); }), [id]);
  useEffect(() => () => markSeen(id), [id]);
  // Board pictures load with the member key; the grid re-renders as each one lands.
  const shown = useMemo(() => items.map((i): SharedItem => ({ ...i, media: sharedMedia(i.media), file: sharedMedia(i.file) })), [items]);

  if (!board) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  const me = board.members.find((m) => m.id === board.me);
  const names = board.members.map((m) => (m.id === board.me ? 'you' : m.name));
  const people = () => router.push({ pathname: '/shared/people', params: { id } });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Grid
        items={shown}
        top={top}
        onScroll={bar.onScroll}
        bottom={insets.bottom + 32}
        // shortcut: a shared save opens its page; a detail view for board saves comes later.
        onPress={(i) => { if (i.url) void Linking.openURL(i.url); }}
        header={
          <Press onPress={people} accessibilityRole="button" accessibilityLabel={`People: ${namesLine(names)}`} style={styles.faces}>
            <Faces names={board.members.map((m) => m.name)} />
            <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary, flex: 1 }]}>{namesLine(names)}</Text>
          </Press>
        }
        // Same empty state as a private board (A08): the illustration carries the screen's one cobalt.
        empty={
          <View style={styles.empty}>
            <IlloBoard />
            <Text style={[ty.body, { color: c.textPrimary, textAlign: 'center' }]}>Nothing in {board.name} yet.</Text>
            <Press onPress={() => router.navigate('/')} style={[styles.quiet, { backgroundColor: c.sunken }]}>
              <Text style={[ty.cardTitle, { color: c.textPrimary }]}>Add from Home</Text>
            </Press>
          </View>
        }
      />
      <AppBar
        variant="large"
        back
        title={board.name}
        supporting={plural(board.count, 'save')}
        scrollY={bar.scrollY}
        actions={
          <>
            <IconButton icon={UserPlus} label="Invite" onPress={() => setInviting(true)} />
            <IconButton icon={EllipsisVertical} label="People" onPress={people} />
          </>
        }
      />
      {me ? <InviteSheet board={board} visible={inviting} onClose={() => setInviting(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 16 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 32, paddingHorizontal: 24 },
  quiet: { height: 40, borderRadius: radius.button, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
});
