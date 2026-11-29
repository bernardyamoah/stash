# Stash

A personal inspiration library. Save anything from anywhere (a TikTok, a post on X, an article, a screenshot, a line of copied text) and it becomes a card you can browse, sort into boards and search.

There are no accounts. Your devices pair once, by QR code or an 8-character code, with one sync backend that you run yourself.

- **Website:** [stash.bernardyamoah.com](https://stash.bernardyamoah.com)
- **Web app:** [stash.bernardyamoah.com/app](https://stash.bernardyamoah.com/app)
- **Downloads:** the [latest release](https://github.com/bernardyamoah/stash/releases/latest) has the Android APK, the Mac app (Apple silicon), the Windows installer and the Chrome extension

## Demos

<table>
  <tr>
    <td align="center"><img src="docs/phone-save.gif" width="240" alt="Sharing a link to Stash on Android: the quick-save sheet slides up and shows Saved"><br>Save from any app</td>
    <td align="center"><img src="docs/phone-organise.gif" width="240" alt="Switching tabs on the floating dock, then long-pressing cards to select them"><br>Browse and select</td>
  </tr>
</table>

<img src="docs/web-select.gif" width="480" alt="The web app: hovering shows a circle on each card, Select picks three, Move to Trash, then Undo">

The web and Mac app: select cards, move them to Trash, undo.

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

- Saves are classified by simple rules on the device. If the Worker has a `TYPESAFE_API_KEY`, it uses TypeSafe's Jev model instead (see `worker/README.md`). Classifying sends the saved content to TypeSafe.
- Windows builds aren't set up yet.
- Fonts: Schibsted Grotesk and JetBrains Mono, both under the SIL Open Font License (licences are next to the files). Brand logos come from Simple Icons (CC0).

## Licence

[MIT](LICENSE)
