// stash.pen "Search bar · pill" (MOBILE-PASS Search, board picker): a 56dp `sunken` pill with a
// leading search icon and a trailing 48dp clear button while there's text. With `onBack` the
// leading icon becomes a back button (the focused search view). The keyboard's return key says
// Search and submits.
import { ArrowLeft, Search, X } from 'lucide-react-native';
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { radius, type as ty, useColors } from '../../theme';
import { IconButton } from './IconButton';

type Props = Pick<TextInputProps, 'onFocus' | 'onBlur' | 'autoFocus' | 'returnKeyType'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Return key; the bar doesn't dismiss the keyboard on its own. */
  onSubmit?: (text: string) => void;
  placeholder?: string;
  /** Shows a back arrow in place of the search icon. */
  onBack?: () => void;
  /** Replaces the default clear, onChangeText(''), e.g. to also refocus the field. */
  onClear?: () => void;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /** On the container, e.g. to drop the pill for a full-width docked bar. */
  style?: StyleProp<ViewStyle>;
};

export function PillSearchBar({
  value, onChangeText, onSubmit, placeholder = 'Search your stash', onBack, onClear, inputRef, style, returnKeyType = 'search', ...input
}: Props) {
  const c = useColors();
  return (
    <View style={[styles.bar, { backgroundColor: c.sunken, paddingLeft: onBack ? 4 : 16, gap: onBack ? 4 : 12 }, style]}>
      {onBack
        ? <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        : <Search size={24} color={c.textSecondary} strokeWidth={1.75} />}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={(e) => onSubmit?.(e.nativeEvent.text)}
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        returnKeyType={returnKeyType}
        autoCapitalize="none"
        autoCorrect={false}
        cursorColor={c.accent}
        selectionColor={c.accent}
        accessibilityLabel={placeholder}
        style={[ty.body, styles.input, { color: c.textPrimary }]}
        {...input}
      />
      {value ? <IconButton icon={X} label="Clear search" color={c.textSecondary} onPress={onClear ?? (() => onChangeText(''))} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', paddingRight: 4 },
  input: { flex: 1, height: 56, padding: 0 },
});
