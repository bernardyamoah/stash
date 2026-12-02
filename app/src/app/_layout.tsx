import * as SystemUI from 'expo-system-ui';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { removeFromBoard } from '../db';
import { plural, tagLine } from '../organise/data';
import { onFiled, startSync, usePairing } from '../sync';
import { useColors } from '../theme';
import { SnackHost, snack } from '../ui/Snackbar';
import { refreshXArticles } from '../save';
import { checkForUpdate } from '../update/store';
import { APK } from '../update/UpdateRow';
import { startNotifications } from '../notify';
import { PostHogRoot } from '../analytics/PostHogRoot';

export default function RootLayout() {
  const c = useColors();
  const paired = usePairing().state === 'paired';
  useEffect(() => void SystemUI.setBackgroundColorAsync(c.bg), [c.bg]);
  // Also unpaired: shared boards joined by link sync on their own keys.
  useEffect(() => startSync(), [paired]);
  useEffect(() => startNotifications(), []);
  useEffect(() => onFiled((f) => snack({
    text: f.length === 1 ? `Filed in ${f[0].boardName}${tagLine(f[0].itemId)}` : `Filed ${plural(f.length, 'save')}`,
    undo: () => f.forEach((x) => removeFromBoard(x.boardId, [x.itemId])),
  })), []);
  useEffect(() => void refreshXArticles(), []);
  useEffect(() => {
    void checkForUpdate(APK);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void checkForUpdate(APK));
    return () => sub.remove();
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <PostHogRoot>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
            {/* Card to detail: the spec's reduced-motion crossfade until shared transitions are stable (motion-spec 2.6). */}
            <Stack.Screen name="item/[id]" options={{ animation: 'fade' }} />
            {/* Pairing v2: the scanner's tick hands over to A23 in place. */}
            <Stack.Screen name="pair/connected" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen
              name="sheet"
              options={{
                presentation: 'formSheet',
                sheetAllowedDetents: 'fitToContents',
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: c.surface },
              }}
            />
          </Stack>
          <SnackHost />
        </PostHogRoot>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
