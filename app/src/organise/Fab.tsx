// The cobalt Add button (stash.pen FAB). On Home it rides up with the snackbar (motion-spec 2.2)
// and fades out while selecting, when the selection rings own the screen's one cobalt.
import { Plus } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { cssEase, useColors } from '../theme';
import { Press } from '../ui/Press';
import { fabLift } from '../ui/Snackbar';

export function Fab({ onPress, bottom, hidden = false, lift = false }: { onPress: () => void; bottom: number; hidden?: boolean; lift?: boolean }) {
  const c = useColors();
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: lift ? -fabLift.get() : 0 }] }));
  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[styles.fab, { bottom }, rise]}>
      <Animated.View
        style={{ opacity: hidden ? 0 : 1, transitionProperty: 'opacity', transitionDuration: hidden ? 200 : 160, transitionTimingFunction: cssEase.out }}
      >
        <Press onPress={onPress} accessibilityLabel="Add" accessibilityRole="button" style={[styles.face, { backgroundColor: c.accent, boxShadow: `0 6px 16px ${c.accent}40` }]}>
          <Plus size={24} color="#FFFFFF" strokeWidth={1.75} />
        </Press>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16 },
  face: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
