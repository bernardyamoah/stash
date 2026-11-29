// Host for every in-app <Sheet> (see ui/Sheet.tsx), presented as a native form sheet.
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type as ty, useColors } from '../theme';
import { sheetStore, useSheetContent } from '../ui/Sheet';

export default function SheetRoute() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const content = useSheetContent();
  useEffect(() => {
    sheetStore.opened();
    return () => sheetStore.closed();
  }, []);
  return (
    <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} bounces={false}>
        {content?.title ? <Text style={[ty.title, { color: c.textPrimary }]}>{content.title}</Text> : null}
        {content?.children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 8 },
  body: { gap: 16, paddingHorizontal: 16, paddingTop: 8 },
});
