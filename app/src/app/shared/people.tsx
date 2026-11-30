// People (stash.pen "People redesign variants · phone", A · Cover first with actions 3, picked 30 Nov 2026):
// the board's pictures, its name and counts, everyone as a large face, then one ink Share invite link with QR
// beside it. The rarer actions are outlined pills at the foot: the owner's Turn off link and Delete board,
// a member's Leave board. The owner taps a face to remove that person.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Link2Off, LogOut, QrCode, Share2, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribe } from '../../db';
import { plural } from '../../organise/data';
import { Face } from '../../shared/Faces';
import { InviteSheet } from '../../shared/InviteSheet';
import {
  type Member, deleteShared, inviteLink, leave, newInviteLink, removeMember, sharedBoard, sharedItems, sharedMedia, turnOffLink,
} from '../../sync/shared';
import { type Colors, radius, type as ty, useColors } from '../../theme';
import { Dialog } from '../../ui/Dialog';
import { Press } from '../../ui/Press';
import { snack } from '../../ui/Snackbar';
import { AppBar } from '../../ui/m3/AppBar';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const joined = (ms: number) => (Date.now() - ms < 86_400_000 ? 'Joined today' : `Joined ${day(ms)}`);

function Pic({ uri, c }: { uri: string | undefined; c: Colors }) {
  const shown = sharedMedia(uri ?? null);
  return (
    <View style={[styles.pic, { backgroundColor: c.sunken }]}>
      {shown ? <Image source={{ uri: shown }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
    </View>
  );
}

export default function People() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState(() => sharedBoard(id));
  const [menu, setMenu] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  const [qr, setQr] = useState(false);
  useEffect(() => subscribe(() => setBoard(sharedBoard(id))), [id]);
  if (!board) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const items = sharedItems(id);
  const savesOf = (m: string) => items.filter((i) => i.by === m).length;
  const mine = savesOf(board.me);
  const fail = () => snack({ text: "Couldn't reach the board" });
  const out = (f: () => Promise<void>) => f().then(() => router.dismissTo('/boards')).catch(fail);
  const share = async () => {
    const inv = board.invite && board.invite.expiresAt > Date.now() ? board.invite : await newInviteLink(id).catch(() => null);
    if (inv) void Share.share({ message: inviteLink(board.base, inv.code) });
    else fail();
  };
  const sub = (m: Member) => (m.owner ? 'Owner' : savesOf(m.id) ? plural(savesOf(m.id), 'save') : joined(m.joined));
  const pill = (Icon: typeof Trash2, label: string, onPress: () => void, danger?: boolean) => (
    <Press key={label} onPress={onPress} outerStyle={{ flex: 1 }} style={[styles.pill, { borderColor: c.border }]}>
      <Icon size={18} color={danger ? c.danger : c.textPrimary} strokeWidth={1.75} />
      <Text style={[ty.button, { color: danger ? c.danger : c.textPrimary }]}>{label}</Text>
    </Press>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* The small bar sits in the flow, so it goes first (as on Devices). No title: the board's name leads below. */}
      <AppBar back />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.cover}>
          <View style={{ flex: 1 }}><Pic uri={board.covers[0]} c={c} /></View>
          <View style={styles.side}>
            <Pic uri={board.covers[1]} c={c} />
            <Pic uri={board.covers[2]} c={c} />
          </View>
        </View>

        <View style={{ gap: 4 }}>
          <Text style={[ty.display, { color: c.textPrimary }]}>{board.name}</Text>
          <Text style={[ty.supporting, { color: c.textSecondary }]}>
            {`${plural(board.members.length, 'person', 'people')} · ${plural(board.count, 'save')}`}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces}>
          {board.members.map((m) => {
            const mayRemove = board.owner && m.id !== board.me;
            return (
              <Press
                key={m.id}
                disabled={!mayRemove}
                onPress={() => setMenu(m)}
                accessibilityLabel={mayRemove ? `${m.name}, remove` : m.name}
                style={styles.person}
              >
                <Face name={m.name} size={64} />
                <Text numberOfLines={1} style={[ty.cardTitle, { color: c.textPrimary }]}>{m.id === board.me ? 'You' : m.name}</Text>
                <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{sub(m)}</Text>
              </Press>
            );
          })}
        </ScrollView>

        <View style={{ gap: 10 }}>
          <View style={styles.invite}>
            <Press onPress={share} outerStyle={{ flex: 1 }} style={[styles.share, { backgroundColor: c.ink }]}>
              <Share2 size={20} color={c.onInk} strokeWidth={1.75} />
              <Text style={[ty.button, { color: c.onInk, fontSize: 16 }]}>Share invite link</Text>
            </Press>
            <Press onPress={() => setQr(true)} accessibilityLabel="QR code" style={[styles.qr, { backgroundColor: c.sunken }]}>
              <QrCode size={22} color={c.textPrimary} strokeWidth={1.75} />
            </Press>
          </View>
          {board.invite ? <Text style={[ty.label, { color: c.textSecondary }]}>{`Link expires ${day(board.invite.expiresAt)}`}</Text> : null}
        </View>
      </ScrollView>

      <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
        {board.owner ? (
          <>
            {board.invite ? pill(Link2Off, 'Turn off link', () => void turnOffLink(id).catch(fail)) : null}
            {pill(Trash2, 'Delete board', () => setConfirm('delete'), true)}
          </>
        ) : pill(LogOut, 'Leave board', () => setConfirm('leave'), true)}
      </View>

      <InviteSheet board={board} visible={qr} qr onClose={() => setQr(false)} />
      <Dialog
        visible={!!menu}
        title={menu ? `Remove ${menu.name}?` : ''}
        onClose={() => setMenu(null)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setMenu(null) },
          { label: menu ? `With their ${plural(savesOf(menu.id), 'save')}` : '', tone: 'danger', onPress: () => { const m = menu!; setMenu(null); void removeMember(id, m.id, true).catch(fail); } },
          { label: 'Remove', tone: 'danger', onPress: () => { const m = menu!; setMenu(null); void removeMember(id, m.id, false).catch(fail); } },
        ]}
      />
      <Dialog
        visible={confirm === 'leave'}
        title={`Leave ${board.name}?`}
        body={mine ? `Your ${plural(mine, 'save')} ${mine === 1 ? 'stays' : 'stay'} on the board.` : undefined}
        onClose={() => setConfirm(null)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setConfirm(null) },
          { label: 'Leave', tone: 'danger', onPress: () => { setConfirm(null); out(() => leave(id)); } },
        ]}
      />
      <Dialog
        visible={confirm === 'delete'}
        title={`Delete ${board.name} for everyone?`}
        body={`${plural(board.count, 'save')} and ${plural(board.members.length - 1, 'person', 'people')} lose it.`}
        onClose={() => setConfirm(null)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setConfirm(null) },
          { label: 'Delete', tone: 'danger', onPress: () => { setConfirm(null); out(() => deleteShared(id)); } },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 24 },
  cover: { height: 180, flexDirection: 'row', gap: 4, borderRadius: 20, overflow: 'hidden' },
  side: { width: 130, gap: 4 },
  pic: { flex: 1, overflow: 'hidden' },
  faces: { gap: 8 },
  person: { width: 88, alignItems: 'center', gap: 6 },
  invite: { flexDirection: 'row', gap: 8 },
  share: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  qr: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  pill: { height: 48, borderRadius: 24, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
