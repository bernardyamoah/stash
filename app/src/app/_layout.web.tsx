// Web (the desktop app in Tauri, and the browser): one window with its own layout
// (copy/DESIGN.md, Desktop). Android keeps _layout.tsx; no phone route renders on web.
import { loadAsync } from 'expo-font';
import { openDatabaseAsync } from 'expo-sqlite';
import { lazy, Suspense, useEffect } from 'react';
import '../desktop/appearance'; // before theme.ts loads
import { tauri, windowLabel } from '../desktop/tauri';
import { PostHogRoot } from '../analytics/PostHogRoot';

const FONTS = {
  'SchibstedGrotesk-400': require('../../assets/fonts/SchibstedGrotesk-400.ttf'),
  'SchibstedGrotesk-400Italic': require('../../assets/fonts/SchibstedGrotesk-400Italic.ttf'),
  'SchibstedGrotesk-450': require('../../assets/fonts/SchibstedGrotesk-450.ttf'),
  'SchibstedGrotesk-550': require('../../assets/fonts/SchibstedGrotesk-550.ttf'),
  'SchibstedGrotesk-600': require('../../assets/fonts/SchibstedGrotesk-600.ttf'),
  'JetBrainsMono-400': require('../../assets/fonts/JetBrainsMono-400.ttf'),
};
// The same cuts as one family by weight, the page's font (styles.ts): web.css asks for weights (500 buttons,
// 600 titles), which the one-weight families above could only fake.
const FAMILY = [{ fontFamily: 'Schibsted Grotesk', fontDefinitions: ([400, 450, 550, 600] as const).map((w) => ({ path: FONTS[`SchibstedGrotesk-${w}`], weight: w })) }];
const fonts = () => Promise.all([loadAsync(FONTS), loadAsync(FAMILY)]);

// The menu-bar popover (D03), each floating frame and the frames' snap preview are more web views
// on the same build. SQLite's web storage can be held by one window only, so they never open a
// database; they talk to the main window. (Importing expo-sqlite only loads its wasm; the storage
// is taken on the first open.)
const isTray = windowLabel === 'tray';
const isFrame = windowLabel.startsWith('frame-');

// db.ts opens the library synchronously when it's imported. On web that needs the SQLite worker
// loaded and its file storage ready, so the databases are opened here first (warm, below). The
// native build embeds the fonts; the web build loads them here.
const Root = lazy(async () => {
  if (windowLabel === 'snap') return { default: (await import('../desktop/Frame')).SnapPreview };
  if (isFrame) {
    const [, { Frame }] = await Promise.all([fonts(), import('../desktop/Frame')]);
    return { default: Frame };
  }
  if (isTray) {
    const [, { Tray }] = await Promise.all([fonts(), import('../desktop/Tray')]);
    return { default: Tray };
  }
  // One database at a time: wa-sqlite hands two opens in flight together the same connection.
  await Promise.all([warm('stash.db', 4 << 20).then(() => warm('ExpoSQLiteStorage', 1 << 20)), fonts()]);
  const { DesktopApp } = await import('../desktop/App');
  return { default: DesktopApp };
});

// In WebKit a worker grows an OPFS file only through a round trip to the page's main thread, and
// expo-sqlite's sync calls spin that thread until the worker answers. So a sync write that grows a
// file hangs until expo-sqlite gives up (15 s) and lands late, as every launch's first write did:
// files open with no room to grow. So while the main thread is still free, each database gets room:
// one journal for the whole launch (TRUNCATE keeps it; DELETE takes a fresh pool file each time,
// which has to grow again), grown once, and `reserve` bytes of free pages for new rows. A launch that
// adds more than that, or one transaction that changes over 1 MB of existing rows, still stalls once.
async function warm(name: string, reserve: number) {
  const db = await openDatabaseAsync(name); // left open: db.ts and kv-store share this connection and its journal mode
  await db.execAsync('PRAGMA journal_mode = TRUNCATE');
  // The write grows the journal (WebKit then allows it 1 MB). The blob fills the free pages and adds
  // more until there are `reserve` bytes of them; dropping it frees them all. Without room the app still works.
  await db
    .withTransactionAsync(() => db.execAsync(`CREATE TABLE stash_room (x BLOB); INSERT INTO stash_room VALUES (zeroblob(${reserve})); DROP TABLE stash_room;`))
    .catch(() => {});
}

// Umami for the browser build only: the Tauri desktop app (and its tray/frame windows, which share this
// bundle) stays untracked. The script follows route changes on its own. Swap the id for a dedicated
// "Stash app" website to split the web app from the marketing page.
const UMAMI_WEBSITE_ID = '37381ee6-018b-4245-a148-6f3131305833';

export default function WebRoot() {
  useEffect(() => {
    if (tauri || document.querySelector('script[data-umami]')) return;
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://umami.bernardyamoah.com/script.js';
    s.dataset.websiteId = UMAMI_WEBSITE_ID;
    s.dataset.doNotTrack = 'true';
    s.dataset.umami = '';
    document.head.appendChild(s);
  }, []);
  return (
    <PostHogRoot>
      <Suspense fallback={null}>
        <Root />
      </Suspense>
    </PostHogRoot>
  );
}
