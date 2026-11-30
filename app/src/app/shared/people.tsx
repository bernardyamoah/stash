// M1/M2 People (DESIGN.md Shared boards): everyone in the board, the invite link, and the way out.
// The owner gets a row menu (Remove, Remove with their saves), Turn off link and Delete board for everyone;
// a member gets Leave board, confirmed with how many of their saves stay.
import { router, useLocalSearchParams } from 'expo-router';
import { EllipsisVertical, Link2Off, LogOut, Share2, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribe } from '../../db';
import { plural } from '../../organise/data';
import { Face } from '../../shared/Faces';
import { type Member, deleteShared, inviteLink, leave, newInviteLink, removeMember, sharedBoard, sharedItems, turnOffLink } from '../../sync/shared';
import { type as ty, useColors } from '../../theme';
import { Dialog } from '../../ui/Dialog';
import { Press } from '../../ui/Press';
import { snack } from '../../ui/Snackbar';
import { AppBar } from '../../ui/m3/AppBar';
import { IconButton } from '../../ui/m3/IconButton';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const joined = (ms: number) => (Date.now() - ms < 86_400_000 ? 'Joined today' : `Joined ${day(ms)}`);

export default function People() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState(() => sharedBoard(id));
  const [menu, setMenu] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  useEffect(() => subscribe(() => setBoard(sharedBoard(id))), [id]);
  if (!board) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const savesOf = (m: string) => sharedItems(id).filter((i) => i.by === m).length;
  const mine = savesOf(board.me);
  const out = (f: () => Promise<void>) => f().then(() => router.dismissTo('/boards')).catch(() => snack({ text: "Couldn't reach the board" }));
  const share = async () => {
    const inv = board.invite && board.invite.expiresAt > Date.now() ? board.invite : await newInviteLink(id).catch(() => null);
    if (inv) void Share.share({ message: inviteLink(board.base, inv.code) });
  };

  const row = (icon: typeof Share2, label: string, onPress: () => void, value?: string, danger?: boolean) => {
    const Icon = icon;
    return (
      <Press onPress={onPress} style={styles.row}>
        <Icon size={20} color={danger ? c.danger : c.textSecondary} strokeWidth={1.75} />
        <Text style={[ty.body, { color: danger ? c.danger : c.textPrimary, flex: 1 }]}>{label}</Text>
        {value ? <Text style={[ty.body, { color: c.textSecondary }]}>{value}</Text> : null}
      </Press>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* The small bar sits in the flow, so it goes first (as on Devices). */}
      <AppBar title="People" back />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Text style={[ty.subheader, styles.sub, { color: c.textSecondary }]}>{plural(board.members.length, 'person', 'people')}</Text>
        {board.members.map((m) => (
          <View key={m.id} style={styles.person}>
            <Face name={m.name} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[ty.body, { color: c.textPrimary }]}>{m.id === board.me ? 'You' : m.name}</Text>
              <Text style={[ty.label, { color: c.textSecondary }]}>{m.owner ? 'Owner' : joined(m.joined)}</Text>
            </View>
            {board.owner && m.id !== board.me ? <IconButton icon={EllipsisVertical} label={`${m.name}, more`} onPress={() => setMenu(m)} /> : null}
          </View>
        ))}
        <Text style={[ty.subheader, styles.sub, { color: c.textSecondary }]}>Invite link</Text>
        {row(Share2, 'Share link', share, board.invite ? `Expires ${day(board.invite.expiresAt)}` : undefined)}
        {board.owner && board.invite ? row(Link2Off, 'Turn off link', () => void turnOffLink(id).catch(() => snack({ text: "Couldn't reach the board" }))) : null}
        <View style={{ height: 24 }} />
        {board.owner
          ? row(Trash2, 'Delete board for everyone', () => setConfirm('delete'), undefined, true)
          : row(LogOut, 'Leave board', () => setConfirm('leave'), undefined, true)}
      </ScrollView>

      <Dialog
        visible={!!menu}
        title={menu ? `Remove ${menu.name}?` : ''}
        onClose={() => setMenu(null)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setMenu(null) },
          { label: menu ? `With their ${plural(savesOf(menu.id), 'save')}` : '', tone: 'danger', onPress: () => { const m = menu!; setMenu(null); void removeMember(id, m.id, true); } },
          { label: 'Remove', tone: 'danger', onPress: () => { const m = menu!; setMenu(null); void removeMember(id, m.id, false); } },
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
  sub: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  person: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 16, paddingRight: 4 },
  row: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
});
