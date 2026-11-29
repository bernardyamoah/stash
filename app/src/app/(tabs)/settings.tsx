// A14 Settings. The top row is the sync status; Devices pairs this phone with a library
// (settings/Pairing.tsx). Saving options with nothing behind them (clipboard offer, sort toggle, tile, export) wait.
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, Cloud, Monitor, Puzzle, QrCode, Smartphone } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryVersion } from '../../find/query';
import { plural } from '../../organise/data';
import { CodeSheet, PairSheet, ago, deviceName, syncLine } from '../../settings/Pairing';
import { formatBytes, libraryCounts, storageUsed } from '../../settings/prefs';
import { forgetDevice, listDevices, unpair, usePairing } from '../../sync';
import { type ThemeChoice, font, radius, setThemeChoice, themeChoice, type as ty, useColors } from '../../theme';
import { Dialog } from '../../ui/Dialog';
import { Press } from '../../ui/Press';

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

export default function SettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const version = useLibraryVersion();
  const counts = useMemo(libraryCounts, [version]);
  const [used, setUsed] = useState<number | null>(null);
  const [theme, setTheme] = useState(themeChoice);
  const pairing = usePairing();
  const paired = pairing.state === 'paired' ? pairing : null;
  const [sheet, setSheet] = useState<'pair' | 'code' | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [confirm, setConfirm] = useState<Device | 'self' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);

  const loadDevices = useCallback(() => { if (paired) listDevices().then(setDevices, () => {}); }, [!!paired]);
  useEffect(() => setDevices(null), [loadDevices]); // a new library: never show the old one's devices
  // Walks the files, so only when the tab shows. The tick keeps "Synced · 5m ago" honest while it's open.
  useFocusEffect(useCallback(() => {
    setUsed(storageUsed());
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

  const pickTheme = (v: ThemeChoice) => { setTheme(v); setThemeChoice(v); };

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View style={styles.topBar}>
        <Text style={[ty.display, { color: c.textPrimary }]}>Settings</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.status}>
          <View style={[styles.statusIcon, { backgroundColor: c.sunken }]}>
            {paired
              ? <Cloud size={22} color={c.textSecondary} strokeWidth={1.75} />
              : <Smartphone size={22} color={c.textSecondary} strokeWidth={1.75} />}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.statusLine}>
              {paired ? <View style={[styles.dot, { backgroundColor: paired.lastSync && !paired.error ? c.success : c.textTertiary }]} /> : null}
              <Text numberOfLines={1} style={[styles.statusTitle, { color: c.textPrimary, flexShrink: 1 }]}>
                {paired ? syncLine(paired, now) : 'Phone only'}
              </Text>
            </View>
            <Text numberOfLines={2} style={[styles.sub, { color: c.textSecondary }]}>
              {paired?.error ?? `${plural(counts.items, 'save')} · ${plural(counts.boards, 'board')} · ${paired ? hostOf(paired.baseUrl) : 'not paired'}`}
            </Text>
          </View>
        </View>

        <Section label="Appearance">
          <Row label="Theme" last right={
            <View style={[styles.segmented, { backgroundColor: c.sunken }]} accessibilityRole="radiogroup">
              {THEMES.map((o) => {
                const on = o.value === theme;
                return (
                  <Press key={o.value} onPress={() => pickTheme(o.value)} hitSlop={{ top: 11, bottom: 11 }} accessibilityRole="radio"
                    accessibilityState={{ selected: on }} style={[styles.segment, on && { backgroundColor: c.surface }]}>
                    <Text style={[styles.segmentText, { color: on ? c.textPrimary : c.textSecondary }]}>{o.label}</Text>
                  </Press>
                );
              })}
            </View>
          } />
        </Section>

        <Section label="Devices">
          {(paired && devices ? devices : [{ id: 'self', name: deviceName(), kind: 'phone', lastSeen: now, current: true }]).map((d) => {
            const Icon = KIND_ICON[d.kind] ?? Smartphone;
            return (
              <Row
                key={d.id}
                icon={<Icon size={20} color={c.textSecondary} strokeWidth={1.75} />}
                label={d.name}
                sub={d.current ? 'This phone' : `Seen ${ago(d.lastSeen, now)}`}
                right={d.current ? null : (
                  <Press onPress={() => setConfirm(d)} hitSlop={16} accessibilityRole="button" accessibilityLabel={`Forget ${d.name}`}>
                    <Text style={[ty.cardTitle, { color: c.textSecondary }]}>Forget</Text>
                  </Press>
                )}
              />
            );
          })}
          <Row icon={<QrCode size={20} color={c.textPrimary} strokeWidth={1.75} />} label={paired ? 'Pair a device' : 'Pair with a library'}
            chevron last={!paired} onPress={() => setSheet(paired ? 'code' : 'pair')} />
          {paired ? <Row label="Unpair this phone" last onPress={() => setConfirm('self')} /> : null}
        </Section>

        <Section label="Storage">
          <Row label={used === null ? ' ' : formatBytes(used)} sub="On this phone" />
          <Row label="Trash" chevron last onPress={() => router.push('/trash')} />
        </Section>

        <Text style={[ty.label, styles.version, { color: c.textSecondary }]}>Stash {Constants.expoConfig?.version}</Text>
      </ScrollView>

      <PairSheet visible={sheet === 'pair'} onClose={() => setSheet(null)} />
      <CodeSheet visible={sheet === 'code'} baseUrl={paired?.baseUrl ?? ''} onClose={() => { setSheet(null); loadDevices(); }} />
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
const KIND_ICON: Record<string, typeof Smartphone> = { phone: Smartphone, desktop: Monitor, extension: Puzzle };
const hostOf = (url: string) => url.replace(/^https?:\/\//, '');

function Section({ label, children }: { label: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[ty.labelStrong, { color: c.textSecondary }]}>{label}</Text>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.border }]}>{children}</View>
    </View>
  );
}

function Row({ icon, label, sub, right, chevron, last, onPress }: {
  icon?: ReactNode; label: string; sub?: string; right?: ReactNode; chevron?: boolean; last?: boolean; onPress?: () => void;
}) {
  const c = useColors();
  const body = (
    <>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={[styles.rowLabel, { color: c.textPrimary }]}>{label}</Text>
        {sub ? <Text numberOfLines={1} style={[styles.sub, { color: c.textSecondary }]}>{sub}</Text> : null}
      </View>
      {right}
      {chevron ? <ChevronRight size={18} color={c.textSecondary} strokeWidth={1.75} /> : null}
    </>
  );
  const line = [styles.row, !last && { borderBottomWidth: 1, borderBottomColor: c.border }];
  return onPress
    ? <Press onPress={onPress} outerStyle={line} style={styles.rowInner}>{body}</Press>
    : <View style={[line, styles.rowInner]}>{body}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { height: 56, paddingHorizontal: 16, justifyContent: 'center' },
  body: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 24, gap: 24 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  statusIcon: { width: 52, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  statusTitle: { fontFamily: font.w550, fontSize: 18, lineHeight: 22, letterSpacing: -0.36 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  sub: { fontFamily: font.w400, fontSize: 13, lineHeight: 16 },
  group: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { minHeight: 56, justifyContent: 'center' },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  rowLabel: { fontFamily: font.w450, fontSize: 15, lineHeight: 19, letterSpacing: -0.15 },
  segmented: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 9 },
  segment: { height: 26, paddingHorizontal: 10, borderRadius: radius.menuRow, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  version: { textAlign: 'center' },
});
