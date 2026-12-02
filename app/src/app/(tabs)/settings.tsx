// A14 Settings (C · Devices page): a full-bleed list under a large app bar. The top row is the library
// at a glance, the next opens Devices (app/devices.tsx); Saving holds the clipboard offer, the sort
// toggle and the Quick Settings tile. Values only, no explainers.
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChartNoAxesColumn, Clipboard, CloudCheck, CloudOff, HardDrive, Info, LayoutGrid, MonitorSmartphone, PanelTop, Shapes, SunMoon, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import StashShare from '../../../modules/stash-share';
import { isPostHogConfigured } from '../../analytics/posthog';
import { useLibraryVersion } from '../../find/query';
import { plural } from '../../organise/data';
import { deviceName, syncLine } from '../../settings/Pairing';
import { formatBytes, libraryCounts, setPref, setUsageSharing, storageUsed, usePref } from '../../settings/prefs';
import { listDevices, usePairing } from '../../sync';
import { type ThemeChoice, setThemeChoice, themeChoice, type as ty, useColors } from '../../theme';
import { useDockInset } from '../../ui/BottomNav';
import { Dialog } from '../../ui/Dialog';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';
import { ListDivider, ListRow, ListSubheader } from '../../ui/m3/List';
import { TextButton } from '../../ui/m3/TextButton';
import { Press } from '../../ui/Press';
import { UpdateRow } from '../../update/UpdateRow';
import { useUpdate } from '../../update/store';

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
  const file = usePref('fileSaves');
  const usage = usePref('shareUsage');
  const [tile, setTile] = useState(tileOffer);
  const pairing = usePairing();
  const paired = pairing.state === 'paired' ? pairing : null;
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const installed = useUpdate().installed;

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

  const addTile = () => StashShare.addTile().then((added) => { if (added) setTile(false); }, () => {});
  const pickTheme = (v: ThemeChoice) => { setPicking(false); setTheme(v); setThemeChoice(v); };

  const library = `${plural(counts.items, 'save')} · ${plural(counts.boards, 'board')}`;
  // This phone first, then the others in pairing order.
  const names = paired && devices ? [...devices].sort((a, b) => Number(b.current) - Number(a.current)).map((d) => d.name) : [deviceName()];

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      <Animated.ScrollView onScroll={bar.onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingBottom: dockInset }}>
        <UpdateRow />
        {paired ? (
          <ListRow
            leading={paired.error
              ? <CloudOff size={20} color={c.textSecondary} strokeWidth={1.75} />
              : <CloudCheck size={20} color={paired.lastSync ? c.success : c.textSecondary} strokeWidth={1.75} />}
            title={syncLine(paired, now)}
            supporting={paired.error ?? library}
          />
        ) : (
          <ListRow icon={CloudOff} title={library} />
        )}
        <ListRow
          icon={MonitorSmartphone}
          title="Devices"
          supporting={names.join(' · ')}
          value={paired && devices ? String(devices.length) : undefined}
          chevron
          onPress={() => router.push('/devices')}
        />

        <ListDivider />
        <ListSubheader title="Saving" />
        <ListRow icon={Clipboard} title="Ask to save what I copy" toggle={{ value: offer, onValueChange: (v) => setPref('offerClipboard', v) }} />
        <ListRow icon={Shapes} title="Sort new saves" toggle={{ value: sort, onValueChange: (v) => setPref('sortSaves', v) }} />
        {paired ? (
          <ListRow icon={LayoutGrid} title="File new saves into boards" toggle={{ value: file, onValueChange: (v) => setPref('fileSaves', v) }} />
        ) : null}
        {tile ? (
          <ListRow icon={PanelTop} title="Quick Settings tile" trailing={<TextButton label="Add" tone="primary" onPress={addTile} />} />
        ) : null}

        <ListDivider />
        <ListSubheader title="Appearance" />
        <ListRow icon={SunMoon} title="Theme" value={THEMES.find((o) => o.value === theme)?.label} chevron onPress={() => setPicking(true)} />

        <ListDivider />
        <ListSubheader title="Storage" />
        <ListRow icon={HardDrive} title="Used" value={used === null ? undefined : formatBytes(used)} />
        <ListRow icon={Trash2} title="Trash" chevron onPress={() => router.push('/trash')} />

        {isPostHogConfigured ? (
          <>
            <ListDivider />
            <ListSubheader title="Privacy" />
            <ListRow icon={ChartNoAxesColumn} title="Share anonymous usage" toggle={{ value: usage, onValueChange: setUsageSharing }} />
          </>
        ) : null}


        <ListDivider />
        <ListRow icon={Info} title="About Stash" value={installed} chevron onPress={() => router.push('/about')} />
      </Animated.ScrollView>
      <AppBar variant="large" title="Settings" scrollY={bar.scrollY} />

      <Dialog visible={picking} title="Theme" actions={[{ label: 'Cancel', onPress: () => setPicking(false) }]} onClose={() => setPicking(false)}>
        <View style={styles.radios} accessibilityRole="radiogroup">
          {THEMES.map((o) => <Radio key={o.value} label={o.label} on={o.value === theme} onPress={() => pickTheme(o.value)} />)}
        </View>
      </Dialog>
    </View>
  );
}

type Device = Awaited<ReturnType<typeof listDevices>>[number];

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
  radios: { marginHorizontal: -24 },
  radioRow: { height: 56, paddingHorizontal: 24, gap: 16, flexDirection: 'row', alignItems: 'center' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
