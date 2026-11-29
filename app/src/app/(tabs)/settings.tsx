// A14 Settings. There's no sync Worker yet, so the top row and Devices show the phone on its
// own; saving options with nothing behind them (clipboard offer, sort toggle, tile, export) wait.
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, QrCode, Smartphone } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryVersion } from '../../find/query';
import { plural } from '../../organise/data';
import { formatBytes, libraryCounts, storageUsed } from '../../settings/prefs';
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
  const [pairing, setPairing] = useState(false);

  // Walks the files, so only when the tab shows.
  useFocusEffect(useCallback(() => setUsed(storageUsed()), []));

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
            <Smartphone size={22} color={c.textSecondary} strokeWidth={1.75} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.statusTitle, { color: c.textPrimary }]}>Phone only</Text>
            <Text style={[styles.sub, { color: c.textSecondary }]}>
              {plural(counts.items, 'save')} · {plural(counts.boards, 'board')} · not paired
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
          <Row icon={<Smartphone size={20} color={c.textSecondary} strokeWidth={1.75} />} label={Constants.deviceName ?? 'Android phone'} sub="This phone" />
          <Row icon={<QrCode size={20} color={c.textPrimary} strokeWidth={1.75} />} label="Pair a device" chevron last onPress={() => setPairing(true)} />
        </Section>

        <Section label="Storage">
          <Row label={used === null ? ' ' : formatBytes(used)} sub="On this phone" />
          <Row label="Trash" chevron last onPress={() => router.push('/trash')} />
        </Section>

        <Text style={[ty.label, styles.version, { color: c.textSecondary }]}>Stash {Constants.expoConfig?.version}</Text>
      </ScrollView>

      <Dialog
        visible={pairing}
        title="Pair a device"
        body="Pairing comes with sync. Until then, everything stays on this phone."
        actions={[{ label: 'OK', onPress: () => setPairing(false) }]}
        onClose={() => setPairing(false)}
      />
    </View>
  );
}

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
