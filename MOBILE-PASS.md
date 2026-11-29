# Stash mobile pass: audit

Audited 29 Nov 2026 on the emulator (Pixel-size, 1080 × 2400 at 420 dpi, so 411 × 914dp) running Stash 0.2.1. Sizes below are in dp, taken from `uiautomator` view bounds. Screenshots of every screen as it is today are in `design-pass/before/`.

The complaint: the phone screens feel like a website, not an app. The causes come down to a few patterns that repeat on every screen. They are listed first, then each screen.

Not done yet: the Pencil redesign. The pen.dev plan limit blocked all design tools before I could read `stash.pen`, so this audit has not been checked against the "Mobile · Android" frames. Some of these problems may already be fixed in the design and only missing from the build.

## The patterns behind "it feels like a website"

| # | Problem (where) | Fix |
| --- | --- | --- |
| G1 | **No top app bar.** Tab screens draw the title as page text with a counter on the right ("Stash · 5 saved", "Boards · 1 board"), like a web page header. Nothing collapses or tints on scroll. On Detail the content scrolls straight under the status bar and runs into the clock (`03b`). | One top app bar component in two variants. **Large** (152dp, title 28/550 at the bottom left) for the four tabs and Board; it collapses to small on scroll. **Small** (64dp, title 20/550 inline) for pushed screens and selection mode. Once content scrolls under it, the bar and the status-bar area fill with `surface` (M3 on-scroll container). Drop the counters; Settings already shows them. |
| G2 | **Form-style section labels**, 12px grey above each block: "Type and tags", "Boards", "Note", "Appearance", "Devices", "Storage", "Your tags", "Name", "Add to board", "Type", "Tags". | Use list rows that label themselves: a leading 20dp Lucide icon plus the value, 56dp tall. Where a group needs a heading (Settings), use an M3 list subheader (14/550, `text-secondary`, 48dp row) with no box under it. |
| G3 | **Boxed "+" buttons**: a 36dp outlined square for Boards on Detail, a 30dp circle for adding a tag, the "New board" tile with a circle on Boards, a 48dp outlined square in the board picker, the outlined "New" tile in quick-save. | "+" goes inside the thing it adds to: an "Add to board" list row, a "+ Tag" assist chip (32dp, 48dp hit area), an extended FAB "New board", and a picker row with a plain leading plus icon. No outline. |
| G4 | **Floating round icon buttons** (white 40dp circles for back and more on Detail) sit over content instead of in a bar. | A real small top app bar, transparent over the hero with a soft top scrim for icon contrast. It fills with `surface` once the hero scrolls away. |
| G5 | **Touch targets under 48dp**: Retry on a failed card (54 × 16), Select all (61 × 17), the add-tag "+" (30), Clear search (34), Theme segments (50 × 26), "Open original" and "Add page link" (about 110 × 29), the Boards "+" (36). | Every target reaches 48dp through its layout, not only through `hitSlop`: text buttons 40dp tall with a 48dp hit area, icon buttons 48dp. |
| G6 | **Metadata in pills**: "YouTube" and "• Quote" sit in pills on Detail. DESIGN.md says never put a pill around metadata. | Plain meta line: 12px real logo · source · date. |
| G7 | **The same action in three places**: on Detail, Open original, Copy link and Share each appear inline, in the bottom bar and in the overflow menu. | Each action gets one place. The bottom app bar holds the frequent ones; the overflow holds Change type, Edit tags and Move to Trash. |
| G8 | **Bottom nav is about 66dp** above the gesture inset (M3: 80dp). | 80dp, with the 64 × 32 indicator pill and 12/450 labels. The FAB sits 16dp above it and 16dp from the right edge; today it floats about 42dp above the nav. |
| G9 | **In-app sheets have no grabber** (Add, Type and tags, New board, board picker), so they read as web modals. Only quick-save has one. | All sheets get the M3 drag handle (32 × 4, in a 48dp strip), 28dp top corners and 16dp side margins. The title row sits under the handle. |
| G10 | **Keyboard**: the return key is a generic tick in "New board" and "Paste a link". | `returnKeyType` named for the action: Create, Save or Search. Pressing it does the action. The sheet stays above the keyboard (it already does). |

## Screens

### Home (`01`, `01c`)
- Page header "Stash" with "6 saved" on the right. **Fix:** large top app bar "Stash" that collapses on scroll (G1). Filter chips pin under the collapsed bar, and the bar's scroll fill covers both.
- On a failed card, Retry is a 16dp-tall text link. **Fix:** the whole failed block retries on tap, or Retry becomes a 40dp text button.
- FAB floats about 42dp above the nav. **Fix:** 16dp above the nav, 16dp from the right edge.

### Multi-select (`08`)
- The contextual bar is right. Problems: "Select all" is 17dp tall, and the filter chips stay live while selecting. **Fix:** "Select all" as a 48dp icon button (list-checks); dim and disable the chips in selection mode. The action bar matches the 80dp nav height.

### Item detail, video (`02`, `20`)
- The video sits inset in a rounded card on a grey band, with floating round buttons over it. **Fix:** edge-to-edge 16:9 media from the top edge, under a transparent status bar, with the small top app bar over it (G4). After the hero, the bar collapses to the small bar with the title.
- Source pill plus a separate "Open original ↗" link (G6, G7). **Fix:** a meta line under the title. Open original moves to the bottom bar.
- "Type and tags / Boards / Note" are form sections with boxed "+" buttons (G2, G3). **Fix:** a list. Type row (type icon, "Video", chevron to the type sheet). Tags row (# icon, tag chips, "+ Tag" chip). Boards row (folder icon, "Paywalls" or "Add to board"). Note row (pencil icon, "Add a note", which opens in place). The "Saved 28 Nov 2026" line stays as the footer.
- The bottom bar has three equal icon-over-label buttons, like a web footer toolbar. **Fix:** an M3 bottom app bar (80dp): icon buttons for Open original, Share and Copy link on the left, and an ink "Add to board" button on the right (52dp tall, 10px radius) as the one primary action.

### Item detail, quote (`03`, `03b`)
- The quote band runs under the status bar, and on scroll the text collides with the clock (G1). **Fix:** the same top bar behaviour as the video detail.
- The "• Quote" pill repeats the Type row (G6). **Fix:** remove it.
- "Add page link" is a 29dp text button. **Fix:** a 56dp "Add source link" row with a link icon.

### Add sheet (FAB) (`04`, `04b`)
- A link field with a white "Paste" button inside it (a web input group), plus a bordered "Write a note" card with a chevron. **Fix:** a sheet with a grabber and three 56dp list rows with leading icons, no borders. "Paste link" shows the clipboard's link as supporting text and saves in one tap. "Type a link" focuses a field. "Write a note" opens the note editor.

### Type and tags sheet (`21`, `22`)
- No grabber. "Type" and "Tags" form labels. **Fix:** grabber (G9). The type chips are the type section, so drop the label. The tag field gets a "Tags" subheader only if one is needed.

### New board sheet (`06`)
- A "Name" label above the field and a small right-aligned "Create" button: a web form. **Fix:** title "New board", a 56dp field with the placeholder "Board name", a full-width ink "Create" button (52dp) at the foot of the sheet, and the keyboard's return key set to Create.

### Board picker (`09`)
- 60dp rows, a 48dp outlined "+" square for New board, and a web-style square checkbox on the right. **Fix:** 72dp two-line rows with a 56dp cover thumbnail (8px radius) and an M3 checkbox in a 48dp target. "New board" is a row with a plain plus icon on a `sunken` square. The search field becomes a 56dp pill search bar. "Add" stays full width at the foot.

### Boards (`05`, `05b`)
- Page header with a "1 board" counter. The "New board" placeholder tile sits in the grid like a dashboard "add" card. The cover is a 2 × 2 collage that is mostly empty grey cells. **Fix:** large top app bar "Boards", and an extended FAB "New board" (cobalt, the screen's one accent) in thumb reach; remove the placeholder tile. A board with fewer than 4 items shows its latest item as a single cover; the 2 × 2 collage starts at 4 items.

### Board (`11`)
- Back and more sit in a row, with a static title block under it. **Fix:** a large top app bar ("Paywalls", supporting text "2 items · updated just now") that collapses to a 64dp bar with the title.

### Search (`12`, `12b`, `12c`)
- A rectangular input with a dark 1.5px outline (a web text box). "Your tags" form label. Nothing under it when empty. A "1 result" label row. Clear is 34dp. **Fix:** an M3 search bar: a 56dp pill on `sunken` with a leading search icon and a trailing 48dp clear button. On focus it becomes the search view (a back arrow replaces the search icon, and the bar spans the top). When empty, show "Recent" rows (56dp, history icon) and tag chips under a subheader. Drop the result-count row. The Type, Source and Board dropdown chips are already correct M3 filter chips.

### Settings (`13`, `15`)
- iOS-style inset grouped cards with borders, labels above each group, and a 26dp-tall Theme segmented control. The device row shows the raw model name ("sdk_gphone64_arm64"). **Fix:** a full-bleed M3 list. Subheaders (G2), 56 and 72dp rows with leading 24dp icons, no boxes, and a hairline only between sections. Theme becomes a row ("Theme · Auto") that opens a radio dialog (312dp, matching the existing Pair dialog). The device row reads "This phone", with the model as supporting text. The "Phone only" summary becomes a 72dp list item. The Pair dialog is fine as it is.

### Trash (`14`, `14b`)
- The 30-day note sits in a grey alert box with an hourglass. Tapping a card restores it at once, with no sign that it will. The empty state is one line of text near the top. **Fix:** the 30-day note becomes supporting text under the large title, with no box. Tapping a card opens a small sheet with Restore and Delete now. "Empty Trash" stays as a `danger` text button in the bar (48dp). The empty state uses the token illustration, centred, per DESIGN.md.

### Quick-save sheet over other apps (`17-quicksave-a`, `17-quicksave-c`)
- The closest to native already: grabber, preview, a full-width Done button in thumb reach. Problems: the "Add to board" form label above the board tiles; the outlined "New" tile (G3); the 30dp tag "+" (G5); the 3-second countdown bar drawn under Done at the bottom edge, next to the gesture handle, where it reads as a progress bar for Done. **Fix:** a 48dp "Boards" row header with "New" as its trailing text button; the tiles stay. A "+ Tag" assist chip. The countdown runs along the top edge of the sheet, under the grabber. Keep M3 metrics: 28dp corners, 16dp margins, Done 52dp.

### Onboarding (`18`)
- Reachable through `stash://onboarding`; Settings has no link to it. Mostly native already: one illustration, title, body, swipeable pages, Next at 52dp in thumb reach. **Fix (small):** add a "Skip" text button (48dp) at the top right on pages 1 and 2.

## Open questions

1. **Top bar height.** DESIGN.md says 56dp; M3's small top app bar is 64dp. Which one?
2. **Detail bottom bar.** Should "Add to board" be the one primary (ink) action, with the other three as icon buttons? Or keep three equal actions?
3. **New board.** An extended FAB on Boards (cobalt), or a "+" action in the top bar?
4. **Restore in Trash.** A sheet with Restore and Delete now, or keep one-tap restore and add a hint line?

## Changes to the emulator's data during the audit

- Created the board "Paywalls" and added the React and Rick Astley items to it.
- The quick-save test saved `linear.app` as a new item.
- Moved the "A" quote to Trash, then restored it.
