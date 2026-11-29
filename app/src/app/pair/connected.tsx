// A23 connected (Pairing v2), on the device that just joined: the tick, the device it joined through,
// and its saves arriving as sync pulls them in, each rising 8px, 300ms ease-out, 60ms apart, under a
// fade. Done (or back) goes Home on first launch, else back to Settings.
import { StatusBar } from 'expo-status-bar';
import { CloudDownload } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { allItems } from '../../db';
import { useLibraryVersion } from '../../find/query';
import { plural } from '../../organise/data';
import { type Device, DeviceChip, Primary, Tick, finishPairing, pairedWith } from '../../settings/PairKit';
import { type as ty, useColors } from '../../theme';
import { Card } from '../../ui/Card';
import { GUTTER, MARGIN, retryItem } from '../../ui/Grid';
import { rise } from '../../ui/Illo';

const SHOWN = 6;

export default function Connected() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [other, setOther] = useState<Device | null>(null);
  const version = useLibraryVersion();
  const items = useMemo(allItems, [version]);
  const [order] = useState(() => new Map<string, number>()); // arrival order, for the 60ms stagger

  useEffect(() => { pairedWith().then(setOther); }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { finishPairing(); return true; });
    return () => sub.remove();
  }, []);

  const shown = items.slice(0, SHOWN);
  let next = order.size;
  for (const i of shown) if (!order.has(i.id)) order.set(i.id, next++);
  const w = (width - MARGIN * 2 - GUTTER) / 2;
  const col = (k: number) => shown.filter((_, i) => i % 2 === k).map((item) => (
    <Animated.View key={item.id} entering={rise(reduced ? 0 : 8, 300, ((order.get(item.id) ?? 0) % SHOWN) * 60)}>
      <Card item={item} width={w} onRetry={retryItem} />
    </Animated.View>
  ));

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="auto" />
      <View style={styles.head}>
        <Tick />
        <Text style={[ty.display, { color: c.textPrimary }]}>Connected</Text>
        {other ? <DeviceChip device={other} /> : <View style={styles.chipSpace} />}
      </View>
      <View style={styles.sync}>
        <CloudDownload size={16} color={c.textSecondary} strokeWidth={1.75} />
        <Text style={[styles.count, { color: c.textSecondary }]}>{plural(items.length, 'save')}</Text>
      </View>
      <View style={styles.grid}>
        <View style={styles.column}>{col(0)}</View>
        <View style={styles.column}>{col(1)}</View>
        <Svg style={styles.fade} pointerEvents="none">
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#fade)" />
        </Svg>
      </View>
      <View style={styles.footer}><Primary label="Done" onPress={finishPairing} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { alignItems: 'center', gap: 16, paddingTop: 56, paddingHorizontal: 24 },
  chipSpace: { height: 36 },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: MARGIN, paddingTop: 40, paddingBottom: 8 },
  count: { fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] },
  grid: { flex: 1, flexDirection: 'row', gap: GUTTER, paddingHorizontal: MARGIN, overflow: 'hidden' },
  column: { flex: 1, gap: GUTTER },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 },
  footer: { paddingHorizontal: 24, paddingTop: 16 },
});
