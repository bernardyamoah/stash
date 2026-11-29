// A06 Item detail, with A06b (copied text: "Add page link"), A06c (more menu) and A06d (Type and tags).
// Card to detail is the spec's reduced-motion form for now: the stack's fade (motion-spec 2.6, 4).
// The text block still follows the hero in: 120ms in, 220ms ease-out, 8dp rise.
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft, ArrowUpRight, Check, ChevronDown, EllipsisVertical, FolderPlus, Hash, Link, Link2, Plus, Shapes, Share2, Trash2,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Linking, ScrollView, Share, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { Keyframe, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TYPE_LABEL, cleanUrl } from '../classify';
import { type Item, getItem, itemBoards, restoreItems, trashItems, updateItem } from '../db';
import { describeSource } from '../sources';
import { ease, font, radius, type as ty, useColors } from '../theme';
import { SourceMark } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { AddToBoard } from '../organise/AddToBoard';
import { Hero } from './Hero';
import { MenuList, Popover, type MenuItem } from './Popover';
import { TYPE_ICON, TagChip, TypeSheet } from './TypeSheet';
import { PrimaryButton, SectionLabel, Swap, fullDate, useLive } from './parts';

const NAV = 48; // floating back / more row under the status bar
const BAR = 67; // action bar above the gesture inset

const follow = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: ease.out },
}).duration(220).delay(120);

export function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useLive(() => getItem(id), [id]);
  const c = useColors();
  return (
    <>
      <Stack.Screen options={{ animation: 'fade' }} />
      {item ? <Detail item={item} /> : <View style={{ flex: 1, backgroundColor: c.bg }} />}
    </>
  );
}

function Detail({ item }: { item: Item }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const boards = useLive(() => itemBoards(item.id), [item.id]);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<'type' | 'tags' | null>(null);
  const [linking, setLinking] = useState(false);
  const [copied, setCopied] = useState(false);

  // Edge-to-edge: the window doesn't shrink for the keyboard, so the note field scrolls up past it.
  const scroll = useRef<ScrollViewInstance>(null);
  const noteFocused = useRef(false);
  const kb = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const spacer = useAnimatedStyle(() => ({ height: Math.max(0, kb.height.get() - BAR - insets.bottom) }));
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => { if (noteFocused.current) scroll.current?.scrollToEnd(); });
    return () => sub.remove();
  }, []);

  const s = describeSource(item.source, item.type);
  const shareText = item.url ?? item.text;
  const copyText = item.url ?? item.text;
  const copyLabel = item.url ? 'Copy link' : 'Copy';
  const textual = ['quote', 'note', 'code', 'colour', 'post'].includes(item.type);
  const title = textual ? null : item.title;
  const subtitle = item.type === 'post' ? null
    : [item.author, item.handle, item.type === 'article' && item.readMin ? `${item.readMin} min read` : null].filter(Boolean).join(' · ');
  const TypeIcon = TYPE_ICON[item.type];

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
  const [boardSheet, setBoardSheet] = useState(0);
  const addToBoard = () => setBoardSheet((n) => n + 1);

  const menuItems: MenuItem[] = [
    ...(item.url ? [{ label: 'Open original', icon: ArrowUpRight, onPress: open }] : []),
    ...(copyText ? [{ label: copyLabel, icon: Link, onPress: copy }] : []),
    ...(shareText ? [{ label: 'Share', icon: Share2, onPress: share }] : []),
    { label: 'Change type', icon: Shapes, onPress: () => setSheet('type') },
    { label: 'Edit tags', icon: Hash, onPress: () => setSheet('tags') },
    'separator',
    { label: 'Move to Trash', icon: Trash2, onPress: trash, danger: true },
  ];
  const removeTag = (tag: string) => updateItem(item.id, { tags: item.tags.filter((x) => x !== tag) });
  const icon = (I: typeof Link, size = 22, color = c.textPrimary) => <I size={size} color={color} strokeWidth={1.75} />;

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Hero item={item} top={insets.top + NAV + 4} />
        <Animated.View entering={follow} style={styles.info}>
          <View style={styles.section}>
            {title || subtitle ? (
              <View style={{ gap: 2 }}>
                {title ? <Text selectable style={[ty.title, { color: c.textPrimary }]}>{title}</Text> : null}
                {subtitle ? <Text style={[styles.subtitle, { color: c.textSecondary }]}>{subtitle}</Text> : null}
              </View>
            ) : null}
            <View style={styles.sourceRow}>
              {/* The one place the source sits in a pill (DESIGN.md: next to "Open original"). */}
              <View style={[styles.sourceChip, { backgroundColor: c.sunken }]}>
                <SourceMark s={s} icon={item.icon} c={c} />
                <Text numberOfLines={1} style={[styles.sourceLabel, { color: c.textPrimary }]}>{s.label}</Text>
              </View>
              {item.url ? (
                <Press onPress={open} hitSlop={10} style={styles.link}>
                  <Text style={[styles.linkLabel, { color: c.textPrimary }]}>Open original</Text>
                  {icon(ArrowUpRight, 16)}
                </Press>
              ) : item.type !== 'note' ? (
                <Press onPress={() => setLinking(true)} hitSlop={10} style={styles.link}>
                  <Text style={[styles.linkLabel, { color: c.textPrimary }]}>Add page link</Text>
                  {icon(Link2, 16)}
                </Press>
              ) : null}
            </View>
            {item.type === 'article' && item.url ? <PrimaryButton label="Read" onPress={() => router.push(`/reader/${item.id}`)} /> : null}
          </View>

          <View style={styles.section}>
            <SectionLabel>Type and tags</SectionLabel>
            <Press onPress={() => setSheet('type')} hitSlop={9} outerStyle={{ alignSelf: 'flex-start' }} style={[styles.typeChip, { backgroundColor: c.sunken }]}>
              {icon(TypeIcon, 14)}
              <Text style={[styles.chipLabel, { color: c.textPrimary }]}>{TYPE_LABEL[item.type]}</Text>
              {icon(ChevronDown, 14, c.textSecondary)}
            </Press>
            <View style={[styles.wrap, { gap: 6 }]}>
              {item.tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => removeTag(tag)} />)}
              <Press onPress={() => setSheet('tags')} hitSlop={9} accessibilityLabel="Add a tag" style={[styles.addTag, { borderColor: c.border }]}>
                {icon(Plus, 14, c.textSecondary)}
              </Press>
            </View>
          </View>

          <View style={styles.section}>
            <SectionLabel>Boards</SectionLabel>
            <View style={[styles.wrap, { gap: 8 }]}>
              {boards.map((b) => (
                <Press key={b.id} onPress={() => router.push(`/board/${b.id}`)} outerStyle={{ maxWidth: '100%' }} style={[styles.board, { borderColor: c.border }]}>
                  <View style={[styles.thumb, { backgroundColor: c.sunken }]}>
                    {b.covers[0] ? <Image source={{ uri: b.covers[0] }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                  </View>
                  <Text numberOfLines={1} style={[styles.boardName, { color: c.textPrimary }]}>{b.name}</Text>
                </Press>
              ))}
              <Press onPress={addToBoard} hitSlop={6} accessibilityLabel="Add to board" style={[styles.addBoard, { borderColor: c.border }]}>
                {icon(Plus, 16, c.textSecondary)}
              </Press>
            </View>
          </View>

          <View style={styles.section}>
            <SectionLabel>Note</SectionLabel>
            <NoteField item={item} onFocus={(on) => { noteFocused.current = on; }} />
          </View>

          <Text style={[ty.label, { color: c.textSecondary }]}>Saved {fullDate(item.created)}</Text>
        </Animated.View>
        <Animated.View style={spacer} />
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: 6 + insets.bottom }]}>
        {shareText ? <Action label="Share" onPress={share}>{icon(Share2)}</Action> : null}
        <Action label="Add to board" onPress={addToBoard}>{icon(FolderPlus)}</Action>
        {copyText ? <Action label={copyLabel} onPress={copy}><Swap on={copied} off={icon(Link)} onNode={icon(Check)} /></Action> : null}
      </View>

      <View pointerEvents="box-none" style={[styles.nav, { top: insets.top }]}>
        <Press onPress={() => router.back()} accessibilityLabel="Back" hitSlop={4} style={[styles.round, { backgroundColor: c.surface }]}>{icon(ArrowLeft, 20)}</Press>
        <Press onPress={() => setMenu(true)} accessibilityLabel="More" hitSlop={4} style={[styles.round, { backgroundColor: c.surface }]}>{icon(EllipsisVertical, 20)}</Press>
      </View>

      <Popover visible={menu} onClose={() => setMenu(false)} top={insets.top + NAV} width={216}>
        <MenuList items={menuItems} onClose={() => setMenu(false)} />
      </Popover>
      <TypeSheet item={item} visible={sheet !== null} focusTags={sheet === 'tags'} onClose={() => setSheet(null)} />
      <LinkDialog item={item} visible={linking} onClose={() => setLinking(false)} />
      {item ? <AddToBoard itemIds={[item.id]} open={boardSheet} onClose={() => setBoardSheet(0)} /> : null}
    </View>
  );
}

function Action({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Press onPress={onPress} outerStyle={{ flex: 1 }} style={styles.action}>
      {children}
      <Text style={[styles.actionLabel, { color: c.textPrimary }]}>{label}</Text>
    </Press>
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
  return (
    <TextInput
      multiline
      value={text}
      onChangeText={setText}
      onFocus={() => onFocus(true)}
      onBlur={() => { onFocus(false); save(); }}
      placeholder="Add a note"
      placeholderTextColor={c.textTertiary}
      selectionColor={c.accent}
      style={[ty.body, styles.note, { color: c.textPrimary }]}
    />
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
    <Dialog visible={visible} title="Add page link" onClose={onClose} actions={[{ label: 'Cancel', onPress: onClose }, { label: 'Save', onPress: save, tone: 'primary' }]}>
      <TextInput
        value={url}
        onChangeText={setUrl}
        onSubmitEditing={save}
        autoFocus
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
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
  info: { paddingTop: 20, paddingHorizontal: 16, paddingBottom: 24, gap: 24 },
  section: { gap: 10 },
  subtitle: { fontFamily: font.w400, fontSize: 14, lineHeight: 19 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sourceChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingLeft: 8, paddingRight: 10, borderRadius: radius.pill, flexShrink: 1 },
  sourceLabel: { fontFamily: font.w450, fontSize: 12, lineHeight: 15, letterSpacing: 0.24, flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  linkLabel: { fontFamily: font.w450, fontSize: 14, lineHeight: 17 },
  typeChip: { height: 30, borderRadius: radius.pill, paddingLeft: 10, paddingRight: 12, gap: 6, flexDirection: 'row', alignItems: 'center' },
  chipLabel: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  addTag: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  board: { height: 36, borderRadius: radius.button, borderWidth: 1, paddingLeft: 4, paddingRight: 12, gap: 8, flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 28, height: 28, borderRadius: 7, overflow: 'hidden' },
  boardName: { fontFamily: font.w450, fontSize: 14, lineHeight: 19, flexShrink: 1 },
  addBoard: { width: 36, height: 36, borderRadius: radius.button, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  note: { padding: 0, textAlignVertical: 'top' },
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 10, paddingHorizontal: 8 },
  action: { gap: 6, paddingVertical: 4, alignItems: 'center' },
  actionLabel: { fontFamily: font.w450, fontSize: 12, lineHeight: 15 },
  nav: { position: 'absolute', left: 0, right: 0, height: NAV, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { height: 52, borderRadius: radius.input, paddingHorizontal: 14, fontFamily: font.w400, fontSize: 15 },
});
