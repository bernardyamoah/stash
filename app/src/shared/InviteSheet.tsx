// Invite to a shared board (stash.pen A2, N1): the link with Copy, when it expires, people from our other
// boards with Invite, and Share link. QR swaps the rows for the code to scan.
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Hourglass, QrCode, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { QR } from '../settings/PairKit';
import { type SharedBoard, invitePerson, inviteLink, newInviteLink, people } from '../sync/shared';
import { radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { snack } from '../ui/Snackbar';
import { Face } from './Faces';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** `qr` opens it on the QR code (People's QR button). */
export function InviteSheet({ board, visible, onClose, qr: startQr = false }: { board: SharedBoard; visible: boolean; onClose: () => void; qr?: boolean }) {
  const c = useColors();
  const [qr, setQr] = useState(false);
  const [known, setKnown] = useState<{ id: string; name: string }[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    if (!visible) return;
    setQr(startQr);
    // A lapsed or turned-off link: anyone in the board can make a new one.
    if (!board.invite || board.invite.expiresAt < Date.now()) newInviteLink(board.id).catch(() => {});
    people().then((p) => setKnown(p.filter((x) => !board.members.some((m) => m.name === x.name)))).catch(() => {});
  }, [visible]);
  const link = board.invite ? inviteLink(board.base, board.invite.code) : null;
  const copy = async () => { if (link) { await Clipboard.setStringAsync(link); snack({ text: 'Link copied' }); } };
  const share = () => { if (link) void Share.share({ message: link }); };
  const invite = (id: string) => invitePerson(board.id, id).then(() => setSent((s) => [...s, id])).catch(() => snack({ text: "Couldn't invite" }));

  return (
    <Sheet visible={visible} onClose={onClose} title={`Invite to ${board.name}`}>
      {qr && link ? (
        <View style={styles.qr}><QR text={link} size={220} /></View>
      ) : (
        <>
          <View style={[styles.link, { backgroundColor: c.sunken }]}>
            <Text numberOfLines={1} style={[ty.body, { color: c.textPrimary, flex: 1 }]}>{link?.replace(/^https?:\/\//, '') ?? ' '}</Text>
            <Press onPress={copy} accessibilityLabel="Copy link" style={styles.icon}><Copy size={20} color={c.textSecondary} strokeWidth={1.75} /></Press>
          </View>
          {board.invite ? (
            <View style={styles.row}>
              <Hourglass size={20} color={c.textSecondary} strokeWidth={1.75} />
              <Text style={[ty.body, { color: c.textPrimary, flex: 1 }]}>Expires</Text>
              <Text style={[ty.body, { color: c.textSecondary }]}>{day(board.invite.expiresAt)}</Text>
            </View>
          ) : null}
          {known.length ? (
            <View>
              <Text style={[ty.labelStrong, { color: c.textSecondary, paddingVertical: 8 }]}>From your other boards</Text>
              {known.map((p) => {
                const done = sent.includes(p.id);
                return (
                  <View key={p.id} style={styles.person}>
                    <Face name={p.name} size={36} />
                    <Text style={[ty.body, { color: c.textPrimary, flex: 1 }]}>{p.name}</Text>
                    <Press disabled={done} onPress={() => invite(p.id)} style={[styles.pill, { backgroundColor: done ? 'transparent' : c.sunken }]}>
                      {done ? <Check size={16} color={c.textSecondary} strokeWidth={1.75} /> : null}
                      <Text style={[ty.cardTitle, { color: done ? c.textSecondary : c.textPrimary }]}>{done ? 'Invited' : 'Invite'}</Text>
                    </Press>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      )}
      <View style={styles.buttons}>
        <Press onPress={() => setQr((q) => !q)} accessibilityLabel={qr ? 'Hide QR code' : 'QR code'} style={[styles.square, { backgroundColor: c.sunken }]}>
          <QrCode size={22} color={c.textPrimary} strokeWidth={1.75} />
        </Press>
        <Press onPress={share} outerStyle={{ flex: 1 }} style={[styles.share, { backgroundColor: c.ink }]}>
          <Share2 size={18} color={c.onInk} strokeWidth={1.75} />
          <Text style={[ty.button, { color: c.onInk }]}>Share link</Text>
        </Press>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  link: { height: 56, borderRadius: radius.input, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  row: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 16 },
  person: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 14 },
  pill: { height: 32, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  qr: { alignItems: 'center', paddingVertical: 12 },
  buttons: { flexDirection: 'row', gap: 12, paddingTop: 8 },
  square: { width: 52, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  share: { height: 52, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
