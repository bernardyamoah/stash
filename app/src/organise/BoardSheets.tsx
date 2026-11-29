// Sheets for organising: one text field (A07b New board, rename, description, tag) and the
// board picker (A12b). Both sit on the shared Sheet, so motion is motion-spec 2.1's.
import { Image } from 'expo-image';
import { Check, Plus, Search } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { type Board, allBoards } from '../db';
import { radius, t, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { plural } from './data';

/** Sunken 52dp input with the 1.5px cobalt focus ring and caret (DESIGN.md Inputs). */
export function Field(props: TextInputProps) {
  const c = useColors();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      placeholderTextColor={c.textTertiary}
      cursorColor={c.accent}
      selectionColor={c.accentSoft}
      selectionHandleColor={c.accent}
      {...props}
      onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
      onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
      style={[
        styles.field,
        { backgroundColor: c.sunken, borderColor: focus ? c.accent : 'transparent', color: c.textPrimary },
        props.multiline && styles.multiline,
        props.style,
      ]}
    />
  );
}

/** Ink primary button; 40% when disabled. */
export function Button({ label, onPress, disabled, full }: { label: string; onPress: () => void; disabled?: boolean; full?: boolean }) {
  const c = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      outerStyle={full ? null : { alignSelf: 'flex-end' }}
      style={[styles.button, { backgroundColor: c.ink, opacity: disabled ? 0.4 : 1, height: full ? 48 : 44 }]}
    >
      <Text numberOfLines={1} style={[styles.buttonLabel, { color: c.onInk }]}>{label}</Text>
    </Press>
  );
}

type FieldSheetProps = {
  visible: boolean; title: string; label: string; action: string; initial?: string;
  multiline?: boolean; optional?: boolean; onClose: () => void; onSubmit: (value: string) => void;
};

export function FieldSheet({ visible, title, label, action, initial = '', multiline, optional, onClose, onSubmit }: FieldSheetProps) {
  const c = useColors();
  const [value, setValue] = useState(initial);
  useEffect(() => { if (visible) setValue(initial); }, [visible]);
  const ok = optional || value.trim().length > 0;
  const submit = () => ok && onSubmit(value.trim());
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ gap: 6 }}>
        <Text style={[ty.labelStrong, { color: c.textSecondary }]}>{label}</Text>
        <Field
          value={value}
          onChangeText={setValue}
          autoFocus
          multiline={multiline}
          maxLength={multiline ? 280 : 60}
          returnKeyType="done"
          submitBehavior={multiline ? 'newline' : 'submit'}
          onSubmitEditing={submit}
          accessibilityLabel={label}
        />
      </View>
      <Button label={action} onPress={submit} disabled={!ok} />
    </Sheet>
  );
}

type PickerProps = { visible: boolean; count: number; onClose: () => void; onNew: () => void; onDone: (boards: Board[]) => void };

/** A12b: tick one or more boards, then "Add to Paywalls". Key it per opening for fresh state. */
export function BoardPicker({ visible, count, onClose, onNew, onDone }: PickerProps) {
  const c = useColors();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [boards] = useState(allBoards);

  const q = query.trim().toLowerCase();
  const shown = q ? boards.filter((b) => b.name.toLowerCase().includes(q)) : boards;
  const chosen = boards.filter((b) => picked.includes(b.id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const label = chosen.length === 0 ? 'Add' : chosen.length === 1 ? `Add to ${chosen[0].name}` : `Add to ${plural(chosen.length, 'board')}`;

  return (
    <Sheet visible={visible} onClose={onClose} title={`Add ${plural(count, 'item')} to a board`}>
      {boards.length ? (
        <View style={[styles.search, { backgroundColor: c.sunken }]}>
          <Search size={16} color={c.textTertiary} strokeWidth={1.75} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Find a board"
            placeholderTextColor={c.textTertiary}
            cursorColor={c.accent}
            style={[ty.body, styles.searchInput, { color: c.textPrimary }]}
          />
        </View>
      ) : null}
      <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
        <Press onPress={onNew} style={styles.row}>
          <View style={[styles.thumb, styles.center, { borderWidth: 1, borderColor: c.border }]}>
            <Plus size={20} color={c.textSecondary} strokeWidth={1.75} />
          </View>
          <Text style={[ty.body, { color: c.textPrimary, flex: 1 }]}>New board</Text>
        </Press>
        {shown.map((b) => {
          const on = picked.includes(b.id);
          return (
            <Press key={b.id} onPress={() => toggle(b.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.row}>
              <View style={[styles.thumb, { backgroundColor: c.sunken }]}>
                {b.covers[0] ? <Image source={{ uri: b.covers[0] }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 10, borderWidth: 1, borderColor: c.mediaOutline }]} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={[ty.body, { color: c.textPrimary }, on && { fontFamily: ty.cardTitle.fontFamily }]}>{b.name}</Text>
                <Text style={[ty.label, { color: c.textSecondary }]}>{plural(b.count, 'item')}</Text>
              </View>
              <Animated.View
                style={[
                  styles.check,
                  {
                    backgroundColor: on ? c.accent : 'transparent', borderColor: on ? c.accent : c.border,
                    transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: t.micro, transitionTimingFunction: 'ease',
                  },
                ]}
              >
                <Animated.View style={{ opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: t.micro, transitionTimingFunction: 'ease' }}>
                  <Check size={16} color="#FFFFFF" strokeWidth={1.75} />
                </Animated.View>
              </Animated.View>
            </Press>
          );
        })}
      </ScrollView>
      <Button full label={label} disabled={!chosen.length} onPress={() => onDone(chosen)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: { ...ty.body, fontSize: 16, minHeight: 52, borderRadius: radius.input, borderWidth: 1.5, paddingHorizontal: 16 },
  multiline: { minHeight: 104, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  button: { borderRadius: radius.button, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontFamily: ty.cardTitle.fontFamily, fontSize: 15, lineHeight: 20 },
  search: { height: 44, borderRadius: radius.input, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchInput: { flex: 1, paddingVertical: 0 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
