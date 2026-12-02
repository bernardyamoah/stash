// A12 action bar: the ink pill of stash.pen "Nav bar variants · phone" A. It takes the floating dock's place
// (and a board page's bottom edge), crossfading in 200ms ease-out and out in 160ms (motion-spec 2.4).
// The parent positions it; on tabs that's the dock row, since the tab bar paints over the screen.
import { FolderPlus, Share2, Tag, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Share, StyleSheet, Text, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { posthog } from '../analytics/posthog';
import { slug } from '../capture/text';
import { type Board, addToBoard, createBoard, getItem, restoreItems, trashItems } from '../db';
import { cssEase, font, useColors } from '../theme';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { BoardPicker, FieldSheet } from './BoardSheets';
import { plural, tagItems } from './data';
import { selection, useSelecting } from './selection';

export function SelectionBar() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const selecting = useSelecting();
  const [sheet, setSheet] = useState<'board' | 'new' | 'tag' | null>(null);
  const [count, setCount] = useState(0); // frozen while a sheet is open
  const [opened, setOpened] = useState(0); // keys the sheets, so each opening starts fresh
  const close = () => setSheet(null);
  const open = (s: 'board' | 'tag') => { setCount(selection.ids.length); setOpened((n) => n + 1); setSheet(s); };

  const added = (boards: Board[]) => {
    const itemCount = selection.ids.length;
    for (const b of boards) addToBoard(b.id, selection.ids);
    posthog?.capture('items_added_to_board', { board_count: boards.length, item_count: itemCount });
    close();
    selection.end();
    snack({ text: boards.length === 1 ? `Added to ${boards[0].name}` : `Added to ${plural(boards.length, 'board')}` });
  };

  const share = () => {
    const text = selection.ids.map((id) => { const i = getItem(id); return i?.url ?? i?.text; }).filter(Boolean).join('\n\n');
    // shortcut: links and text only; pictures need expo-sharing for a file share.
    if (!text) return snack({ text: 'Only links and text can be shared' });
    Share.share({ message: text }).catch(() => undefined);
    selection.end();
  };

  const remove = () => {
    const ids = selection.ids;
    trashItems(ids);
    posthog?.capture('items_trashed', { item_count: ids.length });
    selection.end();
    snack({ text: `${plural(ids.length, 'item')} moved to Trash`, undo: () => restoreItems(ids) });
  };

  return (
    <>
      <Animated.View
        pointerEvents={selecting ? 'auto' : 'none'}
        importantForAccessibility={selecting ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.bar,
          {
            width: Math.min(350, width - 32), backgroundColor: c.ink, opacity: selecting ? 1 : 0,
            transitionProperty: 'opacity', transitionDuration: selecting ? 200 : 160, transitionTimingFunction: cssEase.out,
          },
        ]}
      >
        <Action icon={FolderPlus} label="Add to board" onPress={() => open('board')} />
        <Action icon={Tag} label="Tag" onPress={() => open('tag')} />
        <Action icon={Share2} label="Share" onPress={share} />
        <Action icon={Trash2} label="Delete" onPress={remove} />
      </Animated.View>

      <BoardPicker key={`board${opened}`} visible={sheet === 'board'} count={count} onClose={close} onNew={() => setSheet('new')} onDone={added} />
      <FieldSheet
        key={`new${opened}`}
        visible={sheet === 'new'}
        title="New board"
        label="Board name"
        action="Create"
        onClose={close}
        onSubmit={(name) => { const id = createBoard(name); posthog?.capture('board_created', { initial_item_count: selection.ids.length }); added([{ id, name, description: null, created: Date.now(), count: 0, covers: [], cover: null }]); }}
      />
      <FieldSheet
        key={`tag${opened}`}
        visible={sheet === 'tag'}
        title={`Tag ${plural(count, 'item')}`}
        label="Tag"
        action="Add tag"
        onClose={close}
        onSubmit={(raw) => {
          const tag = slug(raw);
          if (!tag) return;
          const itemCount = selection.ids.length;
          tagItems(selection.ids, tag);
          posthog?.capture('items_tagged', { item_count: itemCount });
          close();
          selection.end();
          snack({ text: `Added #${tag}` });
        }}
      />
    </>
  );
}

function Action({ icon: Icon, label, onPress }: { icon: typeof Tag; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} outerStyle={{ flex: 1 }} style={styles.action}>
      <Icon size={22} color={c.onInk} strokeWidth={1.75} />
      <Text numberOfLines={1} style={[styles.label, { color: c.onInk }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  // stash.pen "Selection dock": 64 tall, 6 padding, 22dp icons over 11/450 labels; the dock's shadow
  // (BottomNav's DOCK_SHADOW, not imported: BottomNav imports this file).
  bar: { height: 64, borderRadius: 32, padding: 6, flexDirection: 'row', alignItems: 'center', boxShadow: '0 10px 28px rgba(13,13,18,0.14)' },
  action: { height: 52, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontFamily: font.w450, fontSize: 11, lineHeight: 14 },
});
