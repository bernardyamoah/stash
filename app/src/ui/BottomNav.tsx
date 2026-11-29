// Android bottom nav (stash.pen "Bottom nav"): four peers; the active one gets the sunken pill.
import { House, LayoutGrid, Search, Settings } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tabs } from 'expo-router';
import { radius, type as ty, useColors } from '../theme';
import { Press } from './Press';
import { SelectionBar } from '../organise/SelectionBar';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS = { index: House, boards: LayoutGrid, search: Search, settings: Settings } as const;

export function BottomNav({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: 6 + insets.bottom }]}>
      {state.routes.map((route, i) => {
        const on = state.index === i;
        const Icon = ICONS[route.name as keyof typeof ICONS] ?? House;
        const label = descriptors[route.key].options.title ?? route.name;
        const go = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Press key={route.key} onPress={go} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} outerStyle={{ flex: 1 }} style={styles.item}>
            <View style={[styles.pill, on && { backgroundColor: c.sunken }]}>
              <Icon size={22} color={on ? c.textPrimary : c.textSecondary} strokeWidth={1.75} />
            </View>
            <Text style={[ty.labelStrong, { color: on ? c.textPrimary : c.textSecondary }]}>{label}</Text>
          </Press>
        );
      })}
      <SelectionBar />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', paddingTop: 10, paddingHorizontal: 8, borderTopWidth: 1 },
  item: { alignItems: 'center', gap: 4 },
  pill: { width: 56, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
