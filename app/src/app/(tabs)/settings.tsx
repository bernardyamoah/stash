// A14 Settings (mobile pass): a full-bleed list under a large app bar. The top row is the library
// at a glance; Saving holds the clipboard offer, the sort toggle and the Quick Settings tile;
// Devices adds a device or connects this phone (Pairing v2, app/pair/*). Values only, no explainers.
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Clipboard, CloudOff, HardDrive, Laptop, PanelTop, Puzzle, QrCode, RefreshCw, Shapes, Smartphone, SunMoon, Trash2,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import StashShare from '../../../modules/stash-share';
import { useLibraryVersion } from '../../find/query';
import { plural } from '../../organise/data';
import { ago, deviceName, syncLine } from '../../settings/Pairing';
import { formatBytes, libraryCounts, setPref, storageUsed, usePref } from '../../settings/prefs';
import { forgetDevice, listDevices, unpair, usePairing } from '../../sync';
import { type ThemeChoice, font, setThemeChoice, themeChoice, type as ty, useColors } from '../../theme';
import { useDockInset } from '../../ui/BottomNav';
import { Dialog } from '../../ui/Dialog';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';
import { ListDivider, ListRow, ListSubheader } from '../../ui/m3/List';
import { TextButton } from '../../ui/m3/TextButton';
import { Press } from '../../ui/Press';

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

// requestAddTileService is Android 13+; below that the row has nothing to do.
const tileOffer = () => Platform.OS === 'android' && Number(Platform.Version) >= 33 && !StashShare.tileAdded();

export default function SettingsScreen() {
  const c = useColors();
  const bar = useAppBarScroll();
  const top = useAppBarInset('large');
  const dockInset = useDockInset();
  const version = useLibraryVersion();
  const counts = useMemo(libraryCounts, [version]);
  const [used, setUsed] = useState<number | null>(null);
  const [theme, setTheme] = useState(themeChoice);
  const [picking, setPicking] = useState(false);
  const offer = usePref('offerClipboard');
  const sort = usePref('sortSaves');
  const [tile, setTile] = useState(tileOffer);
  const pairing = usePairing();
  const paired = pairing.state === 'paired' ? pairing : null;
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [confirm, setConfirm] = useState<Device | 'self' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);

  const loadDevices = useCallback(() => { if (paired) listDevices().then(setDevices, () => {}); }, [!!paired]);
  useEffect(() => setDevices(null), [loadDevices]); // a new library: never show the old one's devices
  // Walks the files, so only when the tab shows. The tick keeps "Synced · 5m ago" honest while it's open.
  useFocusEffect(useCallback(() => {
    setUsed(storageUsed());
    setTile(tileOffer());
    loadDevices();
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [loadDevices]));

  const forget = async (d: Device | 'self') => {
    setConfirm(null);
    try {
      if (d === 'self') await unpair();
      else { await forgetDevice(d.id); loadDevices(); }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Something went wrong');
    }
  };
  const addTile = () => StashShare.addTile().then((added) => { if (added) setTile(false); }, () => {});
  const pickTheme = (v: ThemeChoice) => { setPicking(false); setTheme(v); setThemeChoice(v); };

  const library = `${plural(counts.items, 'save')} · ${plural(counts.boards, 'board')}`;
  const list: Device[] = paired && devices ? devices : [{ id: 'self', name: deviceName(), kind: 'phone', lastSeen: now, current: true }];
  const manage = !!(paired && devices); // a listed device can be forgotten (this phone: unpaired)

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      <Animated.ScrollView onScroll={bar.onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingBottom: dockInset }}>
        {paired ? (
          <ListRow
            leading={<RefreshCw size={20} color={paired.lastSync && !paired.error ? c.success : c.textSecondary} strokeWidth={1.75} />}
            title={syncLine(paired, now)}
            supporting={paired.error ?? (devices ? `${library} · ${plural(devices.length, 'device')}` : library)}
          />
        ) : (
          <ListRow icon={CloudOff} title={library} />
        )}

        <ListDivider />
        <ListSubheader title="Saving" />
        <ListRow icon={Clipboard} title="Offer what I copied" supporting="When you open Stash" toggle={{ value: offer, onValueChange: (v) => setPref('offerClipboard', v) }} />
        <ListRow icon={Shapes} title="Sort new saves" supporting="Detect type, add tags" toggle={{ value: sort, onValueChange: (v) => setPref('sortSaves', v) }} />
        {tile ? (
          <ListRow icon={PanelTop} title="Quick Settings tile" supporting="Save the clipboard in one tap" trailing={<TextButton label="Add" tone="primary" onPress={addTile} />} />
        ) : null}

        <ListDivider />
        <ListSubheader title="Appearance" />
        <ListRow icon={SunMoon} title="Theme" value={THEMES.find((o) => o.value === theme)?.label} chevron onPress={() => setPicking(true)} />

        <ListDivider />
        <ListSubheader title="Devices" />
        {/* The Mac's Devices card (Bernard's pick, 29 Nov): one rounded card, a row per device, the pair row last. */}
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          {list.map((d, i) => {
            const Icon = KIND_ICON[d.kind] ?? Smartphone;
            const name = d.current ? deviceName() : d.name;
            return (
              <Press
                key={d.id}
                onPress={manage ? () => setConfirm(d.current ? 'self' : d) : undefined}
                accessibilityRole={manage ? 'button' : undefined}
                accessibilityLabel={manage ? (d.current ? `${name}, this phone, unpair` : `${name}, forget`) : undefined}
                style={[styles.deviceRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.border }]}
              >
                <Icon size={20} color={c.textSecondary} strokeWidth={1.75} />
                <View style={styles.deviceText}>
                  <Text numberOfLines={1} style={[ty.body, { color: c.textPrimary }]}>{name}</Text>
                  <Text numberOfLines={1} style={[ty.supporting, { color: c.textSecondary }]}>{d.current ? 'This phone' : ago(d.lastSeen, now)}</Text>
                </View>
              </Press>
            );
          })}
          <View style={[styles.deviceRow, { borderTopWidth: 1, borderTopColor: c.border }]}>
            <QrCode size={20} color={c.textSecondary} strokeWidth={1.75} />
            <Text numberOfLines={1} style={[ty.body, styles.deviceText, { color: c.textPrimary }]}>{paired ? 'Add a device' : 'Connect to your Stash'}</Text>
            <Press onPress={() => router.push(paired ? '/pair/add' : '/onboarding')} accessibilityRole="button" style={[styles.ink, { backgroundColor: c.ink }]}>
              <Text style={[styles.inkLabel, { color: c.onInk }]}>{paired ? 'Show code' : 'Connect'}</Text>
            </Press>
          </View>
        </View>

        <ListDivider />
        <ListSubheader title="Storage" />
        <ListRow icon={HardDrive} title={used === null ? ' ' : formatBytes(used)} />
        <ListRow icon={Trash2} title="Trash" chevron onPress={() => router.push('/trash')} />

        <Text style={[ty.label, styles.version, { color: c.textTertiary }]}>Stash {Constants.expoConfig?.version}</Text>
      </Animated.ScrollView>
      <AppBar variant="large" title="Settings" scrollY={bar.scrollY} />

      <Dialog visible={picking} title="Theme" actions={[{ label: 'Cancel', onPress: () => setPicking(false) }]} onClose={() => setPicking(false)}>
        <View style={styles.radios} accessibilityRole="radiogroup">
          {THEMES.map((o) => <Radio key={o.value} label={o.label} on={o.value === theme} onPress={() => pickTheme(o.value)} />)}
        </View>
      </Dialog>
      <Dialog
        visible={!!confirm}
        title={confirm === 'self' ? 'Unpair this phone?' : `Forget ${confirm?.name}?`}
        body={confirm === 'self'
          ? 'Your saves stay on this phone. It stops syncing until you pair it again.'
          : 'It stops syncing. Pairing it again needs a new code.'}
        actions={[
          { label: 'Cancel', onPress: () => setConfirm(null) },
          { label: confirm === 'self' ? 'Unpair' : 'Forget', tone: 'danger', onPress: () => confirm && forget(confirm) },
        ]}
        onClose={() => setConfirm(null)}
      />
      <Dialog visible={!!notice} title="Couldn't do that" body={notice ?? ''} actions={[{ label: 'OK', onPress: () => setNotice(null) }]} onClose={() => setNotice(null)} />
    </View>
  );
}

type Device = Awaited<ReturnType<typeof listDevices>>[number];
const KIND_ICON: Record<string, typeof Smartphone> = { phone: Smartphone, desktop: Laptop, extension: Puzzle };

/** A14c option: 56dp, a 20dp radio (cobalt ring and dot when on), 15/400 label. */
function Radio({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={styles.radioRow}>
      <View style={[styles.radio, { borderColor: on ? c.accent : c.textSecondary }]}>
        {on ? <View style={[styles.dot, { backgroundColor: c.accent }]} /> : null}
      </View>
      <Text style={[ty.body, { color: c.textPrimary }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  card: { marginHorizontal: 16, marginBottom: 8, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  deviceRow: { minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 16 },
  deviceText: { flex: 1, minWidth: 0, gap: 2 },
  ink: { height: 36, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  inkLabel: { fontFamily: font.w450, fontSize: 14, lineHeight: 18 },
  version: { textAlign: 'center', paddingTop: 16 },
  radios: { marginHorizontal: -24 },
  radioRow: { height: 56, paddingHorizontal: 24, gap: 16, flexDirection: 'row', alignItems: 'center' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
