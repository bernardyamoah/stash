// A14b Trash, reached from Settings. Tap a card to restore it; "Empty Trash" deletes for good
// behind a confirm. Each item also goes on its own 30 days after it was trashed.
import { Hourglass } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Item, purgeItems, restoreItems, subscribe, trashItems, trashedItems } from '../db';
import { plural, purgeExpired } from '../organise/data';
import { radius, type as ty, useColors } from '../theme';
import { Dialog } from '../ui/Dialog';
import { Grid } from '../ui/Grid';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { TopBar } from '../ui/TopBar';

const restore = (item: Item) => {
  restoreItems([item.id]);
  snack({ text: 'Restored', undo: () => trashItems([item.id]) });
};

export default function Trash() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Item[]>(trashedItems);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    purgeExpired();
    setItems(trashedItems());
    return subscribe(() => setItems(trashedItems()));
  }, []);

  const n = items.length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        right={n ? (
          <Press onPress={() => setConfirm(true)} hitSlop={14} accessibilityRole="button" style={styles.empty}>
            <Text style={[ty.labelStrong, { color: c.danger }]}>Empty Trash</Text>
          </Press>
        ) : null}
      />
      <Grid
        items={items}
        onPress={restore}
        bottom={insets.bottom + 24}
        header={
          <View style={styles.header}>
            <Text style={[ty.display, { color: c.textPrimary }]}>Trash</Text>
            {n ? (
              <View style={[styles.notice, { backgroundColor: c.sunken }]}>
                <Hourglass size={16} color={c.textSecondary} strokeWidth={1.75} />
                <Text style={[styles.noticeText, { color: c.textSecondary }]}>{plural(n, 'item')} · each goes 30 days after you trash it</Text>
              </View>
            ) : null}
          </View>
        }
        empty={<Text style={[ty.body, { color: c.textSecondary, textAlign: 'center', marginTop: 48 }]}>Nothing in Trash</Text>}
      />
      <Dialog
        visible={confirm}
        title="Empty Trash?"
        body={`${plural(n, 'item')} will be deleted for good. This can't be undone.`}
        onClose={() => setConfirm(false)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setConfirm(false) },
          { label: 'Empty Trash', tone: 'danger', onPress: () => { purgeItems(items.map((i) => i.id)); setConfirm(false); } },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingHorizontal: 12, height: 40, justifyContent: 'center' },
  header: { gap: 16, paddingHorizontal: 16, paddingBottom: 8 },
  notice: { minHeight: 44, borderRadius: radius.input, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  noticeText: { flex: 1, fontFamily: ty.body.fontFamily, fontSize: 13, lineHeight: 16 },
});
