// Web (the desktop app in Tauri, and the browser): one window with its own layout
// (copy/DESIGN.md, Desktop). Android keeps _layout.tsx; no phone route renders on web.
import { loadAsync } from 'expo-font';
import { openDatabaseAsync } from 'expo-sqlite';
import { lazy, Suspense } from 'react';
import '../desktop/appearance'; // before theme.ts loads

const FONTS = {
  'SchibstedGrotesk-400': require('../../assets/fonts/SchibstedGrotesk-400.ttf'),
  'SchibstedGrotesk-400Italic': require('../../assets/fonts/SchibstedGrotesk-400Italic.ttf'),
  'SchibstedGrotesk-450': require('../../assets/fonts/SchibstedGrotesk-450.ttf'),
  'SchibstedGrotesk-550': require('../../assets/fonts/SchibstedGrotesk-550.ttf'),
  'SchibstedGrotesk-600': require('../../assets/fonts/SchibstedGrotesk-600.ttf'),
  'JetBrainsMono-400': require('../../assets/fonts/JetBrainsMono-400.ttf'),
};

// The menu-bar popover (D03) is a second web view on the same build. SQLite's web storage can be
// held by one window only, so the popover never opens a database; it talks to the main window.
// (Importing expo-sqlite only loads its wasm; the storage is taken on the first open.)
const isTray = (globalThis as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } } })
  .__TAURI_INTERNALS__?.metadata?.currentWindow?.label === 'tray';

// db.ts opens the library synchronously when it's imported. On web that needs the SQLite worker
// loaded and its file storage ready, so one async open runs first. The native build embeds the
// fonts; the web build loads them here.
const Root = lazy(async () => {
  if (isTray) {
    const [, { Tray }] = await Promise.all([loadAsync(FONTS), import('../desktop/Tray')]);
    return { default: Tray };
  }
  const [probe] = await Promise.all([openDatabaseAsync('stash.db'), loadAsync(FONTS)]);
  await probe.closeAsync();
  const { DesktopApp } = await import('../desktop/App');
  return { default: DesktopApp };
});

export default function WebRoot() {
  return (
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  );
}
