// Sheets for organising: one text field (A07b New board, rename, description, tag) and the
// board picker (A12b). Both sit on the shared Sheet, so motion is motion-spec 2.1's.
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { type Board, allBoards } from '../db';
import { sharedBoards, sharedMedia } from '../sync/shared';
import { radius, t, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';
import { ListRow, ListThumb } from '../ui/m3/List';
import { PillSearchBar } from '../ui/m3/PillSearchBar';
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

/** Ink primary button; 40% when disabled. `full`: the 52dp full-width button at a sheet's foot. */
export function Button({ label, onPress, disabled, full }: { label: string; onPress: () => void; disabled?: boolean; full?: boolean }) {
  const c = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      outerStyle={full ? null : { alignSelf: 'flex-end' }}
      style={[styles.button, { backgroundColor: c.ink, opacity: disabled ? 0.4 : 1, height: full ? 52 : 44 }]}
    >
      <Text numberOfLines={1} style={[ty.button, { color: c.onInk }]}>{label}</Text>
    </Press>
  );
}

type FieldSheetProps = {
  visible: boolean; title: string;
  /** The field's placeholder and accessibility label ("Board name"). */
  label: string;
  /** The button and the keyboard's return key ("Create"). */
  action: string;
  initial?: string;
  multiline?: boolean; optional?: boolean; onClose: () => void; onSubmit: (value: string) => void;
};

/** A07b: title, a 56dp field, and the full-width ink button; the return key is named for the action. */
export function FieldSheet({ visible, title, label, action, initial = '', multiline, optional, onClose, onSubmit }: FieldSheetProps) {
  const [value, setValue] = useState(initial);
  useEffect(() => { if (visible) setValue(initial); }, [visible]);
  const ok = optional || value.trim().length > 0;
  const submit = () => ok && onSubmit(value.trim());
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <Field
        value={value}
        onChangeText={setValue}
        autoFocus
        multiline={multiline}
        maxLength={multiline ? 280 : 60}
        placeholder={label}
        returnKeyType="done"
        returnKeyLabel={multiline ? undefined : action}
        submitBehavior={multiline ? 'newline' : 'submit'}
        onSubmitEditing={submit}
        accessibilityLabel={label}
        style={multiline ? null : styles.tall}
      />
      <Button full label={action} onPress={submit} disabled={!ok} />
    </Sheet>
  );
}

type PickerProps = { visible: boolean; count: number; onClose: () => void; onNew: () => void; onDone: (boards: Board[]) => void };

/** A12b: tick one or more boards, then "Add to Paywalls". Key it per opening for fresh state. */
export function BoardPicker({ visible, count, onClose, onNew, onDone }: PickerProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  // Shared boards first: adding to one sends a copy to everyone in it.
  const [boards] = useState(() => [
    ...sharedBoards().map((b): Board => ({ id: b.id, name: b.name, description: b.description, created: 0, count: b.count, covers: b.covers.map((u) => sharedMedia(u) ?? ''), cover: null })),
    ...allBoards(),
  ]);

  const q = query.trim().toLowerCase();
  const shown = q ? boards.filter((b) => b.name.toLowerCase().includes(q)) : boards;
  const chosen = boards.filter((b) => picked.includes(b.id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const label = chosen.length === 0 ? 'Add' : chosen.length === 1 ? `Add to ${chosen[0].name}` : `Add to ${plural(chosen.length, 'board')}`;

  return (
    <Sheet visible={visible} onClose={onClose} title={`Add ${plural(count, 'item')} to a board`}>
      {boards.length ? <PillSearchBar value={query} onChangeText={setQuery} placeholder="Find a board" returnKeyType="done" /> : null}
      {/* Five 72dp rows show; the rest scroll, so the search and the button stay put. */}
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        <ListRow leading={<ListThumb icon={Plus} />} title="New board" height={72} onPress={onNew} />
        {shown.map((b) => {
          const on = picked.includes(b.id);
          return (
            <ListRow
              key={b.id}
              leading={<ListThumb uri={b.covers[0]} />}
              title={b.name}
              supporting={plural(b.count, 'item')}
              height={72}
              checked={on}
              onPress={() => toggle(b.id)}
              trailing={<Checkbox on={on} />}
            />
          );
        })}
      </ScrollView>
      <Button full label={label} disabled={!chosen.length} onPress={() => onDone(chosen)} />
    </Sheet>
  );
}

/** M3 checkbox (18dp, 2dp outline, 2px radius) centred in a 48dp target at the row's right edge. */
function Checkbox({ on }: { on: boolean }) {
  const c = useColors();
  const fade = { transitionDuration: t.micro, transitionTimingFunction: 'ease' as const };
  return (
    <View style={styles.target}>
      <Animated.View
        style={[styles.check, { backgroundColor: on ? c.accent : 'transparent', borderColor: on ? c.accent : c.textSecondary, transitionProperty: ['backgroundColor', 'borderColor'], ...fade }]}
      >
        <Animated.View style={{ opacity: on ? 1 : 0, transitionProperty: 'opacity', ...fade }}>
          <Check size={14} color="#FFFFFF" strokeWidth={1.75} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { ...ty.body, fontSize: 16, minHeight: 52, borderRadius: radius.input, borderWidth: 1.5, paddingHorizontal: 16 },
  tall: { minHeight: 56 },
  multiline: { minHeight: 104, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  button: { borderRadius: radius.button, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  // The sheet pads 16dp; rows run full bleed.
  list: { maxHeight: 72 * 5, marginHorizontal: -16 },
  // Pulled 12dp into the row's 16dp padding: the 48dp target ends 4dp from the edge.
  target: { width: 48, height: 48, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  check: { width: 18, height: 18, borderRadius: 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
