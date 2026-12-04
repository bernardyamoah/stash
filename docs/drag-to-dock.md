# Drag to dock

Designed 4 Dec 2026 in `copy/design/stash.pen`, Desktop section, row "Flow · Drag to dock (4 Dec 2026)", directly under "Flow · Floating frames". Design only: no code yet, waiting on Bernard's OK.

A floating frame can go back into the main window as the detail panel, and the detail panel can come out as a frame. Both by drag and by one click. The idea is Obvious's "release to dock" (Arthur Monnet's demo) and the one-click dock button in Louis Nguyen Studio's floating chat; the exact behaviour follows `factory/catalog/patterns/layout-switching-panel.md`, cut down to the two layouts Stash has. Everything uses the existing frame, panel and snap-preview visuals and the tokens in `copy/motion-spec.md`.

Mac app only. The web build has no frames, so none of this ships there.

## Frames

Light row, then the same eight in dark (` · dark`).

| Frame | Shows |
| --- | --- |
| F11 Dock · approach | A frame carried toward the window's right edge. The dock zone shows at 40% where the panel will sit. |
| F12 Dock · armed, release to dock | The pointer is inside the panel column. Zone at full strength, the grid veil is on, the frame drops its tilt, and the cursor badge turns from the float icon to the dock icon. |
| F13 Dock · settled in the panel | Let go: the panel shows that card, the frame is gone. |
| F14 Dock · let go short, stays a frame | Released in the approach band: the zone fades out and the frame settles as a frame (here, snapped to the screen edge). |
| F15 Float · pulling the panel by its bar | The panel bar dragged 32pt left: the panel follows, its shadow deepens, the veil thins. |
| F16 Float · lifted into a frame | Past the threshold: the card is a frame under the pointer over the grid, the panel has gone, and the zone at 40% marks where dropping it back would dock it. |
| F17 Dock · window too narrow, no zone | An 860pt window. No zone appears; the frame stays a frame. |
| F18 Dock and Float · one-click controls | The frame's hover tools with Dock (tooltip "Dock  D") in place of Open in Stash, and the panel's existing Float button (tooltip "Float  F"). |

## Mapping to the pattern

The pattern has four layouts. Stash already has three of them under other names, so this adds no new layout and no Switch layout popover:

| Pattern | Stash |
| --- | --- |
| Pop up | the floating frame |
| Side drawer | the detail panel (440pt sheet over the grid) |
| Full page | the panel's Expand (unchanged) |
| Minimised | Hide all frames, ⌃⌥⌘F (unchanged) |

With two layouts, the switch is one button on each side, not a popover with two rows: Dock in the frame, Float in the panel.

## States and thresholds

All values in screen points, top-left origin, as `snap.ts` uses.

**Dock column.** The rect the panel occupies: the right 440pt of the main window's content area, full content height. The zone is drawn inset 8pt from it, 12px corners.

**Room.** The column is offered only when the content area (window width minus the sidebar) is at least 760pt: the 440pt panel plus a 320pt grid. Below that there is no zone (F17). The Dock button still works then, because asking by button is unambiguous; the panel covers more of the grid, as it does today in a small window.

**When the zone is offered at all.** The main window is visible, not minimised, on the current Space, not in full screen on another Space, and it is the topmost window at the column's centre (ignoring frames and the snap overlay). Otherwise a carried frame behaves exactly as now.

| State | Enters when | Leaves when | What shows |
| --- | --- | --- | --- |
| Off | default | — | nothing new |
| Approach | the pointer is within 96pt of the window's right edge, outside it, or inside the window but not yet armed, and within the window's height plus 24pt | the pointer goes more than 96pt out | zone at 40% (F11). The screen-edge snap preview is suppressed while approach is on, so cobalt shows in one place only. |
| Armed | the pointer is 24pt or more inside the window's right edge and right of the column's left edge | the pointer goes back out past the right edge by 8pt, or more than 24pt left of the column (hysteresis, so it doesn't flicker on the line) | zone at 100%, grid veil on, frame tilt to 0, cursor badge shows the dock icon (F12) |

**Release.**
- Armed: the frame docks (F13).
- Approach or off: the frame stays a frame and lands by the current rules in `snap.ts` (`landing`: snap if near, project a throw) (F14).
- A fast throw counts: if the release is in approach and `project(v)` carries the pointer into the column, it docks. Same projection as frame throws.
- Carried over the left part of the window (the grid), off: the frame stays where it is, over Stash.

**Panel already open with another card.** The zone shows over it. Docking swaps the content with the panel's existing 150ms crossfade; the card that was there is not floated (open question below). If the panel already shows the same card, docking just closes the frame.

**Float by drag (the panel).**
- Grab: the panel bar's empty area or the hero media. Buttons in the bar keep working as buttons.
- Start: 4pt of movement with the button down, as D04.
- Pull (F15): the panel follows the pointer leftward 1:1. It does not move right of its docked spot. The veil's opacity is `1 − d / 96`, where `d` is the pull distance. The panel shadow goes from the docked shadow to the Float shadow over the same 96pt.
- Lift threshold: 64pt of pull, or the pointer leaving the window, whichever comes first.
- Let go before the threshold: the panel returns on `spring-snap` seeded with the release velocity, and the veil comes back with it.
- Past the threshold (F16): the card lifts into a frame held under the pointer at the grab point (`held()` in `snap.ts`); the panel slides out; the veil fades. While still held, the column shows the zone at 40%, and the armed rules above apply: drop it back in and it docks again (a cancel).
- Let go anywhere else: the frame stays where it was let go, inside the window too. This differs from F03, where a card let go inside the window flies home: here the user already lifted it out of a docked place, so floating is the intent.

## Motion

Tokens from `copy/motion-spec.md`. Only transform, opacity and clip-path animate. Keyboard actions never animate.

| Moment | Duration | Curve | What moves |
| --- | --- | --- | --- |
| Zone in, approach | 120ms | `ease` | opacity 0 to 0.4 (the snap preview's fade) |
| Zone, approach to armed | 120ms | `ease` | opacity 0.4 to 1 |
| Grid veil on arm | 280ms | `ease-out` | opacity, the panel's own veil timing |
| Frame tilt on arm | `spring-snap` 0.30s | spring | rotation to 0 |
| Cursor badge icon | `spring-snap` | spring | the contextual icon swap (float to dock) |
| Dock on release | `spring-release` 0.45s, bounce 0.15, seeded with release velocity | spring | the frame window flies into the panel's hero rect and shrinks to it. The panel appears in place without its slide (the zone already showed where), body content fades in over `t-micro` 150ms. When the spring settles, the hero shows and the frame closes on the same frame. Capped at 450ms. |
| Zone out on dock | 120ms | `ease` | opacity, as the panel appears |
| Let go short | `spring-release` | spring | the frame settles as now; the zone and veil fade over 120ms |
| Pull (float) | 1:1 | none | follows the pointer |
| Spring back (float cancelled) | `spring-snap` | spring | the panel back to its spot |
| Lift into a frame | `t-morph` 350ms | `ease-in-out` | the existing grow, from the hero rect to the frame rect |
| Panel out after lift | 220ms | `ease-drawer` | translateX to 100%, the panel's own close |
| Dock button (click) | `t-morph` 350ms | `ease-in-out` | the frame flies into the hero rect while the panel slides in (280ms `ease-drawer`); the frame closes on arrival |
| Float button (click) | as F02 now | | the existing grow out of the hero; the panel then closes over 220ms |

**Reduced motion.**
- Docking: no flight. The frame fades out over 150ms while the panel fades in at its place over 150ms.
- Lifting: the panel fades out over 150ms and the frame fades in at the drop point over 200ms (the existing reduced grow).
- The pull still tracks the pointer; direct manipulation is not animation.
- Springs settle over 150ms with no bounce. The zone and veil still fade, since opacity is allowed.

## Keyboard and access

| Where | Key | Action |
| --- | --- | --- |
| Focused frame | D | Dock: brings Stash forward with this card in the panel, closes the frame. Instant. |
| Stash, panel open | F | Float the panel's card, and close the panel. Instant. |
| Focused frame | ↵ | Open in Stash, frame stays (unchanged) |

- Esc still does nothing in a frame and still closes the panel at once.
- After D, focus goes to the panel in the main window. After F from the panel, focus stays on the grid card; the frame is a non-activating panel and doesn't take it.
- Buttons are labelled "Dock" and "Float" with their keys as tooltips. Nothing is announced beyond the panel's own label.
- D is free in a frame today. Check it against the frame's arrow, digit and L keys before shipping.

## Decisions

- **The Dock button replaces Open in Stash in the frame's tool bar.** The bar has no room for a fifth tool at the 160pt minimum width, and Dock does what Open in Stash did plus closing the frame. Open in Stash stays on ↵ and double-click.
- **The panel's existing Float button is the undock control.** New: floating from the panel now closes the panel, from the button and from F. Today the panel stays open next to its own frame.
- **The grid stays put.** The motion spec says the grid doesn't shift under the panel (3.2), so "the grid makes room" is the veil coming on early, at arm, not a reflow. A real push layout would be a separate change for both the panel and docking.
- **Where a frame comes back to.** Floating a card by button or F reopens it where it was docked from, if that was this session. Otherwise the board's spot, as now. A lifted frame stays where it was dropped. The pattern's "remember the last position" without new storage.
- **No new visuals.** The zone is the snap preview (accent at 8%, 1.5px accent ring, 12px corners). The veil, panel, frame, tools and cursor badge are the existing ones. Dark uses `accent-dark` at 10% for the wash.

## What the Tauri shell needs

1. **The main window's geometry, given to the frame at drag start.** Extend `snap_targets` with `dock: Rect | null`: the column rect in screen points, or null when there is no room, or the window is hidden, minimised, on another Space or covered at the column's centre. Use the outer position and the scale factor, minus the title bar inset, plus the sidebar width that the main webview reports. Refresh it on the main window's `Moved` and `Resized` events while a drag is live.
2. **"Covered" check.** `CGWindowListCopyWindowInfo(.optionOnScreenOnly)` at drag start: Stash's main window must be the first non-frame window containing the column's centre. Window bounds and owner PIDs need no Screen Recording permission. Window titles would, so don't read them.
3. **The dock preview.** The main webview draws the zone and turns its veil on; it is under the frame window, as it should be. The frame sends `emitTo('main', 'dock:state', { state: 'off' | 'near' | 'armed' })` only when the state changes. The snap overlay window hides its preview while the state isn't off.
4. **Docking.** The frame emits `frame:dock { label, v }`. The main window calls `showItem(id)` with `instant`, hides the hero (`visibility: hidden`), and replies with the hero's screen rect. The frame runs its spring to that rect with `frame_place` and size calls, then sends `frame:docked`. The main window shows the hero on the next frame and calls `close_frame`. Close only after the main window's paint (rAF after the hero image decodes), or the card blinks between the two windows.
5. **Floating from the panel.** Reuse `carry()` in `frames.ts` with two changes: it shows the frame inside the window too (today it shows only while the pointer is outside), and a release inside the window keeps the frame instead of closing it. Pointer capture in the main webview already keeps `pointermove` coming past the window edge.
6. **The Dock button and D.** A frame command `frame:dock-now` that runs `show_main`, then step 4 without the spring: `t-morph` instead, or nothing for D.

## Risks

- **Two windows in one motion.** The flight runs in the frame window, the panel in the main window. Any IPC lag shows as a gap or a double image at the hand-off. Prototype step 4 first, as F03's drag-out was.
- **The zone over a hidden window.** Without the covered check, a frame carried over another app that sits on top of Stash would show a zone nobody can see and dock into it. The check runs once at drag start, so a window that moves over Stash mid-drag is missed. That's acceptable.
- **Blur cost.** The veil's backdrop blur, a transparent frame window and the snap overlay all compositing during a drag. Measure on the Air. If it drops frames, the veil goes on without blur while dragging and gets its blur on release.
- **Text cards.** Their panel has no hero image. The flight target is the panel's first content block, and the frame's text would be resized during the flight. Use a crossfade for text cards instead: the frame fades out over `t-micro` while the panel shows.
- **Muscle memory.** Moving Open in Stash off the tool bar changes a shipped control.
- **Multiple displays.** The column rect is in global screen points. A main window that spans two displays with different scale factors needs testing.

## Open for Bernard

- When a frame docks over an open panel, should the card it replaces float out into a frame (a swap), or just leave the panel (as designed)?
- Overlay or push: should docking ever push the grid aside, as Obvious's chat does, instead of the panel covering it?
- Is D the right key for Dock in a frame, and should Dock replace Open in Stash, or should both stay with the frame's minimum width raised?
- Is 760pt of content area the right "no room" line?
