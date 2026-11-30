// A2 Activity (DESIGN.md Notifications): invites first with Join and Not now, then Today and Earlier.
// Unread lines are text-primary at 500, read ones text-secondary. Opening the screen reads them.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribe } from '../db';
import { plural } from '../organise/data';
import { Face } from '../shared/Faces';
import { type Activity, activity, declineInvite, markActivityRead, sharedMedia } from '../sync/shared';
import { timeAgo } from '../sources';
import { radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { AppBar } from '../ui/m3/AppBar';

export const line = (a: Activity) =>
  a.kind === 'invite' ? `${a.who} invited you to ${a.boardName}`
    : a.kind === 'joined' ? `${a.who} joined ${a.boardName}`
      : `${a.who} added ${a.count === 1 ? 'a save' : plural(a.count, 'save')} to ${a.boardName}`;

const TODAY = () => new Date().setHours(0, 0, 0, 0);

export default function ActivityScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState(activity);
  useEffect(() => subscribe(() => setList(activity())), []);
  // Read on leaving, so this visit still shows what was new.
  useEffect(() => () => markActivityRead(), []);

  const invites = list.filter((a) => a.kind === 'invite');
  const today = list.filter((a) => a.kind !== 'invite' && a.at >= TODAY());
  const earlier = list.filter((a) => a.kind !== 'invite' && a.at < TODAY());
  const sub = (t: string) => <Text style={[ty.subheader, styles.sub, { color: c.textSecondary }]}>{t}</Text>;
  const open = (a: Activity) => a.board && router.push(`/shared/${a.board}`);

  const event = (a: Activity) => (
    <Press key={a.id} onPress={() => open(a)} style={styles.event}>
      <Face name={a.who ?? '?'} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[ty.body, { color: a.read ? c.textSecondary : c.textPrimary, fontFamily: a.read ? ty.body.fontFamily : ty.cardTitle.fontFamily }]}>{line(a)}</Text>
        <Text style={[ty.label, { color: c.textSecondary }]}>{timeAgo(a.at)}</Text>
        {a.thumbs.length ? (
          <View style={styles.thumbs}>
            {a.thumbs.map((t) => {
              const uri = sharedMedia(t);
              return (
                <View key={t} style={[styles.thumb, { backgroundColor: c.sunken }]}>
                  {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 10, borderWidth: 1, borderColor: c.mediaOutline }]} />
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </Press>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* The small bar sits in the flow, so it goes first (as on Devices). */}
      <AppBar title="Activity" back />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {invites.length ? sub('Invites') : null}
        {invites.map((a) => (
          <View key={a.id} style={styles.invite}>
            <Face name={a.who ?? '?'} size={56} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[ty.body, { color: c.textPrimary, fontFamily: ty.cardTitle.fontFamily }]}>{line(a)}</Text>
              <Text style={[ty.label, { color: c.textSecondary }]}>{timeAgo(a.at)}</Text>
              <View style={styles.buttons}>
                {a.invite?.code ? (
                  <Press onPress={() => router.push({ pathname: '/join', params: { u: a.invite!.base, c: a.invite!.code! } })} style={[styles.button, { backgroundColor: c.ink }]}>
                    <Text style={[ty.cardTitle, { color: c.onInk }]}>Join</Text>
                  </Press>
                ) : null}
                <Press onPress={() => void declineInvite(a.id)} style={[styles.button, { backgroundColor: c.sunken }]}>
                  <Text style={[ty.cardTitle, { color: c.textPrimary }]}>Not now</Text>
                </Press>
              </View>
            </View>
          </View>
        ))}
        {today.length ? sub('Today') : null}
        {today.map(event)}
        {earlier.length ? sub('Earlier') : null}
        {earlier.map(event)}
        {!list.length ? <Text style={[ty.body, styles.empty, { color: c.textSecondary }]}>Nothing yet</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  invite: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  buttons: { flexDirection: 'row', gap: 8, paddingTop: 10 },
  button: { height: 36, paddingHorizontal: 16, borderRadius: radius.button, justifyContent: 'center' },
  event: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  thumbs: { flexDirection: 'row', gap: 6, paddingTop: 8 },
  thumb: { width: 64, height: 64, borderRadius: 10, overflow: 'hidden' },
  empty: { textAlign: 'center', paddingTop: 48 },
});
