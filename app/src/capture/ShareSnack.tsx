// A03b / A05: the ink snackbar inside the see-through share activity, over the app the user is in.
// Same motion as ui/Snackbar (motion-spec 2.2) without the bottom nav and FAB. A tap anywhere
// else, or back, sends it away; onGone fires once it has left so the activity can close.
import { CircleCheck } from 'lucide-react-native';
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press } from '../ui/Press';
import { useSnackMotion } from '../ui/Snackbar';
import { radius, type as ty, useColors } from '../theme';

export type Toast = { text: string; ok?: boolean; action?: { label: string; onPress: () => void }; ms?: number };
type Props = Toast & { onGone: () => void };

export function ShareSnack({ text, ok, action, ms = 4000, onGone }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { h, pan, style, leave } = useSnackMotion(ms, onGone);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => (leave(), true));
    return () => back.remove();
  }, []);

  return (
    <View style={[StyleSheet.absoluteFill, styles.root, { paddingBottom: insets.bottom + 20 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={leave} accessibilityLabel="Close" />
      <GestureDetector gesture={pan}>
        <Animated.View onLayout={(e) => h.set(e.nativeEvent.layout.height)} style={[styles.bar, { backgroundColor: c.ink }, style]}>
          {ok ? <CircleCheck size={18} color={c.accentOnInk} strokeWidth={1.75} /> : null}
          <Text numberOfLines={1} style={[ty.cardTitle, styles.text, { color: c.onInk }]}>{text}</Text>
          {action ? (
            <Press onPress={() => { action.onPress(); leave(); }} hitSlop={12}>
              <Text style={[ty.cardTitle, { color: c.accentOnInk }]}>{action.label}</Text>
            </Press>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: 'flex-end', paddingHorizontal: 12 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: radius.input, boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
  },
  text: { flex: 1, marginRight: 6 },
});
