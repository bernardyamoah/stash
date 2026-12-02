// A14b Trash, reached from Settings: a large bar ("8 items · kept 30 days") and the trashed cards,
// dimmed. Tapping one opens A14d, a sheet with Restore and Delete now; "Empty Trash" deletes
// everything for good behind a confirm. Each item also goes on its own 30 days after it was trashed.
import { Trash2, Undo2 } from 'lucide-react-native';
import { useEffect, useState, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { posthog } from '../analytics/posthog';
import { TYPE_LABEL } from '../classify';
import { type Item, purgeItems, restoreItems, subscribe, trashItems, trashedItems } from '../db';
import { plural, purgeExpired } from '../organise/data';
import { describeSource } from '../sources';
import { type as ty, useColors } from '../theme';
import { SourceMark } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Grid } from '../ui/Grid';
import { EmptyState } from '../ui/Illo';
import { Sheet } from '../ui/Sheet';
import { snack } from '../ui/Snackbar';
import { AppBar, useAppBarInset, useAppBarScroll } from '../ui/m3/AppBar';
import { ListRow, ListThumb } from '../ui/m3/List';
import { TextButton } from '../ui/m3/TextButton';

const DAY = 86_400_000;
const daysLeft = (deleted: number | null) => Math.max(1, Math.ceil(((deleted ?? Date.now()) + 30 * DAY - Date.now()) / DAY));
// The pen draws trashed cards at 55%: they read as gone without hiding what they are.
const dim = (_: Item, card: ReactElement) => <View style={styles.dim}>{card}</View>;

export default function Trash() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Item[]>(trashedItems);
  const [confirm, setConfirm] = useState(false);
  const [picked, setPicked] = useState<Item | null>(null);
  const bar = useAppBarScroll();
  const top = useAppBarInset('large');
  useEffect(() => {
    purgeExpired();
    setItems(trashedItems());
    return subscribe(() => setItems(trashedItems()));
  }, []);

  const restore = (item: Item) => {
    setPicked(null);
    restoreItems([item.id]);
    posthog?.capture('item_restored', { item_type: item.type });
    snack({ text: 'Restored', undo: () => trashItems([item.id]) });
  };
  const remove = (item: Item) => {
    setPicked(null);
    purgeItems([item.id]);
    posthog?.capture('items_permanently_deleted', { item_count: 1 });
    snack({ text: 'Deleted' });
  };

  const n = items.length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Grid
        items={items}
        top={top}
        onScroll={bar.onScroll}
        onPress={setPicked}
        wrap={dim}
        animate
        bottom={insets.bottom + 24}
        empty={<View style={{ paddingTop: 48 }}><EmptyState kind="trash" line="Nothing in Trash" /></View>}
      />
      <AppBar
        variant="large"
        back
        title="Trash"
        supporting={n ? `${plural(n, 'item')} · kept 30 days` : undefined}
        scrollY={bar.scrollY}
        actions={n ? <TextButton label="Empty Trash" tone="danger" onPress={() => setConfirm(true)} /> : null}
      />
      <Sheet visible={!!picked} onClose={() => setPicked(null)}>
        {picked ? <Picked item={picked} onRestore={() => restore(picked)} onDelete={() => remove(picked)} /> : null}
      </Sheet>
      <Dialog
        visible={confirm}
        title="Empty Trash?"
        body={`${plural(n, 'item')} will be deleted for good. This can't be undone.`}
        onClose={() => setConfirm(false)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setConfirm(false) },
          { label: 'Empty Trash', tone: 'danger', onPress: () => { purgeItems(items.map((i) => i.id)); posthog?.capture('items_permanently_deleted', { item_count: items.length }); setConfirm(false); } },
        ]}
      />
    </View>
  );
}

/** A14d: the item (thumb, title, source · days left), then Restore and Delete now. */
function Picked({ item, onRestore, onDelete }: { item: Item; onRestore: () => void; onDelete: () => void }) {
  const c = useColors();
  const s = describeSource(item.source, item.type);
  const left = daysLeft(item.deleted);
  return (
    // The sheet pads 16dp; list rows run full bleed.
    <View style={styles.bleed}>
      <View style={styles.item}>
        <ListThumb uri={item.media} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={[ty.body, { color: c.textPrimary }]}>{item.title ?? item.text ?? TYPE_LABEL[item.type]}</Text>
          <View style={styles.meta}>
            <SourceMark s={s} icon={item.icon} c={c} />
            <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary, flexShrink: 1 }]}>{s.label}</Text>
            <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
            <Text style={[ty.label, { color: c.textSecondary }]}>{plural(left, 'day')} left</Text>
          </View>
        </View>
      </View>
      <View style={styles.rows}>
        <ListRow icon={Undo2} title="Restore" onPress={onRestore} />
        <ListRow icon={Trash2} title="Delete now" danger onPress={onDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.55 },
  bleed: { marginHorizontal: -16 },
  item: { height: 72, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rows: { paddingVertical: 8 },
});
