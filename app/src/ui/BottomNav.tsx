// Android bottom nav (stash.pen "Bottom nav · 80", MOBILE-PASS G8): four peers, 80dp above the
// gesture inset, a 64 × 32 indicator pill on the active one and 12/450 labels.
// It also hosts the multi-select SelectionBar, which crossfades over the tabs in place.
import { House, LayoutGrid, Search, Settings } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tabs } from 'expo-router';
import { type as ty, useColors } from '../theme';
import { Press } from './Press';
import { SelectionBar } from '../organise/SelectionBar';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The nav's height above the gesture inset. A tab screen ends at the nav's top edge. */
export const NAV_HEIGHT = 80;

const ICONS = { index: House, boards: LayoutGrid, search: Search, settings: Settings } as const;

export function BottomNav({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    // 12 + 32 pill + 4 + 16 label + 16 = 80, plus the 1px top hairline and the gesture inset.
    <View style={[styles.nav, { backgroundColor: c.surface, borderTopColor: c.border, height: NAV_HEIGHT + 1 + insets.bottom, paddingBottom: 16 + insets.bottom }]}>
      {state.routes.map((route, i) => {
        const on = state.index === i;
        const Icon = ICONS[route.name as keyof typeof ICONS] ?? House;
        const label = descriptors[route.key].options.title ?? route.name;
        const go = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Press key={route.key} onPress={go} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} outerStyle={styles.flex} style={styles.item}>
            <View style={[styles.pill, on && { backgroundColor: c.sunken }]}>
              <Icon size={24} color={on ? c.textPrimary : c.textSecondary} strokeWidth={1.75} />
            </View>
            <Text numberOfLines={1} style={[ty.labelStrong, { color: on ? c.textPrimary : c.textSecondary }]}>{label}</Text>
          </Press>
        );
      })}
      <SelectionBar />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', paddingTop: 12, paddingHorizontal: 8, borderTopWidth: 1 },
  flex: { flex: 1 },
  item: { alignItems: 'center', gap: 4 },
  // Half the height, not radius.pill: Android drew 999 as a square once the fill toggled on a tab switch.
  pill: { width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
