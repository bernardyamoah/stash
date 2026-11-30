// B1 (DESIGN.md Notifications): the newest in-app invite waits at the top of Home, a sunken card with Join and
// a dismiss. Dismiss is Not now. The rest stay in Activity.
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { subscribe } from '../db';
import { activity, declineInvite } from '../sync/shared';
import { MARGIN } from '../ui/Grid';
import { radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Face } from './Faces';

const newest = () => activity().find((a) => a.kind === 'invite' && a.invite?.code) ?? null;

export function InviteCard() {
  const c = useColors();
  const [a, setA] = useState(newest);
  useEffect(() => subscribe(() => setA(newest())), []);
  if (!a?.invite?.code) return null;
  const join = () => router.push({ pathname: '/join', params: { u: a.invite!.base, c: a.invite!.code! } });
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: c.sunken }]}>
        <Face name={a.who ?? '?'} size={44} />
        <Text numberOfLines={2} style={[ty.cardTitle, { color: c.textPrimary, flex: 1 }]}>{`${a.who} invited you to ${a.boardName}`}</Text>
        <Press onPress={join} style={[styles.join, { backgroundColor: c.ink }]}>
          <Text style={[ty.cardTitle, { color: c.onInk }]}>Join</Text>
        </Press>
        <Press onPress={() => void declineInvite(a.id)} accessibilityLabel="Not now" style={styles.x}>
          <X size={18} color={c.textSecondary} strokeWidth={1.75} />
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: MARGIN, paddingBottom: 12 },
  card: { borderRadius: radius.card, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  join: { height: 36, paddingHorizontal: 14, borderRadius: radius.button, justifyContent: 'center' },
  x: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
});
