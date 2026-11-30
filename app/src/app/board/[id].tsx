// A08 Board detail: large bar (name, "42 items · updated 2h ago") that collapses on scroll, the
// description, masonry. The more menu (A08b) renames, edits the description or deletes the board
// (A08c); its items stay in the library.
import { router, useLocalSearchParams } from 'expo-router';
import { EllipsisVertical, FileText, ListChecks, PencilLine, Trash2, UserPlus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion, useReducedMotion, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Board, type Item, boardItems, deleteBoard, getBoard, subscribe, updateBoard } from '../../db';
import { AddSheet } from '../../organise/AddSheet';
import { FieldSheet } from '../../organise/BoardSheets';
import { boardUpdated, plural } from '../../organise/data';
import { Fab } from '../../organise/Fab';
import { SelectionBar } from '../../organise/SelectionBar';
import { SelectedCount, selectAll, selection, useSelectableGrid, useSelecting } from '../../organise/selection';
import { timeAgo } from '../../sources';
import { ease, radius, t, type as ty, useColors } from '../../theme';
import { Dialog } from '../../ui/Dialog';
import { Grid, openItem } from '../../ui/Grid';
import { IlloBoard } from '../../ui/Illo';
import { DOCK, DOCK_GAP } from '../../ui/BottomNav';
import { Press } from '../../ui/Press';
import { AppBar, useAppBarInset, useAppBarScroll } from '../../ui/m3/AppBar';
import { IconButton } from '../../ui/m3/IconButton';
import { snack } from '../../ui/Snackbar';
import { isPaired } from '../../sync';
import { myName, shareBoard } from '../../sync/shared';
import { askToNotify } from '../../notify';

const ago = (ms: number) => {
  const s = timeAgo(ms);
  return s === 'now' ? 'just now' : /^\d+[mhd]$/.test(s) ? `${s} ago` : s;
};

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState<Board | null>(() => getBoard(id));
  const [items, setItems] = useState<Item[]>(() => boardItems(id));
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<'name' | 'description' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const bar = useAppBarScroll();
  const top = useAppBarInset('large');
  const sel = useSelectableGrid(openItem);
  const selecting = useSelecting();
  useEffect(() => subscribe(() => { setBoard(getBoard(id)); setItems(boardItems(id)); }), [id]);

  // Keep drawing the board while the screen pops after a delete, so it never flashes blank.
  const last = useRef(board);
  if (board) last.current = board;
  const b = board ?? last.current;
  if (!b) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const updated = boardUpdated(b.id);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Grid
        items={items}
        top={top}
        onScroll={bar.onScroll}
        animate
        {...sel}
        header={b.description ? <Text style={[styles.description, { color: c.textSecondary }]}>{b.description}</Text> : undefined}
        bottom={insets.bottom + 96}
        empty={
          <View style={styles.empty}>
            <IlloBoard />
            <Text style={[ty.body, { color: c.textPrimary, textAlign: 'center' }]}>Nothing in {b.name} yet.</Text>
            <Press onPress={() => router.navigate('/')} style={[styles.quiet, { backgroundColor: c.sunken }]}>
              <Text style={[styles.label14, { color: c.textPrimary }]}>Add from Home</Text>
            </Press>
          </View>
        }
      />
      <AppBar
        variant="large"
        back
        title={b.name}
        supporting={`${plural(b.count, 'item')}${updated ? ` · updated ${ago(updated)}` : ''}`}
        scrollY={bar.scrollY}
        actions={
          <>
            {/* Sharing needs a library: the board is made on this device's Worker. */}
            {isPaired() ? <IconButton icon={UserPlus} label="Invite" onPress={() => setSharing(true)} /> : null}
            <IconButton icon={EllipsisVertical} label="More" onPress={() => setMenu(true)} />
          </>
        }
        context={{
          visible: selecting,
          leading: <IconButton icon={X} label="Close" onPress={selection.end} />,
          title: (big) => <SelectedCount big={big} />,
          actions: <IconButton icon={ListChecks} label="Select all" onPress={() => selectAll(items)} />,
        }}
      />
      {/* An empty board's illustration already carries the screen's one cobalt. */}
      {items.length ? <Fab onPress={() => setAdding(true)} bottom={insets.bottom + 16} hidden={selecting} /> : null}
      {/* No dock on a board: the A12 ink pill floats where the dock sits on the tabs. */}
      <View pointerEvents="box-none" style={[styles.selbar, { bottom: insets.bottom + DOCK_GAP }]}>
        <SelectionBar />
      </View>

      {menu ? (
        <Menu
          top={insets.top + 56}
          onClose={() => setMenu(false)}
          items={[
            { icon: PencilLine, label: 'Rename', onPress: () => setEdit('name') },
            { icon: FileText, label: 'Edit description', onPress: () => setEdit('description') },
            // The pen's "Choose cover" needs a cover column on boards (schema change); covers are the latest four for now.
            { icon: Trash2, label: 'Delete board', danger: true, onPress: () => setConfirm(true) },
          ]}
        />
      ) : null}

      <FieldSheet
        visible={edit === 'name'}
        title="Rename board"
        label="Board name"
        action="Save"
        initial={b.name}
        onClose={() => setEdit(null)}
        onSubmit={(name) => { updateBoard(b.id, { name }); setEdit(null); }}
      />
      <FieldSheet
        visible={edit === 'description'}
        title="Edit description"
        label="Description"
        action="Save"
        initial={b.description ?? ''}
        multiline
        optional
        onClose={() => setEdit(null)}
        onSubmit={(d) => { updateBoard(b.id, { description: d || null }); setEdit(null); }}
      />
      <Dialog
        visible={confirm}
        title={`Delete ${b.name}?`}
        body={b.count ? `The board goes. Its ${plural(b.count, 'item')} ${b.count === 1 ? 'stays' : 'stay'} in your library.` : 'The board goes.'}
        onClose={() => setConfirm(false)}
        actions={[
          { label: 'Cancel', tone: 'quiet', onPress: () => setConfirm(false) },
          { label: 'Delete', tone: 'danger', onPress: () => { setConfirm(false); router.back(); deleteBoard(b.id); } },
        ]}
      />
      <AddSheet visible={adding} onClose={() => setAdding(false)} boardId={b.id} />
      <FieldSheet
        visible={sharing}
        title="Your name"
        label="Your name"
        action="Share board"
        initial={myName()}
        onClose={() => setSharing(false)}
        onSubmit={(name) => {
          setSharing(false);
          void askToNotify();
          shareBoard(b.id, name).then((id) => router.replace(`/shared/${id}`)).catch(() => snack({ text: "Couldn't share the board" }));
        }}
      />
    </View>
  );
}

type MenuItem = { icon: typeof Trash2; label: string; danger?: boolean; onPress: () => void };

/** A08b: grows out of the More button (origin top right), 0.96 to 1 plus opacity over 180ms; closes on opacity in 120ms. */
function Menu({ top, items, onClose }: { top: number; items: MenuItem[]; onClose: () => void }) {
  const c = useColors();
  const reduced = useReducedMotion();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (onClose(), true));
    return () => sub.remove();
  }, [onClose]);
  const grow = () => {
    'worklet';
    const cfg = { duration: t.pop, easing: ease.out, reduceMotion: ReduceMotion.Never };
    return {
      initialValues: { opacity: 0, transform: [{ scale: reduced ? 1 : 0.96 }] },
      animations: { opacity: withTiming(1, cfg), transform: [{ scale: withTiming(1, cfg) }] },
    };
  };
  return (
    // Above the large app bar, which floats at zIndex 1: without this the bar hid the menu's top rows.
    <View style={[StyleSheet.absoluteFill, { zIndex: 2 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
      <Animated.View
        entering={grow}
        exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.Never)}
        style={[styles.menu, { top, backgroundColor: c.surfaceRaised }]}
      >
        {items.map((m, i) => (
          <View key={m.label}>
            {m.danger && i > 0 ? <View style={[styles.separator, { backgroundColor: c.border }]} /> : null}
            <Press onPress={() => { onClose(); m.onPress(); }} accessibilityRole="menuitem" style={styles.menuRow}>
              <m.icon size={20} color={m.danger ? c.danger : c.textSecondary} strokeWidth={1.75} />
              <Text style={[ty.body, { color: m.danger ? c.danger : c.textPrimary }]}>{m.label}</Text>
            </Press>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  selbar: { position: 'absolute', left: 0, right: 0, height: DOCK, alignItems: 'center', justifyContent: 'center' },
  description: { ...ty.body, paddingHorizontal: 16, paddingBottom: 12 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 32, paddingHorizontal: 24 },
  quiet: { height: 40, borderRadius: radius.button, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  label14: { fontFamily: ty.cardTitle.fontFamily, fontSize: 14, lineHeight: 17 },
  menu: {
    position: 'absolute', right: 16, width: 216, paddingVertical: 8, borderRadius: 14, transformOrigin: 'top right',
    boxShadow: '0 12px 32px rgba(13,13,18,0.16)',
  },
  menuRow: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  separator: { height: 1, marginVertical: 8 },
});
