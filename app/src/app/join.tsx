// J1 Join board (DESIGN.md Shared boards): opened from stash://join?u=<base>&c=<code> or an Activity
// invite. The cover fan, the board name, who's in it, "Your name", Join. No account: the name is what
// the others see.
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { posthog } from '../analytics/posthog';
import { Button, Field } from '../organise/BoardSheets';
import { Faces } from '../shared/Faces';
import { askToNotify } from '../notify';
import { SyncError, normalizeUrl } from '../sync/engine';
import { libraryUrl } from '../sync';
import { type Preview, join, myName, preview, sharedMedia } from '../sync/shared';
import { radius, type as ty, useColors } from '../theme';
import { IconButton } from '../ui/m3/IconButton';
import { IlloBoard } from '../ui/Illo';

const TILT = [-6, 0, 6];

export default function Join() {
  const { u, c: code } = useLocalSearchParams<{ u?: string; c: string }>();
  const base = u ? normalizeUrl(u) : libraryUrl();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [p, setP] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(myName);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    preview(base, code).then(setP).catch((e) => setError(e instanceof SyncError ? e.message : "Can't reach the board"));
  }, [base, code]);

  const go = async () => {
    setBusy(true);
    try {
      const id = await join(base, code, name);
      posthog?.capture('shared_board_joined');
      void askToNotify();
      router.replace(`/shared/${id}`);
    } catch (e) {
      setError(e instanceof SyncError ? e.message : "Can't reach the board");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={styles.top}><IconButton icon={X} label="Not now" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>
      <View style={styles.body}>
        {/* A board with no pictures yet shows the board illustration, not three blank cards. */}
        {p && !p.covers.length ? <View style={styles.illo}><IlloBoard /></View> : <View style={styles.fan}>
          {[0, 1, 2].map((i) => {
            const uri = sharedMedia(p?.covers[i] ?? null, { base, code });
            return (
              <View key={i} style={[styles.thumb, { backgroundColor: c.sunken, left: i * 52, top: i === 1 ? 0 : 20, transform: [{ rotate: `${TILT[i]}deg` }] }]}>
                {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, borderWidth: 1, borderColor: c.mediaOutline }]} />
              </View>
            );
          })}
        </View>}
        <Text style={[ty.display, { color: c.textPrimary, textAlign: 'center' }]}>{p?.board.name ?? ' '}</Text>
        {p ? (
          <View style={styles.who}>
            <Faces names={p.people} />
            <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary, flexShrink: 1 }]}>
              {p.people.length > 3 ? `${p.people.slice(0, 2).join(', ')} and ${p.people.length - 2} more` : p.people.join(', ').replace(/, ([^,]*)$/, ' and $1')}
            </Text>
          </View>
        ) : null}
        {error ? <Text style={[ty.body, { color: c.danger, textAlign: 'center' }]}>{error}</Text> : null}
        <View style={styles.field}>
          <Text style={[ty.label, { color: c.textSecondary }]}>Your name</Text>
          <Field value={name} onChangeText={setName} maxLength={60} autoFocus={!name} returnKeyType="join" onSubmitEditing={go} accessibilityLabel="Your name" />
        </View>
      </View>
      {/* Padding lives here: KeyboardAvoidingView's padding behaviour overrides its own paddingBottom. */}
      <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 16 }}>
        <Button full label="Join" onPress={go} disabled={!p || !name.trim() || busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { height: 56, paddingHorizontal: 4, justifyContent: 'center' },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  fan: { width: 200, height: 168, marginBottom: 28 },
  illo: { marginBottom: 20 },
  thumb: { position: 'absolute', width: 96, height: 128, borderRadius: radius.card, overflow: 'hidden' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 32 },
  field: { alignSelf: 'stretch', gap: 8 },
});
