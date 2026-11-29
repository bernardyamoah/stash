import { Redirect, Tabs } from 'expo-router';
import { onboarded } from '../../settings/prefs';
import { BottomNav } from '../../ui/BottomNav';

// Tabs are peers: content swaps instantly, no slide (motion-spec 2.7).
export default function TabsLayout() {
  if (!onboarded()) return <Redirect href="/onboarding" />; // first launch only
  return (
    <Tabs tabBar={(props) => <BottomNav {...props} />} screenOptions={{ headerShown: false, animation: 'none' }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="boards" options={{ title: 'Boards' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
