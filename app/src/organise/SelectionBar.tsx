// A12 action bar. It lives inside the bottom nav as an opaque absolute fill, so it crossfades
// over the tabs in place at the same height (motion-spec 2.4: 200ms ease-out in, 160ms out).
// Home can't draw over the nav: the tab bar is a later sibling of the screen and paints on top.
import { FolderPlus, Share2, Tag, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Share, StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { slug } from '../capture/text';
import { type Board, addToBoard, createBoard, getItem, restoreItems, trashItems } from '../db';
import { cssEase, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { BoardPicker, FieldSheet } from './BoardSheets';
import { plural, tagItems } from './data';
import { selection, useSelecting } from './selection';

export function SelectionBar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const selecting = useSelecting();
  const [sheet, setSheet] = useState<'board' | 'new' | 'tag' | null>(null);
  const [count, setCount] = useState(0); // frozen while a sheet is open
  const [opened, setOpened] = useState(0); // keys the sheets, so each opening starts fresh
  const close = () => setSheet(null);
  const open = (s: 'board' | 'tag') => { setCount(selection.ids.length); setOpened((n) => n + 1); setSheet(s); };

  const added = (boards: Board[]) => {
    for (const b of boards) addToBoard(b.id, selection.ids);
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
    selection.end();
    snack({ text: `${plural(ids.length, 'item')} moved to Trash`, undo: () => restoreItems(ids) });
  };

  return (
    <>
      <Animated.View
        pointerEvents={selecting ? 'auto' : 'none'}
        importantForAccessibility={selecting ? 'auto' : 'no-hide-descendants'}
        style={[
          StyleSheet.absoluteFill,
          styles.bar,
          {
            backgroundColor: c.surface, paddingBottom: 16 + insets.bottom, opacity: selecting ? 1 : 0,
            transitionProperty: 'opacity', transitionDuration: selecting ? 200 : 160, transitionTimingFunction: cssEase.out,
          },
        ]}
      >
        <Action icon={FolderPlus} label="Add to board" onPress={() => open('board')} />
        <Action icon={Tag} label="Tag" onPress={() => open('tag')} />
        <Action icon={Share2} label="Share" onPress={share} />
        <Action icon={Trash2} label="Delete" danger onPress={remove} />
      </Animated.View>

      <BoardPicker key={`board${opened}`} visible={sheet === 'board'} count={count} onClose={close} onNew={() => setSheet('new')} onDone={added} />
      <FieldSheet
        key={`new${opened}`}
        visible={sheet === 'new'}
        title="New board"
        label="Board name"
        action="Create"
        onClose={close}
        onSubmit={(name) => { const id = createBoard(name); added([{ id, name, description: null, created: Date.now(), count: 0, covers: [] }]); }}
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
          tagItems(selection.ids, tag);
          close();
          selection.end();
          snack({ text: `Added #${tag}` });
        }}
      />
    </>
  );
}

function Action({ icon: Icon, label, danger, onPress }: { icon: typeof Tag; label: string; danger?: boolean; onPress: () => void }) {
  const c = useColors();
  const color = danger ? c.danger : c.textPrimary;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} outerStyle={{ flex: 1 }} style={styles.action}>
      <Icon size={24} color={color} strokeWidth={1.75} />
      <Text numberOfLines={1} style={[ty.labelStrong, { color }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  // The nav's metrics (stash.pen A12 "Actions": 80dp, 12 top, 16 bottom, 24dp icons).
  bar: { flexDirection: 'row', paddingTop: 12, paddingHorizontal: 8 },
  action: { alignItems: 'center', gap: 4, paddingTop: 4 },
});
