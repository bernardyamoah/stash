// A43 Activity, A · By board (stash.pen "Activity variants · phone", picked 1 Dec 2026). Invites lead as a sunken
// row with Join. What's new or from the last day is grouped by board: its cover, who did what, and a mosaic of
// the pictures they added, each with the face of who added it. Older events are quiet rows under Earlier.
// Empty: the board illustration, one line and a quiet way to share a board. Opening the screen reads it all.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribe } from '../db';
import { plural } from '../organise/data';
import { type BoardBlock, type Pic, activityBlocks } from '../shared/activityBlocks';
import { Face } from '../shared/Faces';
import { type Activity, activity, declineInvite, markActivityRead, sharedBoard, sharedMedia } from '../sync/shared';
import { timeAgo } from '../sources';
import { type Colors, type as ty, useColors } from '../theme';
import { IlloBoard } from '../ui/Illo';
import { Press } from '../ui/Press';
import { AppBar } from '../ui/m3/AppBar';

export const line = (a: Activity) =>
  a.kind === 'invite' ? `${a.who} invited you to ${a.boardName}`
    : a.kind === 'joined' ? `${a.who} joined ${a.boardName}`
      : `${a.who} added ${a.count === 1 ? 'a save' : plural(a.count, 'save')} to ${a.boardName}`;

function Picture({ pic, c }: { pic: Pic; c: Colors }) {
  const uri = sharedMedia(pic.uri);
  return (
    <View style={[styles.pic, { backgroundColor: c.sunken }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: c.mediaOutline }]} />
      <View style={styles.who}><Face name={pic.who} size={24} ring="#FFFFFF" /></View>
    </View>
  );
}

/** One, two or three pictures: one wide, two side by side, or a big one with two stacked beside it. */
function Mosaic({ pics, c }: { pics: Pic[]; c: Colors }) {
  if (!pics.length) return null;
  if (pics.length < 3) {
    return <View style={[styles.mosaic, { height: pics.length === 1 ? 200 : 180 }]}>{pics.map((p, i) => <Picture key={`${p.uri}${i}`} pic={p} c={c} />)}</View>;
  }
  return (
    <View style={[styles.mosaic, { height: 236 }]}>
      <Picture pic={pics[0]} c={c} />
      <View style={styles.side}>
        <Picture pic={pics[1]} c={c} />
        <Picture pic={pics[2]} c={c} />
      </View>
    </View>
  );
}

export default function ActivityScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState(activity);
  useEffect(() => subscribe(() => setList(activity())), []);
  // Read on leaving, so this visit still shows what was new.
  useEffect(() => () => markActivityRead(), []);
  const { invites, blocks, earlier } = useMemo(() => activityBlocks(list), [list]);
  const open = (board: string | null) => { if (board) router.push(`/shared/${board}`); };

  const block = (b: BoardBlock) => {
    const cover = sharedMedia(sharedBoard(b.board)?.covers[0] ?? b.pics[0]?.uri ?? null);
    return (
      <Press key={b.board} onPress={() => open(b.board)} accessibilityLabel={`${b.name}: ${b.who}`} style={styles.block}>
        <View style={styles.head}>
          <View style={[styles.cover, { backgroundColor: c.sunken }]}>
            {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={[ty.title, { color: c.textPrimary, fontSize: 17 }]}>{b.name}</Text>
            <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{b.who}</Text>
          </View>
          <ChevronRight size={20} color={c.textTertiary} strokeWidth={1.75} />
        </View>
        <Mosaic pics={b.pics.slice(0, 3)} c={c} />
      </Press>
    );
  };

  if (!list.length) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <AppBar title="Activity" back />
        <View style={[styles.empty, { paddingBottom: insets.bottom + 120 }]}>
          <IlloBoard />
          <Text style={[ty.cardTitle, { color: c.textPrimary, fontSize: 17 }]}>Nothing from friends yet</Text>
          <Press onPress={() => router.navigate('/boards')} style={[styles.quiet, { backgroundColor: c.sunken }]}>
            <UserPlus size={18} color={c.textPrimary} strokeWidth={1.75} />
            <Text style={[ty.button, { color: c.textPrimary }]}>Share a board</Text>
          </Press>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* The small bar sits in the flow, so it goes first (as on Devices). */}
      <AppBar title="Activity" back />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {invites.map((a) => (
          <View key={a.id} style={[styles.invite, { backgroundColor: c.sunken }]}>
            <Face name={a.who ?? '?'} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[ty.cardTitle, { color: c.textPrimary, fontSize: 15 }]}>{line(a)}</Text>
              <Text style={[ty.label, { color: c.textSecondary }]}>{timeAgo(a.at)}</Text>
            </View>
            <View style={{ gap: 6 }}>
              {a.invite?.code ? (
                <Press onPress={() => router.push({ pathname: '/join', params: { u: a.invite!.base, c: a.invite!.code! } })} style={[styles.small, { backgroundColor: c.ink }]}>
                  <Text style={[ty.cardTitle, { color: c.onInk }]}>Join</Text>
                </Press>
              ) : null}
              <Press onPress={() => void declineInvite(a.id)} style={styles.small}>
                <Text style={[ty.cardTitle, { color: c.textSecondary }]}>Not now</Text>
              </Press>
            </View>
          </View>
        ))}
        {blocks.map(block)}
        {earlier.length ? <Text style={[ty.subheader, styles.sub, { color: c.textSecondary }]}>Earlier</Text> : null}
        {earlier.map((a) => (
          <Press key={a.id} onPress={() => open(a.board)} style={styles.row}>
            <Face name={a.who ?? '?'} size={32} />
            <Text style={[ty.body, { color: c.textSecondary, flex: 1 }]}>{line(a)}</Text>
            <Text style={[ty.label, { color: c.textTertiary }]}>{timeAgo(a.at)}</Text>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 8 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16 },
  small: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  block: { gap: 12, paddingTop: 16, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: { width: 40, height: 40, borderRadius: 10, overflow: 'hidden' },
  mosaic: { flexDirection: 'row', gap: 4, borderRadius: 16, overflow: 'hidden' },
  side: { width: 128, gap: 4 },
  pic: { flex: 1, overflow: 'hidden' },
  who: { position: 'absolute', left: 10, bottom: 10 },
  sub: { paddingTop: 16, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 32 },
  quiet: { height: 44, paddingHorizontal: 20, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
