# Stash build plan

Design sources: `../copy/DESIGN.md`, `../copy/design-brief.md`, `../copy/motion-spec.md` and `../copy/design/stash.pen`. Ask the designer before changing the design.

## M1: Android capture loop (this milestone)

`app/` is an Expo SDK 58 app using CNG: `app.json` and `modules/` are the source, and `android/` is generated and git-ignored. Bump `version` and `android.versionCode` in `app.json` for every build.

- **Share target.** `modules/stash-share` adds a see-through `ShareActivity` for `SEND` with `text/plain` and `image/*`. It hosts a second React root, `share`, on the same React host as Home.
- **Quick-save sheet** (`src/ShareSheet.tsx`). It saves at once and fetches the preview. Then it shows Saved with the type and tags, and leaves after 3s unless touched. Motion follows motion-spec 2.1: drawer curve, drag to dismiss with rubber-banding, velocity release, threshold haptics and the icon swap.
- **Storage** (`src/db.ts`). One SQLite table. Shared images are copied into app storage.
- **Classification** (`src/classify.ts`). These are the brief A2 fallback rules (URL patterns, file types, keyword tags). Jev replaces them on the Worker later. `npm run check` tests them.
- **Home** (`src/Home.tsx`, `src/ui/Card.tsx`). A masonry grid with every card variant, the filter chips, and light and dark themes.

Not in M1, though the design shows them:
- the board row in the sheet;
- adding tags and changing the type;
- card to detail;
- the Boards, Search and Settings tabs;
- the FAB's Add sheet;
- pull to refresh;
- the clipboard suggestion, Quick Settings tile and `PROCESS_TEXT` capture.

## M2: Android browse and organise

- **Item detail** (A06) with the container-transform morph (motion-spec 2.6). Use Expo Router once a second screen exists.
- **Boards** (A07, A08, A12b), so the sheet's board row becomes real.
- **Type and tags editing** (A06d), and the `+` chip in the sheet.
- **Copy capture** (brief A2):
  - "Save to Stash" in the text-selection menu (`PROCESS_TEXT`), confirmed with the ink snackbar (motion-spec 2.2);
  - the clipboard suggestion row (A04);
  - the Quick Settings tile (A05).
- **Search** (A09). The factory catalog has `client-side-search` and the `flexsearch-worker` feature: read the pattern first.
- **Multi-select** (A12) and **Trash** (A14b).

## M3: Sync Worker and pairing

There are no accounts: one personal library sits behind one Worker (brief A1). Copy Desk sync's device-key model (`portfolio/desk-sync/server`): per-device random keys, stored hashed, revoked on forget, and never a shared key.

- **Stack:** a Cloudflare Worker (`stash/worker`) with D1 for items and R2 for media files.
- **Library setup:** the first device calls `POST /library` and gets the first device key.
- **Pairing:**
  - A paired device asks `POST /pair` for an 8-character code. Use Crockford base32 in two groups of four, valid for 10 minutes and single use.
  - The QR code encodes the Worker URL plus the code. The phone scans it (A13c, D15). The extension types the code (E04) and has the Worker URL in its build config, because a code alone doesn't name a Worker.
  - `POST /pair/claim` swaps the code for a new device key.
- **Sync:**
  - Each item gets `updated`, `deleted` (tombstone) and `dirty` columns locally.
  - Push is `POST /items` (a batch) and pull is `GET /items?since=<cursor>`. The last write wins per item.
  - Media goes up with `PUT /media/:id` to R2.
- **Classification:**
  - Jev runs on the Worker with `TYPESAFE_API_KEY` as a secret, through `POST https://api.typesafe.ai/v1/systemone` or its JS/TS SDK.
  - It returns the type as a Choice over the 10 types, tags as one Noul (true/false) question per vocabulary tag kept at 0.7 or higher, and a board as a Choice over the boards plus "none".
  - Low confidence makes the sheet ask (A01e).
  - Saves made offline are classified on sync. The phone keeps the M1 rules for when it runs alone.
- **Unfurl:** move it to the Worker as well, so the phone, desktop and extension get the same previews.
- **Phone screens:** onboarding A13a to A13d, Settings → Devices (A14), and the sync line.
- **Factory:** there is no sync or pairing card yet. Write a `device-pairing-sync` pattern once this works.

## M4: Desktop (Tauri)

- **Shell:** Expo's web build (`expo export -p web`) inside Tauri 2 (`stash/desktop`), for macOS and Windows.
- **Libraries:** run `/pick-ui-library` for the web build first. The maintainer runs it. The candidates are Vaul and dnd kit, with Sileo for toasts.
- **Layout:** the desktop layout from DESIGN.md:
  - a 240px sidebar with no icons, counts or headers;
  - masonry columns at least 240px wide;
  - a 420px detail panel (D02);
  - drag to board (D04) and drop to save (D05).
- **Shared code:** tokens, the classifier and the cards render through react-native-web. Hover is gated to fine pointers (motion-spec 3.1).
- **Tray:**
  - clipboard capture with the Tauri clipboard, tray and global-shortcut plugins;
  - the macOS `org.chromium.source-url` and the Windows `CF_HTML` `SourceURL` keep the page with copied text (D03, D07, D16).
- **Pairing:** it shows the QR code and the 8-character code (D15).

## M5: Chrome MV3 extension

`stash/extension` is one Manifest V3 build for Chrome, Arc, Edge and Brave.

- **Toolbar:** a click saves the page and opens the popup (E01). The popup has the same parts as the quick-save sheet. Its footer has Undo and "Open in Stash".
- **Right-click** (E02): save image, selection (a Quote that keeps the URL), link and page.
- **In-page toast** (E03) in shadow DOM, timed by motion-spec 3.8.
- **Shortcut:** Alt+Shift+S, with no popup.
- **Pairing and offline:** it pairs by code (E04). An offline queue lives in `chrome.storage`.
- **Options** (E05).

## Order

M2 and M3 can run in parallel: M3 touches only `worker/` plus the phone's sync layer. M4 and M5 both need M3.
