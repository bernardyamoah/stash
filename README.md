<h1 align="center">Stash</h1>

<p align="center">
  <b>Save anything from anywhere. Find it by what you remember.</b><br>
  A personal inspiration library for Android, Mac, Windows and the web: every save becomes a card you browse, sort into boards, search by meaning and share with friends. No account. Free and open source.
</p>

<p align="center">
  <a href="https://github.com/bernardyamoah/stash/releases/latest"><img src="https://img.shields.io/github/v/release/bernardyamoah/stash?label=release&color=2b3ef5" alt="Latest release"></a>
  <a href="https://github.com/bernardyamoah/stash/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bernardyamoah/stash/ci.yml?branch=main&label=CI" alt="CI status"></a>
  <a href="https://github.com/bernardyamoah/stash/releases"><img src="https://img.shields.io/github/downloads/bernardyamoah/stash/total?label=downloads&color=2b3ef5" alt="Total downloads"></a>
  <a href="https://github.com/bernardyamoah/stash/releases/latest"><img src="https://img.shields.io/github/downloads/bernardyamoah/stash/latest/total?label=latest%20release&color=2b3ef5" alt="Downloads of the latest release"></a>
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20macOS%20%7C%20Windows%20%7C%20Web-lightgrey" alt="Android, macOS, Windows and web">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bernardyamoah/stash?color=green" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="https://github.com/bernardyamoah/stash/releases/latest/download/Stash-android.apk"><img src="https://img.shields.io/badge/Android-APK-0D0D12?style=for-the-badge&logo=android&logoColor=white" height="40" alt="Download for Android"></a>
  <a href="https://github.com/bernardyamoah/stash/releases/latest/download/Stash-mac-arm64.dmg"><img src="https://img.shields.io/badge/macOS-Apple%20silicon-0D0D12?style=for-the-badge&logo=apple&logoColor=white" height="40" alt="Download for macOS"></a>
  <a href="https://github.com/bernardyamoah/stash/releases/latest/download/Stash-windows-x64-setup.exe"><img src="https://img.shields.io/badge/Windows-Installer-0D0D12?style=for-the-badge&logo=windows&logoColor=white" height="40" alt="Download for Windows"></a>
  <a href="https://github.com/bernardyamoah/stash/releases/latest/download/Stash-extension.zip"><img src="https://img.shields.io/badge/Chrome-Extension-0D0D12?style=for-the-badge&logo=googlechrome&logoColor=white" height="40" alt="Download the Chrome extension"></a>
  <br>
  <img src="https://img.shields.io/github/downloads/bernardyamoah/stash/Stash-android.apk?label=Android&color=lightgrey" alt="Android downloads">
  <img src="https://img.shields.io/github/downloads/bernardyamoah/stash/Stash-mac-arm64.dmg?label=macOS&color=lightgrey" alt="macOS downloads">
  <img src="https://img.shields.io/github/downloads/bernardyamoah/stash/Stash-windows-x64-setup.exe?label=Windows&color=lightgrey" alt="Windows downloads">
  <img src="https://img.shields.io/github/downloads/bernardyamoah/stash/Stash-extension.zip?label=extension&color=lightgrey" alt="Extension downloads">
</p>

<p align="center">
  <a href="https://stash.bernardyamoah.com"><b>Website</b></a> ·
  <a href="https://stash.bernardyamoah.com/app"><b>Web app</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="worker/API.md">API</a>
</p>

<p align="center">
  <a href="https://stash.bernardyamoah.com/films/intro.mp4"><img src="docs/films/intro.jpg" width="100%" alt="Stash in 23 seconds: share from any app, every save becomes a card, on phone, Mac and web. Opens the video."></a>
</p>

## Why Stash

**No account, your own library.** Devices pair once, by QR code or an 8-character code. Saves sync through a Cloudflare Worker you can run yourself, and a library on one device works with no server at all.

**Find it by what you remember.** Type "something blue for the kitchen" and Stash shows the closest saves, with what it saw in each picture. Word search still works offline.

**Share a board, not your library.** Send a link, friends join with just a name, and every card says who added it. Activity shows what changed, board by board.

## Features

### Save from anywhere

<p align="center"><a href="https://stash.bernardyamoah.com/films/share.mp4"><img src="docs/films/share.jpg" width="100%" alt="Sharing a TikTok to Stash on Android. Opens the video."></a></p>

Share from any app on Android, right-click any image or page in Chrome, drop or paste on the Mac and the web. Links, posts, videos, articles, screenshots, quotes and code each become their own kind of card.

### Boards

<p align="center"><a href="https://stash.bernardyamoah.com/films/boards.mp4"><img src="docs/films/boards.jpg" width="100%" alt="Selecting saves and putting them on a new board. Opens the video."></a></p>

Pick saves and put them on a board. Stash can file new saves into the right board for you.

### Shared boards and Activity

<p align="center"><a href="https://stash.bernardyamoah.com/films/shared.mp4"><img src="docs/films/shared.jpg" width="100%" alt="Sharing a board: a link, joining with a name, names on every card. Opens the video."></a></p>

Invite by link or QR code. Notifications on the phone, the Mac and the web tell you when friends add something or invite you.

### The Mac app

<p align="center"><a href="https://stash.bernardyamoah.com/films/macapp.mp4"><img src="docs/films/macapp.jpg" width="100%" alt="The Mac app: the sidebar folding away, search, floating frames. Opens the video."></a></p>

A slim top bar with your library on one floating card, ⌘K to jump anywhere, clipboard capture, and saves that float over other windows. With [Quiet](https://quiet.md) installed, a board's ··· menu can send it there as a note, pictures and all.

## What's here

| Folder | What it is |
| --- | --- |
| [`app/`](app) | The Expo app: Android, plus the web build the desktop app wraps |
| [`desktop/`](desktop) | The macOS app: the web build inside a Tauri 2 shell, with a menu-bar popover, clipboard capture and a global hotkey |
| [`extension/`](extension) | The Chrome extension (Manifest V3), which also runs in Arc, Edge and Brave |
| [`worker/`](worker) | The sync backend: a Cloudflare Worker with D1 and R2. The API is in [`worker/API.md`](worker/API.md) |

## Run it

**Worker**, the backend, run locally:

```bash
cd worker && npm install && npm run dev
```

**Android app.** Expo SDK 58 with continuous native generation. You need the Android SDK and JDK 17:

```bash
cd app && npm install
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

**Mac app.** You need Rust and the `aarch64-apple-darwin` target:

```bash
cd app && npx expo export -p web
cd ../desktop && npm install && npx tauri build --target aarch64-apple-darwin
```

**Extension:**

```bash
cd extension && npm install && npm run build
```

Then open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and pick `extension/dist`.

To pair, create a library on the first device: Settings, then Pair with a library, then Create a library here. Then pair the other devices with the code or QR it shows.

## Checks

```bash
cd app && npm run check        # typecheck plus the classifier, capture, embed, X and sync checks
cd worker && npm test
cd extension && npm test
```

## Releasing

Every part ships the same version. Set it, commit, then push a tag:

```bash
node scripts/version.mjs 0.4.3     # phone (bumps versionCode), extension, desktop, site, Cargo
git commit -am "Stash 0.4.3" && git tag v0.4.3 && git push origin main v0.4.3
```

The Release workflow refuses a tag whose version differs from any part (`node scripts/version.mjs --check v0.4.3`), then builds the APK, the Mac dmg, the Windows installers and the extension zip into a GitHub Release.

## Notes

- Official builds send anonymous usage counts and crash reports to PostHog (never what you save). Turn it off in Settings, Share anonymous usage. Builds you make yourself send nothing unless you set `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` in `app/.env`.
- Saves are classified by simple rules on the device. If the Worker has a `TYPESAFE_API_KEY`, it uses TypeSafe's Jev model instead (see `worker/README.md`). Classifying sends the saved content to TypeSafe.
- Fonts: Schibsted Grotesk and JetBrains Mono, both under the SIL Open Font License (licences are next to the files). Brand logos come from Simple Icons (CC0).

## Licence

[MIT](LICENSE)

Download counts come from GitHub's release assets, read by [shields.io](https://shields.io).
