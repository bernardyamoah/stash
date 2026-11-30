// Devices (C · Devices page), from Settings: this phone on top with its name (the pencil renames it)
// and model, then the other devices with Forget, then the ink button that adds one. Not paired, the
// button connects this phone instead. Under the devices, the recovery code row (S3 in "Recovery
// variants · phone"): New code shows a replacement once. Forget asks first, in a sheet. Values only, no explainers.
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CloudCheck, CloudOff, KeyRound, Pencil, QrCode, Smartphone } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FieldSheet } from '../organise/BoardSheets';
import { ago, deviceModel, deviceName, syncLine } from '../settings/Pairing';
import { KIND_ICON } from '../settings/PairKit';
import { showRecovery } from '../settings/Recovery';
import { forgetDevice, listDevices, newRecoveryCode, recoveryMade, renameDevice, usePairing } from '../sync';
import { radius, type as ty, useColors } from '../theme';
import { Dialog } from '../ui/Dialog';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { AppBar } from '../ui/m3/AppBar';
import { IconButton } from '../ui/m3/IconButton';
import { ListRow } from '../ui/m3/List';
import { TextButton } from '../ui/m3/TextButton';

type Device = Awaited<ReturnType<typeof listDevices>>[number];

export default function DevicesScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const pairing = usePairing();
  const paired = pairing.state === 'paired' ? pairing : null;
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [name, setName] = useState(deviceName);
  const [renaming, setRenaming] = useState(false);
  const [confirm, setConfirm] = useState<Device | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const [made, setMade] = useState<number | null | undefined>(undefined); // undefined: not known yet

  const load = useCallback(() => {
    if (paired) {
      listDevices().then(setDevices, () => {});
      recoveryMade().then(setMade, () => {});
    } else setDevices(null);
  }, [!!paired]);
  // The tick keeps "2m ago" honest while the page is open.
  useFocusEffect(useCallback(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [load]));

  const fail = (e: unknown) => setNotice(e instanceof Error ? e.message : 'Something went wrong');
  const rename = async (next: string) => {
    setRenaming(false);
    try {
      setName(await renameDevice(next));
      load();
    } catch (e) {
      fail(e);
    }
  };
  const forget = async (d: Device) => {
    setConfirm(null);
    try {
      await forgetDevice(d.id);
      load();
    } catch (e) {
      fail(e);
    }
  };

  const me = devices?.find((d) => d.current);
  const shown = me?.name ?? name;
  const others = devices?.filter((d) => !d.current) ?? [];
  const model = deviceModel();

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      {/* The small bar sits in the flow (only the large one floats), so it goes first. */}
      <AppBar title="Devices" back />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 24 }}>
        <View style={styles.me}>
          <View style={[styles.tile, { backgroundColor: c.sunken }]}>
            <Smartphone size={24} color={c.textPrimary} strokeWidth={1.75} />
          </View>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={[ty.title, styles.name, { color: c.textPrimary }]}>{shown}</Text>
            <IconButton icon={Pencil} label="Rename" onPress={() => setRenaming(true)} />
          </View>
          <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{model ? `This phone · ${model}` : 'This phone'}</Text>
        </View>

        {paired ? (
          <>
            <View style={[styles.rule, { backgroundColor: c.border }]} />
            <View style={styles.head}>
              <Text numberOfLines={1} style={[ty.supporting, styles.headTitle, { color: c.textSecondary }]}>Other devices</Text>
              <View style={styles.sync}>
                {paired.error
                  ? <CloudOff size={14} color={c.textSecondary} strokeWidth={1.75} />
                  : <CloudCheck size={14} color={paired.lastSync ? c.success : c.textSecondary} strokeWidth={1.75} />}
                <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{syncLine(paired, now)}</Text>
              </View>
            </View>
            {others.map((d) => (
              <ListRow
                key={d.id}
                icon={KIND_ICON[d.kind] ?? Smartphone}
                title={d.name}
                supporting={ago(d.lastSeen, now)}
                trailing={<TextButton label="Forget" onPress={() => setConfirm(d)} />}
              />
            ))}
            {made !== undefined ? (
              <>
                <View style={[styles.rule, { backgroundColor: c.border }]} />
                <ListRow
                  icon={KeyRound}
                  title="Recovery code"
                  supporting={made ? `Made ${new Date(made).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'None'}
                  trailing={<TextButton label="New code" tone="primary" onPress={() => newRecoveryCode().then(showRecovery, fail)} />}
                />
              </>
            ) : null}
            <Ink label="Add a device" onPress={() => router.push('/pair/add')} />
          </>
        ) : (
          <Ink label="Connect to your Stash" onPress={() => router.push('/onboarding')} />
        )}
      </ScrollView>

      <FieldSheet
        visible={renaming}
        title="Rename this phone"
        label="Name"
        action="Save"
        initial={shown}
        onClose={() => setRenaming(false)}
        onSubmit={rename}
      />
      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} title={confirm ? `Forget ${confirm.name}?` : ''}>
        <Text style={[ty.supporting, { color: c.textSecondary }]}>It stops syncing. Pairing it again needs a new code.</Text>
        <View style={styles.actions}>
          <Press onPress={() => confirm && forget(confirm)} accessibilityRole="button" style={[styles.button, { backgroundColor: c.danger }]}>
            <Text style={[ty.button, styles.white]}>Forget</Text>
          </Press>
          <View style={styles.cancel}><TextButton label="Cancel" tone="primary" onPress={() => setConfirm(null)} /></View>
        </View>
      </Sheet>
      <Dialog visible={!!notice} title="Couldn't do that" body={notice ?? ''} actions={[{ label: 'OK', onPress: () => setNotice(null) }]} onClose={() => setNotice(null)} />
    </View>
  );
}

/** The page's one loud thing: a full-width ink button with the QR mark. */
function Ink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityRole="button" outerStyle={styles.inkOuter} style={[styles.button, styles.ink, { backgroundColor: c.ink }]}>
      <QrCode size={18} color={c.onInk} strokeWidth={1.75} />
      <Text numberOfLines={1} style={[ty.button, { color: c.onInk }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  me: { paddingHorizontal: 16, paddingTop: 8, gap: 4 },
  tile: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -8 },
  name: { flexShrink: 1 },
  rule: { height: 1, marginTop: 24 },
  head: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  headTitle: { flex: 1 },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  button: { height: 52, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  ink: { flexDirection: 'row', gap: 10 },
  inkOuter: { marginHorizontal: 16, marginTop: 24 },
  white: { color: '#FFFFFF' },
  actions: { gap: 8, marginTop: 24 },
  cancel: { alignItems: 'center' },
});
