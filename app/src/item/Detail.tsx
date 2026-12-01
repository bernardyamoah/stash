// A06 Item detail (mobile pass), with the scrolled state, A06b (quote: "Add source link"), A06c
// (more menu) and A06d (Type and tags). A clear top bar over the hero's band fills with `surface`
// as soon as anything scrolls under it (a long quote would otherwise run into the clock); type, tags, boards and note are 56dp rows; the bottom app bar holds Share,
// Copy and the one ink action, Add to board. Each action has one place (MOBILE-PASS G7).
// Card to detail is the spec's reduced-motion form for now: the stack's fade (motion-spec 2.6, 4).
// The text block still follows the hero in: 120ms in, 220ms ease-out, 8dp rise.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowUpRight, BookOpen, Check, Copy, EllipsisVertical, Eye, Folder, FolderPlus, Hash, Link, Pencil, Plus, Shapes, Share2, Trash2, Type,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Linking, Share, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { Keyframe, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TYPE_LABEL, cleanUrl } from '../classify';
import { type Item, getItem, itemBoards, restoreItems, trashItems, updateItem } from '../db';
import { AddToBoard } from '../organise/AddToBoard';
import { describeSource } from '../sources';
import { ease, font, radius, type as ty, useColors } from '../theme';
import { SourceMark } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { AddTagChip } from '../ui/m3/AddTagChip';
import { AppBar, BAR_SMALL, useAppBarScroll } from '../ui/m3/AppBar';
import { BottomAppBar } from '../ui/m3/BottomAppBar';
import { IconButton } from '../ui/m3/IconButton';
import { ListRow } from '../ui/m3/List';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { Hero } from './Hero';
import { MenuList, Popover, type MenuItem } from './Popover';
import { TYPE_ICON, TagChip, TypeSheet } from './TypeSheet';
import { Swap, fullDate, shortDate, useLive } from './parts';

const BOTTOM_BAR = 80; // above the gesture inset

const follow = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: ease.out },
}).duration(220).delay(120);

export function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useLive(() => getItem(id), [id]);
  const c = useColors();
  return item ? <Detail item={item} /> : <View style={{ flex: 1, backgroundColor: c.bg }} />;
}

function Detail({ item }: { item: Item }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bar = useAppBarScroll();
  const boards = useLive(() => itemBoards(item.id), [item.id]);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<'type' | 'tags' | null>(null);
  const [linking, setLinking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [boardSheet, setBoardSheet] = useState(0);

  // Edge-to-edge: the window doesn't shrink for the keyboard, so the note field scrolls up past it.
  const scroll = useRef<ScrollViewInstance>(null);
  const noteFocused = useRef(false);
  const kb = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const spacer = useAnimatedStyle(() => ({ height: Math.max(0, kb.height.get() - BOTTOM_BAR - insets.bottom) }));
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => { if (noteFocused.current) scroll.current?.scrollToEnd(); });
    return () => sub.remove();
  }, []);

  const s = describeSource(item.source, item.type);
  const shareText = item.url ?? item.text;
  const copyText = item.url ?? item.text;
  const textual = ['quote', 'note', 'code', 'colour', 'post'].includes(item.type);
  const title = textual ? null : (item.title ?? item.seen ?? null);
  const subtitle = item.type === 'post' ? null
    : [item.author, item.handle, item.type === 'article' && item.readMin ? `${item.readMin} min read` : null].filter(Boolean).join(' · ');

  const open = () => { if (item.url) Linking.openURL(item.url); };
  const share = () => { if (shareText) Share.share({ message: shareText }); };
  const copy = async () => {
    if (!copyText) return;
    await Clipboard.setStringAsync(copyText);
    setCopied(true); // the icon swap is the confirmation; Android 13+ adds its own clipboard toast
    setTimeout(() => setCopied(false), 1500);
  };
  const trash = () => {
    trashItems([item.id]);
    router.back();
    snack({ text: 'Moved to Trash', undo: () => restoreItems([item.id]) });
  };
  const addToBoard = () => setBoardSheet((n) => n + 1);

  const menuItems: MenuItem[] = [
    { label: 'Change type', icon: Shapes, onPress: () => setSheet('type') },
    { label: 'Edit tags', icon: Hash, onPress: () => setSheet('tags') },
    'separator',
    { label: 'Move to Trash', icon: Trash2, onPress: trash, danger: true },
  ];
  const removeTag = (tag: string) => updateItem(item.id, { tags: item.tags.filter((x) => x !== tag) });
  const icon = (I: typeof Link, color = c.textPrimary) => <I size={24} color={color} strokeWidth={1.75} />;
  const lead = (I: typeof Link, h: number) => <View style={{ height: h, justifyContent: 'center' }}><I size={20} color={c.textSecondary} strokeWidth={1.75} /></View>;

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <Animated.ScrollView ref={scroll} onScroll={bar.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Hero item={item} top={insets.top + BAR_SMALL} />
        <Animated.View entering={follow} style={styles.info}>
          <View style={styles.titleBlock}>
            {title || subtitle ? (
              <View style={{ gap: 2 }}>
                {title ? <Text selectable style={[ty.title, { color: c.textPrimary }]}>{title}</Text> : null}
                {subtitle ? <Text style={[ty.supporting, { color: c.textSecondary }]}>{subtitle}</Text> : null}
              </View>
            ) : null}
            {/* The meta line: real logo, source, date, tinted, no pill (MOBILE-PASS G6). */}
            <View style={styles.meta}>
              <SourceMark s={s} icon={item.icon} c={c} />
              <Text numberOfLines={1} style={[ty.labelStrong, styles.shrink, { color: c.textSecondary }]}>{s.label}</Text>
              <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
              <Text style={[ty.label, { color: c.textSecondary }]}>{shortDate(item.created)}</Text>
            </View>
          </View>

          <View>
            {item.type === 'article' && item.url ? <ListRow icon={BookOpen} title="Read" chevron onPress={() => router.push(`/reader/${item.id}`)} /> : null}
            {/* What the library's AI saw in the picture and read in it (stash.pen "AI search variants", item detail). */}
            {([[Eye, 'Seen', item.seen], [Type, 'Text', item.seenText]] as const).map(([I, k, v]) => (v ? (
              <View key={k} style={styles.wrapRow}>
                {lead(I, 40)}
                <View style={styles.shrink}>
                  <Text style={[ty.label, { color: c.textSecondary }]}>{k}</Text>
                  <Text selectable style={[ty.body, { color: c.textPrimary }]}>{v}</Text>
                </View>
              </View>
            ) : null))}
            <ListRow icon={TYPE_ICON[item.type]} title={TYPE_LABEL[item.type]} chevron onPress={() => setSheet('type')} accessibilityLabel={`Type: ${TYPE_LABEL[item.type]}`} />
            <View style={styles.wrapRow}>
              {lead(Hash, 30)}
              <View style={styles.chips}>
                {item.tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => removeTag(tag)} />)}
                <AddTagChip onPress={() => setSheet('tags')} />
              </View>
            </View>
            {/* In no board yet: the bottom bar's Add to board is the one way in, so no second one here. */}
            {boards.length ? (
              <ListRow icon={Folder} title={boards.map((x) => x.name).join(', ')} chevron onPress={addToBoard} accessibilityLabel={`Boards: ${boards.map((x) => x.name).join(', ')}`} />
            ) : null}
            <View style={[styles.wrapRow, styles.noteRow]}>
              {lead(Pencil, 22)}
              <NoteField item={item} onFocus={(on) => { noteFocused.current = on; }} />
            </View>
            {!item.url && item.type !== 'note' ? (
              <ListRow icon={Link} title="Add source link" trailing={<Plus size={20} color={c.textTertiary} strokeWidth={1.75} />} onPress={() => setLinking(true)} />
            ) : null}
          </View>

          <Text style={[ty.label, styles.footer, { color: c.textSecondary }]}>Saved {fullDate(item.created)}</Text>
        </Animated.View>
        <Animated.View style={spacer} />
      </Animated.ScrollView>

      <BottomAppBar
        actions={<>
          {shareText ? <IconButton icon={Share2} label="Share" onPress={share} /> : null}
          {copyText ? (
            <IconButton label={item.url ? 'Copy link' : 'Copy text'} onPress={copy}>
              <Swap on={copied} off={icon(item.url ? Link : Copy)} onNode={icon(Check)} />
            </IconButton>
          ) : null}
        </>}
        primary={{ label: 'Add to board', icon: FolderPlus, onPress: addToBoard }}
      />

      <AppBar
        overlay
        back
        title={title ?? TYPE_LABEL[item.type]}
        scrollY={bar.scrollY}
        actions={<>
          {item.url ? <IconButton icon={ArrowUpRight} label="Open original" onPress={open} /> : null}
          <IconButton icon={EllipsisVertical} label="More" onPress={() => setMenu(true)} />
        </>}
      />

      <Popover visible={menu} onClose={() => setMenu(false)} top={insets.top + 8} right={8} width={216}>
        <MenuList items={menuItems} onClose={() => setMenu(false)} />
      </Popover>
      <TypeSheet item={item} visible={sheet !== null} focusTags={sheet === 'tags'} onClose={() => setSheet(null)} />
      <LinkDialog item={item} visible={linking} onClose={() => setLinking(false)} />
      <AddToBoard itemIds={[item.id]} open={boardSheet} onClose={() => setBoardSheet(0)} />
    </View>
  );
}

/** Saves when it loses focus and when the screen goes away. */
function NoteField({ item, onFocus }: { item: Item; onFocus: (on: boolean) => void }) {
  const c = useColors();
  const [text, setText] = useState(item.note ?? '');
  const latest = useRef(text);
  latest.current = text;
  const save = () => {
    const note = latest.current.trim() || null;
    if (note !== (getItem(item.id)?.note ?? null)) updateItem(item.id, { note });
  };
  useEffect(() => save, []);
  // An empty note offers what the AI saw, greyed out; Keep makes it the note, typing replaces it.
  const offer = !text && item.seen ? item.seen : null;
  const keep = () => { setText(offer!); latest.current = offer!; save(); };
  return (
    <View style={styles.noteLine}>
    <TextInput
      multiline
      value={text}
      onChangeText={setText}
      onFocus={() => onFocus(true)}
      onBlur={() => { onFocus(false); save(); }}
      placeholder={offer ?? 'Add a note'}
      placeholderTextColor={offer ? c.textTertiary : c.textSecondary}
      cursorColor={c.accent}
      selectionColor={c.accent}
      accessibilityLabel="Note"
      style={[ty.body, styles.note, { color: c.textPrimary, flex: 1 }]}
    />
    {offer ? (
      <Press onPress={keep} style={[styles.keep, { backgroundColor: c.sunken }]}>
        <Text style={[ty.cardTitle, { color: c.textPrimary }]}>Keep</Text>
      </Press>
    ) : null}
    </View>
  );
}

/** A06b: a Quote saved from the text menu has no page; this adds one. */
function LinkDialog({ item, visible, onClose }: { item: Item; visible: boolean; onClose: () => void }) {
  const c = useColors();
  const [url, setUrl] = useState('');
  const save = () => {
    const raw = url.trim();
    const full = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!/^https?:\/\/[^\s/.]+\.[^\s/]+/i.test(full)) return; // needs at least host.tld
    updateItem(item.id, { url: cleanUrl(full) });
    onClose();
  };
  return (
    <Dialog visible={visible} title="Add source link" onClose={onClose} actions={[{ label: 'Cancel', onPress: onClose }, { label: 'Save', onPress: save, tone: 'primary' }]}>
      <TextInput
        value={url}
        onChangeText={setUrl}
        onSubmitEditing={save}
        autoFocus
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        placeholder="https://"
        placeholderTextColor={c.textTertiary}
        selectionColor={c.accent}
        style={[styles.input, { backgroundColor: c.sunken, color: c.textPrimary }]}
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  info: { paddingTop: 20, gap: 8 },
  titleBlock: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  // Rows that wrap (tags, note): the leading icon stays on the first line.
  wrapRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 13, paddingHorizontal: 16, minHeight: 56 },
  noteRow: { paddingVertical: 16 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  note: { flex: 1, padding: 0, textAlignVertical: 'top' },
  noteLine: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  keep: { height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center' },
  footer: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 16 },
  input: { height: 52, borderRadius: radius.input, paddingHorizontal: 14, fontFamily: font.w400, fontSize: 15 },
});
