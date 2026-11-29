// The "+ Tag" chip after the tags on the quick-save sheet (A01). Tapping it opens an inline field;
// Enter adds the tag and keeps the field open for another, leaving the field adds what's typed.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { AddTagChip } from '../ui/m3/AddTagChip';
import { radius, type as ty, useColors } from '../theme';
import { slug } from './text';

/** `startOpen`: the sheet's Tag button opens straight into the field. */
export function AddTag({ onAdd, startOpen = false }: { onAdd: (tag: string) => void; startOpen?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState('');

  if (!open) return <AddTagChip onPress={() => setOpen(true)} />;
  const commit = () => {
    const tag = slug(text);
    if (tag) onAdd(tag);
    setText('');
  };
  return (
    <View style={[styles.field, { borderColor: c.accent }]}>
      <Text style={[styles.text, { color: c.textSecondary }]}>#</Text>
      <TextInput
        autoFocus
        value={text}
        onChangeText={setText}
        onSubmitEditing={commit}
        submitBehavior="submit"
        onBlur={() => { commit(); setOpen(false); }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        maxLength={32}
        placeholder="tag"
        placeholderTextColor={c.textSecondary}
        cursorColor={c.accent}
        selectionColor={c.accent}
        style={[styles.text, styles.input, { color: c.textPrimary }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { height: 30, minWidth: 96, paddingLeft: 12, paddingRight: 10, borderRadius: radius.pill, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center' },
  text: { fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16 },
  input: { minWidth: 60, padding: 0 },
});
