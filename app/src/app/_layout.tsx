import * as SystemUI from 'expo-system-ui';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useColors } from '../theme';

export default function RootLayout() {
  const c = useColors();
  useEffect(() => void SystemUI.setBackgroundColorAsync(c.bg), [c.bg]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
