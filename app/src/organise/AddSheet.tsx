// A11 Add to Stash: Paste link (the copied link, saved in one tap), Type a link, Write a note
// (A11b). A link goes through the share pipeline (save.ts), so it lands as a Processing card and
// fills in like any share.
import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Link, PenLine, Plus, StickyNote, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tagsFor } from '../classify';
import { posthog } from '../analytics/posthog';
import { addToBoard, insertItem, newId } from '../db';
import { saveShare } from '../save';
import { radius, t, type as ty, useColors } from '../theme';
import { openItem } from '../ui/Grid';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { snack } from '../ui/Snackbar';
import { IconButton } from '../ui/m3/IconButton';
import { ListRow } from '../ui/m3/List';
import { Field } from './BoardSheets';
import { newestId } from './data';

/** `boardId`: opened from a board, so what's added also goes on that board. */
export function AddSheet({ visible, onClose, boardId }: { visible: boolean; onClose: () => void; boardId?: string }) {
  const [url, setUrl] = useState('');
  const [typing, setTyping] = useState(false);
  const [clip, setClip] = useState<string | null>(null); // a copied link, offered as "Paste link"
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTyping(false);
    let alive = true;
    // hasStringAsync first: it doesn't read the clip, so an empty clipboard costs no system toast.
    Clipboard.hasStringAsync()
      .then((has) => (has ? Clipboard.getStringAsync() : ''))
      .then((s) => alive && setClip(/^https?:\/\/\S+$/i.test(s.trim()) ? s.trim() : null))
      .catch(() => alive && setClip(null));
    return () => { alive = false; };
  }, [visible]);

  const save = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const before = newestId();
    const done = saveShare({ action: 'SEND', type: 'text/plain', text, subject: null, referrer: null, media: null });
    const id = newestId(); // the row is in already, so the board shows it at once, not after the preview fetch
    if (boardId && id && id !== before) addToBoard(boardId, [id]);
    setUrl('');
    onClose();
    done
      .then((r) => {
        if (r.kind === 'saved' || r.kind === 'offline') {
          posthog?.capture('link_saved', { added_to_board: Boolean(boardId), saved_offline: r.kind === 'offline' });
        }
        if (r.kind !== 'duplicate') return;
        if (boardId) addToBoard(boardId, [r.item.id]);
        snack({ text: 'Already saved', action: { label: 'View', onPress: () => openItem(r.item) } });
      })
      .catch(() => snack({ text: "Couldn't save that" }));
  };

  return (
    <>
      <Sheet visible={visible} onClose={onClose} title="Add to Stash">
        {/* The sheet pads 16dp; list rows run full bleed. */}
        <View style={styles.bleed}>
          {clip ? <ListRow icon={ClipboardPaste} title="Paste link" supporting={clip.replace(/^https?:\/\/(www\.)?/i, '')} onPress={() => save(clip)} /> : null}
          {typing ? (
            // Takes the row's 56dp slot, so nothing below moves.
            <View style={styles.field}>
              <Field
                value={url}
                onChangeText={setUrl}
                autoFocus
                placeholder="Link"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                returnKeyLabel="Save"
                onSubmitEditing={() => save(url)}
                accessibilityLabel="Link"
                style={styles.input}
              />
            </View>
          ) : (
            <ListRow icon={Link} title="Type a link" onPress={() => setTyping(true)} />
          )}
          <ListRow icon={PenLine} title="Write a note" onPress={() => { onClose(); setWriting(true); }} />
          {/* The pen's "Recent photos" strip needs expo-image-picker, which isn't installed. */}
        </View>
      </Sheet>
      <NoteEditor visible={writing} onClose={() => setWriting(false)} boardId={boardId} />
    </>
  );
}

function NoteEditor({ visible, onClose, boardId }: { visible: boolean; onClose: () => void; boardId?: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Closing keeps the draft: it's still here the next time "Write a note" opens.
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const kb = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const spacer = useAnimatedStyle(() => ({ height: Math.max(kb.height.get(), insets.bottom) }));
  const suggested = useMemo(() => tagsFor(text), [text]);
  const chips = [...new Set([...tags, ...suggested])];
  const ok = text.trim().length > 0;

  const toggle = (tag: string) => setTags((all) => (all.includes(tag) ? all.filter((x) => x !== tag) : [...all, tag]));
  const save = () => {
    if (!ok) return;
    const id = newId();
    insertItem({
      id, type: 'note', status: 'ready', url: null, title: null, text: text.trim(), author: null, handle: null, source: null,
      media: null, file: null, duration: null, w: null, h: null, icon: null, thumb: null, readMin: null, tags, note: null, created: Date.now(), deleted: null,
    });
    if (boardId) addToBoard(boardId, [id]);
    posthog?.capture('note_created', { added_to_board: Boolean(boardId), tag_count: tags.length });
    setText('');
    setTags([]);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <View style={styles.bar}>
          <IconButton icon={X} label="Close" onPress={onClose} />
          <Text style={[styles.title, { color: c.textPrimary }]}>Note</Text>
          <Press onPress={save} disabled={!ok} accessibilityRole="button" accessibilityState={{ disabled: !ok }} style={[styles.save, { backgroundColor: c.ink, opacity: ok ? 1 : 0.4 }]}>
            <Text style={[styles.rowLabel, { flex: 0, color: c.onInk }]}>Save</Text>
          </Press>
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          autoFocus
          cursorColor={c.accent}
          selectionColor={c.accentSoft}
          accessibilityLabel="Note"
          style={[styles.text, { color: c.textPrimary }]}
        />
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          style={[styles.classify, { backgroundColor: c.surface, borderTopColor: c.border }]}
          contentContainerStyle={styles.chips}
        >
          <View style={[styles.chip, { backgroundColor: c.sunken, borderColor: c.sunken }]}>
            <StickyNote size={14} color={c.textSecondary} strokeWidth={1.75} />
            <Text style={[styles.smallLabel, styles.chipText, { color: c.textPrimary }]}>Note</Text>
          </View>
          {chips.map((tag) => <TagChip key={tag} tag={tag} on={tags.includes(tag)} onPress={() => toggle(tag)} />)}
        </ScrollView>
        <Animated.View style={spacer} />
      </View>
    </Modal>
  );
}

/** A suggested tag: outlined with a plus until added, then a filled chip. */
function TagChip({ tag, on, onPress }: { tag: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <Animated.View
        style={[
          styles.chip,
          {
            backgroundColor: on ? c.sunken : 'transparent', borderColor: on ? c.sunken : c.border,
            transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: t.micro, transitionTimingFunction: 'ease',
          },
        ]}
      >
        {on ? null : <Plus size={14} color={c.textSecondary} strokeWidth={1.75} />}
        <Text style={[styles.smallLabel, styles.chipText, { color: c.textPrimary }]}>#{tag}</Text>
      </Animated.View>
    </Press>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -16 },
  field: { height: 56, paddingHorizontal: 16, justifyContent: 'center' },
  input: { height: 48, minHeight: 48 },
  smallLabel: { fontFamily: ty.cardTitle.fontFamily, fontSize: 14, lineHeight: 17 },
  rowLabel: { flex: 1, fontFamily: ty.cardTitle.fontFamily, fontSize: 15, lineHeight: 20 },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 8, gap: 4 },
  title: { flex: 1, fontFamily: ty.title.fontFamily, fontSize: 18, lineHeight: 22, letterSpacing: -0.3 },
  save: { height: 40, borderRadius: 20, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontFamily: ty.body.fontFamily, fontSize: 18, lineHeight: 28, paddingHorizontal: 20, paddingVertical: 16, textAlignVertical: 'top' },
  classify: { flexGrow: 0, borderTopWidth: 1 },
  chips: { height: 52, alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  chip: { height: 32, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 10, paddingRight: 12 },
  chipText: { fontFamily: ty.body.fontFamily, fontSize: 13, lineHeight: 16 },
});
