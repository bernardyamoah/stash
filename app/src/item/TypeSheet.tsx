// A06d Type and tags: change what an item is and what it's about. Every tap writes at once
// (updateItem); Done only closes. The selected type is the screen's one cobalt element.
import {
  Check, Code, Hash, Image, Link, MessageSquareText, Music, Newspaper, Palette, Play, Plus, Quote, Smartphone, StickyNote, X,
  type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { TYPE_LABEL, tagsFor, type ItemType } from '../classify';
import { type Item, db, updateItem } from '../db';
import { font, radius, t, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { PrimaryButton, SectionLabel, Swap } from './parts';

// stash.pen order. Audio has no pen chip yet; it sits after Video.
export const TYPE_ICON: Record<ItemType, LucideIcon> = {
  image: Image, video: Play, audio: Music, article: Newspaper, link: Link, design: Smartphone,
  post: MessageSquareText, quote: Quote, note: StickyNote, code: Code, colour: Palette,
};

/** "#Empty States " → "empty-states". */
export const tagOf = (s: string) => s.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');

/** Every tag in the library, most used first: the vocabulary built up so far. */
function libraryTags(): string[] {
  const n = new Map<string, number>();
  for (const r of db.getAllSync<{ tags: string }>("SELECT tags FROM items WHERE deleted IS NULL AND tags != '[]'")) {
    for (const tag of JSON.parse(r.tags) as string[]) n.set(tag, (n.get(tag) ?? 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
}

export function TypeSheet({ item, visible, focusTags, onClose }: { item: Item; visible: boolean; focusTags: boolean; onClose: () => void }) {
  const c = useColors();
  const [draft, setDraft] = useState('');
  const library = useMemo(() => (visible ? libraryTags() : []), [visible]);
  const suggested = useMemo(() => {
    const q = tagOf(draft);
    const pool = [...tagsFor(item.title, item.text, item.url, item.note), ...library];
    return [...new Set(pool)].filter((tag) => !item.tags.includes(tag) && (!q || tag.startsWith(q))).slice(0, 3);
  }, [draft, library, item]);

  const add = (raw: string) => {
    const tag = tagOf(raw);
    if (tag && !item.tags.includes(tag)) updateItem(item.id, { tags: [...item.tags, tag] });
    setDraft('');
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Type and tags">
      <View style={styles.section}>
        <SectionLabel>Type</SectionLabel>
        <View style={styles.wrap}>
          {(Object.keys(TYPE_ICON) as ItemType[]).map((type) => (
            <TypeChip key={type} type={type} on={item.type === type} onPress={() => updateItem(item.id, { type })} />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionLabel>Tags</SectionLabel>
        {item.tags.length ? (
          <View style={styles.wrap}>
            {item.tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => updateItem(item.id, { tags: item.tags.filter((x) => x !== tag) })} />)}
          </View>
        ) : null}
        <View style={[styles.field, { backgroundColor: c.sunken }]}>
          <Hash size={16} color={c.textTertiary} strokeWidth={1.75} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => add(draft)}
            submitBehavior="submit"
            autoFocus={focusTags}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            placeholder="Add a tag"
            placeholderTextColor={c.textTertiary}
            selectionColor={c.accent}
            style={[styles.input, { color: c.textPrimary }]}
          />
        </View>
        {suggested.length ? (
          <View style={styles.suggest}>
            <Text style={{ fontFamily: font.w400, fontSize: 12, lineHeight: 15, color: c.textSecondary }}>Suggested</Text>
            {suggested.map((tag) => (
              <Press key={tag} onPress={() => add(tag)} hitSlop={9} accessibilityLabel={`Add tag ${tag}`} style={[styles.suggestChip, { borderColor: c.border }]}>
                <Plus size={13} color={c.textSecondary} strokeWidth={1.75} />
                <Text style={{ fontFamily: font.w400, fontSize: 13, lineHeight: 16, color: c.textPrimary }}>#{tag}</Text>
              </Press>
            ))}
          </View>
        ) : null}
      </View>

      <PrimaryButton label="Done" onPress={onClose} />
    </Sheet>
  );
}

function TypeChip({ type, on, onPress }: { type: ItemType; on: boolean; onPress: () => void }) {
  const c = useColors();
  const Icon = TYPE_ICON[type];
  return (
    <Press onPress={onPress} hitSlop={6} accessibilityRole="radio" accessibilityState={{ selected: on }}>
      {/* Fill and ring over t-micro, the check by icon swap (motion-spec 2.1, chips in a sheet). */}
      <Animated.View style={[styles.typeChip, {
        backgroundColor: on ? c.accentSoft : c.sunken,
        borderColor: on ? c.accent : c.sunken,
        transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: t.micro, transitionTimingFunction: 'ease',
      }]}>
        <Swap on={on} off={<Icon size={15} color={c.textSecondary} strokeWidth={1.75} />} onNode={<Check size={15} color={c.accentInk} strokeWidth={1.75} />} />
        <Text style={{ fontFamily: on ? font.w450 : font.w400, fontSize: 14, lineHeight: 17, color: on ? c.accentInk : c.textPrimary }}>{TYPE_LABEL[type]}</Text>
      </Animated.View>
    </Press>
  );
}

/** Removable "#tag ×" (DESIGN.md: drawn at 30, 48dp hit area). */
export function TagChip({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onRemove} hitSlop={9} accessibilityLabel={`Remove tag ${tag}`} outerStyle={{ maxWidth: '100%' }} style={[styles.tag, { borderColor: c.border }]}>
      <Text numberOfLines={1} style={{ fontFamily: font.w450, fontSize: 13, lineHeight: 16, color: c.textPrimary, flexShrink: 1 }}>#{tag}</Text>
      <X size={14} color={c.textSecondary} strokeWidth={1.75} />
    </Press>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { height: 36, borderRadius: radius.pill, borderWidth: 1.5, paddingLeft: 12, paddingRight: 14, gap: 7, flexDirection: 'row', alignItems: 'center' },
  tag: { height: 30, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 12, paddingRight: 10, gap: 4, flexDirection: 'row', alignItems: 'center' },
  field: { height: 52, borderRadius: radius.input, paddingHorizontal: 14, gap: 8, flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, fontFamily: font.w400, fontSize: 15, padding: 0 },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  suggestChip: { height: 30, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 8, paddingRight: 10, gap: 4, flexDirection: 'row', alignItems: 'center' },
});
