// Centred 312dp dialog over a scrim (DESIGN.md: Android dialogs 28px corners, modal shadow).
// Enters with opacity and scale 0.95 to 1 over 200ms ease-out; leaves faster.
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { ease, type as ty, useColors } from '../theme';
import { Press } from './Press';

type Action = { label: string; onPress: () => void; tone?: 'quiet' | 'danger' | 'primary' };

export function Dialog({ visible, title, body, actions, onClose, children }: {
  visible: boolean; title: string; body?: string; actions: Action[]; onClose: () => void; children?: ReactNode;
}) {
  const c = useColors();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(200).reduceMotion(ReduceMotion.Never)} exiting={FadeOut.duration(160)} style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View entering={ZoomIn.duration(200).easing(ease.out).withInitialValues({ transform: [{ scale: 0.95 }] })} style={[styles.card, { backgroundColor: c.surfaceRaised }]}>
          <Text style={[ty.title, { color: c.textPrimary }]}>{title}</Text>
          {body ? <Text style={[ty.body, { color: c.textSecondary }]}>{body}</Text> : null}
          {children}
          <View style={styles.actions}>
            {actions.map((a) => (
              <Press key={a.label} onPress={a.onPress} hitSlop={4} style={[styles.button, a.tone === 'primary' && { backgroundColor: c.ink }]}>
                <Text style={[ty.cardTitle, { color: a.tone === 'danger' ? c.danger : a.tone === 'primary' ? c.onInk : c.textSecondary }]}>{a.label}</Text>
              </Press>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: 312, borderRadius: 28, padding: 24, gap: 12, boxShadow: '0 20px 48px rgba(13,13,18,0.20)' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  button: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
