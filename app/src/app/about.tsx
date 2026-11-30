// About (stash.pen "About · phone": A · Centred stack, as on the Mac), from the last Settings row.
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowUpRight, Bookmark, ChevronRight, Check, CloudCheck, CloudOff, LayoutGrid } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryVersion } from '../find/query';
import { ago } from '../settings/Pairing';
import { ABOUT_LINKS } from '../settings/links';
import { libraryCounts } from '../settings/prefs';
import { usePairing } from '../sync';
import { type as ty, useColors } from '../theme';
import { Mark } from '../ui/Mark';
import { AppBar } from '../ui/m3/AppBar';
import { ListDivider, ListRow, ListSubheader } from '../ui/m3/List';
import { UpdateRow } from '../update/UpdateRow';
import { useUpdate } from '../update/store';

export default function AboutScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const version = useLibraryVersion();
  const counts = useMemo(libraryCounts, [version]);
  const pairing = usePairing();
  const paired = pairing.state === 'paired' ? pairing : null;
  const { update, installed, checked } = useUpdate();
  // The tick keeps "2m ago" honest while the page is open.
  const [, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []));

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      <AppBar title="About" back />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={styles.hero}>
          <Mark size={96} />
          <Text style={[ty.display, styles.name, { color: c.textPrimary }]}>Stash</Text>
          <Text style={[ty.supporting, { color: c.textSecondary }]}>Version {installed}</Text>
          {checked && !update ? (
            <View style={[styles.chip, { backgroundColor: c.sunken }]}>
              <Check size={16} color={c.success} strokeWidth={2} />
              <Text style={[ty.cardTitle, { color: c.textPrimary }]}>Up to date</Text>
            </View>
          ) : null}
        </View>
        <UpdateRow />

        <ListDivider />
        <ListSubheader title="Library" />
        <ListRow icon={Bookmark} title="Saves" value={counts.items.toLocaleString()} />
        <ListRow icon={LayoutGrid} title="Boards" value={counts.boards.toLocaleString()} />
        {paired ? (
          <ListRow
            leading={paired.error
              ? <CloudOff size={20} color={c.danger} strokeWidth={1.75} />
              : <CloudCheck size={20} color={paired.lastSync ? c.success : c.textSecondary} strokeWidth={1.75} />}
            title="Last sync"
            value={paired.error ? 'Not synced' : paired.lastSync ? ago(paired.lastSync) : 'Syncing'}
          />
        ) : null}

        <ListDivider />
        <ListSubheader title="Links" />
        {ABOUT_LINKS.map((l) => (
          <ListRow key={l.title} icon={l.icon} title={l.title} onPress={() => (l.inApp ? router.push('/whats-new') : void Linking.openURL(l.url))}
            trailing={l.inApp ? <ChevronRight size={20} color={c.textTertiary} strokeWidth={1.75} /> : <ArrowUpRight size={20} color={c.textTertiary} strokeWidth={1.75} />} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: { alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24 },
  name: { marginTop: 12 },
  chip: { marginTop: 8, height: 32, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
