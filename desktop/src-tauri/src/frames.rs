// Floating frames (stash.pen, Desktop, "Floating frames"; design-pass/frames/FRAMES.md): one saved
// card popped out into its own small, borderless, always-on-top window. Each frame is a web view on
// the same build told apart by its `frame-` label. Like the popover it never opens the library: the
// main window keeps the frames' records (app/src/desktop/frames.ts), sends each its card over events
// and saves where they sit. This file makes and moves the windows, and does what a page can't:
// click-through and waking a locked frame with Control, the snap preview, the global shortcuts.
use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Monitor, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::{page_url, Shared};

/// The windows' own state, beside `Shared`.
#[derive(Default)]
pub struct Frames {
    /// Click-through frames, for the Control-hold wake.
    locked: Mutex<HashSet<String>>,
    /// Frames still playing the grow in their oversized window: their moves aren't a new spot.
    growing: Mutex<HashSet<String>>,
}

static SEQ: AtomicU64 = AtomicU64::new(0);
static SNAP_GEN: AtomicU64 = AtomicU64::new(0);

/// Screen points, top-left origin (Tauri's logical coordinates).
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    fn right(&self) -> f64 { self.x + self.w }
    fn bottom(&self) -> f64 { self.y + self.h }
    fn overlaps(&self, o: &Rect) -> bool { self.x < o.right() && o.x < self.right() && self.y < o.bottom() && o.y < self.bottom() }
    fn contains(&self, x: f64, y: f64) -> bool { x >= self.x && x < self.right() && y >= self.y && y < self.bottom() }
    fn union(&self, o: &Rect) -> Rect {
        let (x, y) = (self.x.min(o.x), self.y.min(o.y));
        Rect { x, y, w: self.right().max(o.right()) - x, h: self.bottom().max(o.bottom()) - y }
    }
}

pub fn is_frame(label: &str) -> bool {
    label.starts_with("frame-")
}

fn frame(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    is_frame(label).then(|| app.get_webview_window(label)).flatten()
}

fn frames(app: &AppHandle) -> impl Iterator<Item = WebviewWindow> {
    app.webview_windows().into_values().filter(|w| is_frame(w.label()))
}

fn rect_of(w: &WebviewWindow) -> Option<Rect> {
    let s = w.scale_factor().ok()?;
    let p = w.outer_position().ok()?.to_logical::<f64>(s);
    let z = w.inner_size().ok()?.to_logical::<f64>(s);
    Some(Rect { x: p.x, y: p.y, w: z.width, h: z.height })
}

/// A display's visible area (below the menu bar, beside the Dock) and its top edge.
fn area(m: &Monitor) -> (Rect, f64) {
    let s = m.scale_factor();
    let a = m.work_area();
    let top = m.position().y as f64 / s;
    (Rect { x: a.position.x as f64 / s, y: a.position.y as f64 / s, w: a.size.width as f64 / s, h: a.size.height as f64 / s }, top)
}

/// Runs `f` on the main thread with the window's NSWindow (AppKit is main-thread only).
#[cfg(target_os = "macos")]
fn native(w: &WebviewWindow, f: impl FnOnce(&objc2_app_kit::NSWindow) + Send + 'static) {
    let win = w.clone();
    let _ = w.run_on_main_thread(move || {
        if let Ok(p) = win.ns_window() {
            // SAFETY: Tauri hands back the live NSWindow of this window, on the main thread.
            f(unsafe { &*(p as *const objc2_app_kit::NSWindow) });
        }
    });
}

/// Where a new frame opens: the board's spot if it's still on a display, else 32pt in from the right
/// of Stash's display and 96pt down; 24pt down and right of any frame already there.
pub fn place(spot: Option<(f64, f64)>, w: f64, h: f64, areas: &[Rect], home: (Rect, f64), taken: &[Rect]) -> Rect {
    let mut r = match spot {
        Some((x, y)) if areas.iter().any(|a| a.overlaps(&Rect { x, y, w, h })) => Rect { x, y, w, h },
        _ => Rect { x: home.0.right() - 32.0 - w, y: home.1 + 96.0, w, h },
    };
    for _ in 0..40 {
        if !taken.iter().any(|o| (o.x - r.x).abs() < 2.0 && (o.y - r.y).abs() < 2.0) {
            break;
        }
        r.x += 24.0;
        r.y += 24.0;
    }
    r
}

#[derive(Serialize)]
pub struct Opened {
    label: String,
    /// Where the frame settles.
    rect: Rect,
    /// The grow's window, covering the card and the frame's display, and the card in screen points.
    union: Option<Rect>,
    from: Option<Rect>,
}

/// Opens a frame window, hidden; its page shows it once it has the card. `from` is the card's rect
/// in the main window (a pointer action): the window then covers the card and the frame's display,
/// ignores the pointer, and the page grows the frame out of the card (FRAMES.md, motion).
#[tauri::command]
pub async fn open_frame(app: AppHandle, w: f64, h: f64, x: Option<f64>, y: Option<f64>, from: Option<Rect>, locked: bool, pinned: bool) -> Result<Opened, String> {
    let main = app.get_webview_window("main").ok_or("no main window")?;
    let monitors = main.available_monitors().map_err(|e| e.to_string())?;
    let areas: Vec<(Rect, f64)> = monitors.iter().map(area).collect();
    let home = main.current_monitor().ok().flatten().map(|m| area(&m)).or(areas.first().copied()).ok_or("no display")?;
    let taken: Vec<Rect> = frames(&app).filter_map(|f| rect_of(&f)).collect();
    let only: Vec<Rect> = areas.iter().map(|a| a.0).collect();
    let rect = place(x.zip(y), w, h, &only, home, &taken);
    let display = only.iter().copied().find(|a| a.contains(rect.x, rect.y)).unwrap_or(home.0);

    let scale = main.scale_factor().map_err(|e| e.to_string())?;
    let origin = main.inner_position().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    let from = from.map(|f| Rect { x: origin.x + f.x, y: origin.y + f.y, ..f });
    let union = from.map(|f| f.union(&display).union(&rect));
    let at = union.unwrap_or(rect);

    let label = format!("frame-{}", SEQ.fetch_add(1, Ordering::Relaxed));
    let win = WebviewWindowBuilder::new(&app, &label, page_url())
        .title("Stash")
        .inner_size(at.w, at.h)
        .position(at.x, at.y)
        .min_inner_size(160.0, 60.0)
        .decorations(false)
        .transparent(true)
        // macOS draws the Float shadow from the content's alpha; off while the grow window is oversized.
        .shadow(union.is_none())
        .always_on_top(true)
        .skip_taskbar(true)
        // The page resizes it from an 8pt band at its edges (Frame.tsx): AppKit's own edge resize
        // would hold the shape whenever Shift is down, the opposite of what Shift does here.
        .resizable(false)
        .visible(false)
        // On every desktop, like picture-in-picture, unless pinned to its own.
        .visible_on_all_workspaces(!pinned)
        // A click on a frame acts at once, even while another app is in front.
        .accept_first_mouse(true)
        .build()
        .map_err(|e| e.to_string())?;
    // Over full-screen apps too: always on top alone stops at a full-screen Space. All Spaces
    // (CanJoinAllSpaces) is off only while pinned, above and in frame_flags.
    #[cfg(target_os = "macos")]
    native(&win, |ns| ns.setCollectionBehavior(ns.collectionBehavior() | objc2_app_kit::NSWindowCollectionBehavior::FullScreenAuxiliary));
    let state = app.state::<Frames>();
    if union.is_some() {
        state.growing.lock().unwrap().insert(label.clone());
    } else {
        let _ = win.set_max_size(Some(LogicalSize::new(display.w * 0.8, display.h * 0.8)));
    }
    if locked || union.is_some() {
        let _ = win.set_ignore_cursor_events(true);
    }
    if locked {
        state.locked.lock().unwrap().insert(label.clone());
    }
    let h = app.clone();
    let l = label.clone();
    win.on_window_event(move |e| match e {
        WindowEvent::Focused(on) => h.state::<Shared>().focused.store(*on, Ordering::Relaxed),
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
            let Some(w) = h.get_webview_window(&l) else { return };
            #[cfg(target_os = "macos")]
            if matches!(e, WindowEvent::Resized(_)) {
                native(&w, |ns| ns.invalidateShadow());
            }
            if !h.state::<Frames>().growing.lock().unwrap().contains(&l) {
                if let Some(r) = rect_of(&w) {
                    let _ = h.emit_to("main", "frame:geom", serde_json::json!({ "label": l, "x": r.x, "y": r.y, "w": r.w, "h": r.h }));
                }
            }
        }
        WindowEvent::Destroyed => {
            let state = h.state::<Frames>();
            state.locked.lock().unwrap().remove(&l);
            state.growing.lock().unwrap().remove(&l);
            // Quitting closes every window; the frames come back on the next launch, so they stay saved.
            if !h.state::<Shared>().quitting.load(Ordering::Relaxed) {
                let _ = h.emit_to("main", "frame:gone", &l);
            }
        }
        _ => {}
    });
    snap_window(&app);
    Ok(Opened { label, rect, union, from })
}

/// Moves or sizes the calling frame, or the frame `label` names (the main window carrying a card out,
/// F03). The first size after a grow also ends the grow.
#[tauri::command]
pub fn frame_place(app: AppHandle, window: WebviewWindow, label: Option<String>, x: Option<f64>, y: Option<f64>, w: Option<f64>, h: Option<f64>) {
    let window = match label {
        Some(l) => match frame(&app, &l) {
            Some(f) => f,
            None => return,
        },
        None => window,
    };
    if !is_frame(window.label()) {
        return;
    }
    let grew = w.is_some() && app.state::<Frames>().growing.lock().unwrap().remove(window.label());
    if grew {
        let _ = window.set_shadow(true);
        let _ = window.set_ignore_cursor_events(app.state::<Frames>().locked.lock().unwrap().contains(window.label()));
        if let Ok(Some(m)) = window.current_monitor() {
            let a = area(&m).0;
            let _ = window.set_max_size(Some(LogicalSize::new(a.w * 0.8, a.h * 0.8)));
        }
    }
    let pos = x.zip(y);
    #[cfg(target_os = "macos")]
    if let Some((w, h)) = w.zip(h) {
        // One frame change, so nothing shows between moving and sizing; with no position the top
        // edge stays where it is (AppKit's own origin is the bottom-left).
        native(&window, move |ns| {
            use objc2_foundation::{NSPoint, NSRect, NSSize};
            let mtm = objc2::MainThreadMarker::new().expect("main thread");
            let Some(primary) = objc2_app_kit::NSScreen::screens(mtm).firstObject() else { return };
            let cur = ns.frame();
            let (left, top) = match pos {
                Some((x, y)) => (x, primary.frame().size.height - y),
                None => (cur.origin.x, cur.origin.y + cur.size.height),
            };
            ns.setFrame_display(NSRect::new(NSPoint::new(left, top - h), NSSize::new(w, h)), true);
            ns.invalidateShadow();
        });
        return;
    }
    if let Some((x, y)) = pos {
        let _ = window.set_position(LogicalPosition::new(x, y));
    }
    #[cfg(not(target_os = "macos"))]
    if let Some((w, h)) = w.zip(h) {
        let _ = window.set_size(LogicalSize::new(w, h));
    }
}

/// Click-through, and all Spaces unless pinned to its own, for one frame.
#[tauri::command]
pub fn frame_flags(app: AppHandle, label: String, locked: bool, pinned: bool) {
    let Some(w) = frame(&app, &label) else { return };
    let state = app.state::<Frames>();
    if !state.growing.lock().unwrap().contains(&label) {
        let _ = w.set_ignore_cursor_events(locked);
    }
    let _ = w.set_visible_on_all_workspaces(!pinned);
    // Setting the Spaces flag can drop FullScreenAuxiliary, so it goes back on, as in open_frame.
    #[cfg(target_os = "macos")]
    native(&w, |ns| ns.setCollectionBehavior(ns.collectionBehavior() | objc2_app_kit::NSWindowCollectionBehavior::FullScreenAuxiliary));
    let mut set = state.locked.lock().unwrap();
    if locked {
        set.insert(label);
    } else {
        set.remove(&label);
    }
}

/// Shows or hides one frame; `focus` brings it forward too (a row in the menu-bar popover). Without
/// it the frame comes up without taking the keyboard, so a card carried out of the window doesn't
/// take it from the drag, and a frame never takes it from the app you're in.
#[tauri::command]
pub fn frame_visible(app: AppHandle, label: String, on: bool, focus: bool) {
    let Some(w) = frame(&app, &label) else { return };
    let _ = match (on, focus) {
        (false, _) => w.hide(),
        (true, true) => w.show().and_then(|_| w.set_focus()),
        #[cfg(target_os = "macos")]
        (true, false) => {
            native(&w, |ns| ns.orderFrontRegardless());
            Ok(())
        }
        #[cfg(not(target_os = "macos"))]
        (true, false) => w.show(),
    };
}

/// Shows or hides every frame (None: hides them if any shows), and tells the main window.
#[tauri::command]
pub fn frames_visible(app: AppHandle, on: Option<bool>) {
    show_all(&app, on);
}

pub fn show_all(app: &AppHandle, on: Option<bool>) {
    let all: Vec<_> = frames(app).collect();
    let on = on.unwrap_or_else(|| !all.iter().any(|w| w.is_visible().unwrap_or(false)));
    for w in &all {
        let _ = if on { w.show() } else { w.hide() };
    }
    let _ = app.emit_to("main", "frames:hidden", !on);
}

/// Stash's main window went full screen: macOS doesn't carry the shown frames into its new Space.
/// After the Space animation, each shown, unpinned frame is shown and focused there (ordering it
/// front without the keyboard didn't move it), then the keyboard goes back to the main window.
/// Hidden ones ("Hide all", or one hidden alone) aren't ordered in, so they stay hidden.
#[cfg(target_os = "macos")]
pub fn front_on_fullscreen(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        // shortcut: a fixed wait for the full-screen animation; switch to windowDidEnterFullScreen if it proves short.
        std::thread::sleep(Duration::from_millis(900));
        let h = app.clone();
        let _ = app.run_on_main_thread(move || {
            // Only while Stash is still full screen and in front: never pull the keyboard from another app.
            let Some(main) = h.get_webview_window("main") else { return };
            if !main.is_fullscreen().unwrap_or(false) || !main.is_focused().unwrap_or(false) {
                return;
            }
            let mut moved = false;
            for w in frames(&h) {
                let Ok(p) = w.ns_window() else { continue };
                // SAFETY: Tauri hands back the live NSWindow of this window, and this runs on the main thread.
                let ns = unsafe { &*(p as *const objc2_app_kit::NSWindow) };
                // Unpinned frames are the ones on every Space (frame_flags).
                if ns.isVisible() && ns.collectionBehavior().contains(objc2_app_kit::NSWindowCollectionBehavior::CanJoinAllSpaces) {
                    let _ = w.show().and_then(|_| w.set_focus());
                    moved = true;
                }
            }
            if moved {
                let _ = main.set_focus();
            }
        });
    });
}

#[tauri::command]
pub fn close_frame(app: AppHandle, label: String) {
    if let Some(w) = frame(&app, &label) {
        let _ = w.destroy();
    }
}

#[derive(Serialize)]
pub struct SnapTargets {
    me: Rect,
    area: Rect,
    others: Vec<Rect>,
    /// The main window's content (inner) rect, when a frame could dock into it (docs/drag-to-dock.md).
    main: Option<Rect>,
}

/// At the start of a drag: where the frame is, its display's visible area, the other frames, and the
/// main window when it's there to dock into.
#[tauri::command]
pub fn snap_targets(app: AppHandle, window: WebviewWindow) -> Option<SnapTargets> {
    let me = rect_of(&window)?;
    let monitors = window.available_monitors().ok()?;
    let (cx, cy) = (me.x + me.w / 2.0, me.y + me.h / 2.0);
    let area = monitors.iter().map(|m| area(m).0).find(|a| a.contains(cx, cy)).or_else(|| window.current_monitor().ok().flatten().map(|m| area(&m).0))?;
    let others = frames(&app)
        .filter(|w| w.label() != window.label() && w.is_visible().unwrap_or(false))
        .filter_map(|w| rect_of(&w))
        .collect();
    Some(SnapTargets { me, area, others, main: dock_window(&app) })
}

/// The main window's inner rect in screen points, only while it's visible, not minimised, on this
/// Space and topmost at the panel column's centre (ignoring Stash's frames, the snap preview and the
/// popover). Without that check a frame carried over an app sitting on top of Stash would dock into
/// a window nobody can see. Window numbers need no Screen Recording permission.
#[cfg(target_os = "macos")]
fn dock_window(app: &AppHandle) -> Option<Rect> {
    use objc2_app_kit::NSWindow;
    use objc2_foundation::NSPoint;
    let main = app.get_webview_window("main")?;
    if !main.is_visible().unwrap_or(false) || main.is_minimized().unwrap_or(true) {
        return None;
    }
    // A sync command runs on the main thread; anywhere else AppKit can't be asked, so no dock.
    let mtm = objc2::MainThreadMarker::new()?;
    let s = main.scale_factor().ok()?;
    let p = main.inner_position().ok()?.to_logical::<f64>(s);
    let z = main.inner_size().ok()?.to_logical::<f64>(s);
    let win = Rect { x: p.x, y: p.y, w: z.width, h: z.height };
    let number = |w: &WebviewWindow| {
        // SAFETY: Tauri hands back the live NSWindow of this window, and this runs on the main thread.
        w.ns_window().ok().map(|p| unsafe { &*(p as *const NSWindow) }.windowNumber())
    };
    let ns = main.ns_window().ok()?;
    // SAFETY: as above, the main window's own live NSWindow, on the main thread.
    let ns = unsafe { &*(ns as *const NSWindow) };
    if !ns.isOnActiveSpace() {
        return None;
    }
    let ours: Vec<isize> = app.webview_windows().values().filter(|w| w.label() != "main").filter_map(number).collect();
    let primary = objc2_app_kit::NSScreen::screens(mtm).firstObject()?;
    // The column's centre (220pt in from the 440pt column's right edge, a little more for the
    // border), in AppKit's bottom-left coordinates as frame_place converts them.
    let at = NSPoint::new(win.right() - 223.0, primary.frame().size.height - (win.y + win.h / 2.0));
    let mut below = 0;
    for _ in 0..32 {
        let n = NSWindow::windowNumberAtPoint_belowWindowWithWindowNumber(at, below, mtm);
        if n == 0 || !ours.contains(&n) {
            return (n == ns.windowNumber()).then_some(win);
        }
        below = n;
    }
    None
}

#[cfg(not(target_os = "macos"))]
fn dock_window(_app: &AppHandle) -> Option<Rect> {
    None
}

/// The snap preview's own window: transparent, click-through, kept just under the frame being dragged.
fn snap_window(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(w) = app.get_webview_window("snap") {
        return Some(w);
    }
    let w = WebviewWindowBuilder::new(app, "snap", page_url())
        .title("Stash")
        .inner_size(200.0, 200.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .resizable(false)
        .visible(false)
        .build()
        .ok()?;
    let _ = w.set_ignore_cursor_events(true);
    Some(w)
}

/// Puts the preview where the dragged frame will land (its page fades it in), or takes it away.
#[tauri::command]
pub fn snap_preview(app: AppHandle, window: WebviewWindow, rect: Option<Rect>) {
    let Some(snap) = snap_window(&app) else { return };
    let gen = SNAP_GEN.fetch_add(1, Ordering::Relaxed) + 1;
    match rect {
        Some(r) => {
            // Size first: AppKit keeps a window's bottom edge while sizing it, which would move the top.
            let _ = snap.set_size(LogicalSize::new(r.w, r.h));
            let _ = snap.set_position(LogicalPosition::new(r.x, r.y));
            #[cfg(target_os = "macos")]
            {
                let dragged = window.clone();
                native(&snap, move |ns| {
                    use objc2_app_kit::NSWindowOrderingMode;
                    let below = dragged.ns_window().map(|p| unsafe { &*(p as *const objc2_app_kit::NSWindow) }.windowNumber()).unwrap_or(0);
                    ns.orderWindow_relativeTo(NSWindowOrderingMode::Below, below);
                });
            }
        }
        None => {
            // Out of the window list once its 120ms fade has played, unless a new drag took it.
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(160));
                if SNAP_GEN.load(Ordering::Relaxed) == gen {
                    let _ = snap.hide();
                }
            });
        }
    }
}

/// ⌃⌥⌘L: click-through on or off for the frame under the pointer.
pub fn lock_under_pointer(app: &AppHandle) {
    let Ok(p) = app.cursor_position() else { return };
    let hit = frames(app).filter(|w| w.is_visible().unwrap_or(false)).find(|w| physical(w).is_some_and(|r| r.contains(p.x, p.y)));
    let Some(w) = hit else { return };
    let label = w.label().to_string();
    let state = app.state::<Frames>();
    let locked = {
        let mut set = state.locked.lock().unwrap();
        let on = !set.contains(&label);
        if on { set.insert(label.clone()) } else { set.remove(&label) };
        on
    };
    let _ = w.set_ignore_cursor_events(locked);
    let _ = app.emit_to("main", "frame:locked", serde_json::json!({ "label": label, "locked": locked }));
}

/// ⌃⌥⌘U (and the popover's Unlock all, through the main window): click-through off for every frame,
/// so nobody is ever stuck behind a locked one.
pub fn unlock_all(app: &AppHandle) {
    let state = app.state::<Frames>();
    let labels: Vec<String> = state.locked.lock().unwrap().drain().collect();
    for l in labels {
        if let Some(w) = frame(app, &l) {
            if !state.growing.lock().unwrap().contains(&l) {
                let _ = w.set_ignore_cursor_events(false);
            }
        }
        let _ = app.emit_to("main", "frame:locked", serde_json::json!({ "label": l, "locked": false }));
    }
}

/// The lock badge (Frame.tsx .fr-lock: 22pt, 8pt in from the bottom right) with 4pt to spare, in the
/// physical pixels `physical` gives.
fn lock_badge(r: Rect, scale: f64) -> Rect {
    Rect { x: r.right() - 34.0 * scale, y: r.bottom() - 34.0 * scale, w: 30.0 * scale, h: 30.0 * scale }
}

fn physical(w: &WebviewWindow) -> Option<Rect> {
    let p = w.outer_position().ok()?;
    let z = w.outer_size().ok()?;
    Some(Rect { x: p.x as f64, y: p.y as f64, w: z.width as f64, h: z.height as f64 })
}

/// The pointer over the frames, polled at 30Hz while any shows. WebKit only reports hover in the key
/// window, and a frame floating over another app never is, so this tells each frame when the
/// pointer comes and goes (its hover tools). And a locked frame never takes a click: holding Control
/// over one for 300ms wakes it, so it takes clicks (its tools show) until the pointer leaves it.
/// Resting on its lock badge for 300ms wakes it too, with only the badge live, so a click there unlocks.
/// Reading the modifier state needs no Accessibility or Input Monitoring permission; a key monitor
/// would need both.
#[cfg(target_os = "macos")]
pub fn watch_control(app: AppHandle) {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceFlagsState(state: i32) -> u64;
    }
    const COMBINED_SESSION: i32 = 0;
    const CONTROL: u64 = 0x0004_0000;
    std::thread::spawn(move || {
        // The frame being woken, whether by its badge, and since when.
        let mut held: Option<(String, bool, Instant)> = None;
        let mut awake: Option<String> = None;
        let mut hover: Option<String> = None;
        loop {
            let shown: Vec<(String, Rect)> = frames(&app).filter(|w| w.is_visible().unwrap_or(false)).filter_map(|w| Some((w.label().to_string(), physical(&w)?))).collect();
            if shown.is_empty() && awake.is_none() {
                held = None;
                hover = None;
                std::thread::sleep(Duration::from_millis(250));
                continue;
            }
            std::thread::sleep(Duration::from_millis(33));
            let Ok(p) = app.cursor_position() else { continue };
            let under = shown.iter().find(|(_, r)| r.contains(p.x, p.y)).map(|(l, _)| l.clone());
            if under != hover {
                for (l, on) in [(hover.take(), false), (under.clone(), true)] {
                    if let Some(l) = l {
                        let _ = app.emit_to(l.as_str(), "frame:hover", serde_json::json!({ "label": l, "on": on }));
                    }
                }
                hover = under;
            }
            let locked: Vec<String> = app.state::<Frames>().locked.lock().unwrap().iter().cloned().collect();
            if locked.is_empty() && awake.is_none() {
                held = None;
                continue;
            }
            let inside = |l: &str| app.get_webview_window(l).filter(|w| w.is_visible().unwrap_or(false)).and_then(|w| physical(&w)).is_some_and(|r| r.contains(p.x, p.y));
            if let Some(l) = awake.clone() {
                if !inside(&l) {
                    if let Some(w) = app.get_webview_window(&l) {
                        if locked.contains(&l) {
                            let _ = w.set_ignore_cursor_events(true);
                        }
                        let _ = w.emit_to(l.as_str(), "frame:wake", serde_json::json!({ "label": l, "on": false }));
                    }
                    awake = None;
                }
            }
            // SAFETY: a plain CoreGraphics query with no pointers.
            let control = unsafe { CGEventSourceFlagsState(COMBINED_SESSION) } & CONTROL != 0;
            let on_badge = |l: &str| {
                app.get_webview_window(l)
                    .and_then(|w| Some(lock_badge(physical(&w)?, w.scale_factor().ok()?)))
                    .is_some_and(|r| r.contains(p.x, p.y))
            };
            let under = locked.iter().find(|l| awake.as_deref() != Some(l.as_str()) && inside(l)).cloned();
            let wake = under.and_then(|l| {
                if control {
                    Some((l, false))
                } else if on_badge(&l) {
                    Some((l, true))
                } else {
                    None
                }
            });
            match wake {
                Some((l, badge)) => match &held {
                    Some((h, b, since)) if *h == l && *b == badge => {
                        if since.elapsed() >= Duration::from_millis(300) {
                            if let Some(w) = app.get_webview_window(&l) {
                                let _ = w.set_ignore_cursor_events(false);
                                let _ = w.emit_to(l.as_str(), "frame:wake", serde_json::json!({ "label": l, "on": true, "badge": badge }));
                            }
                            awake = Some(l);
                            held = None;
                        }
                    }
                    _ => held = Some((l, badge, Instant::now())),
                },
                None => held = None,
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{place, Rect};

    #[test]
    fn places_new_frames() {
        let screen = Rect { x: 0.0, y: 25.0, w: 1440.0, h: 875.0 };
        let home = (screen, 0.0);
        // First frame ever: 32pt in from the right, 96pt from the top of the display.
        assert_eq!(place(None, 280.0, 400.0, &[screen], home, &[]), Rect { x: 1128.0, y: 96.0, w: 280.0, h: 400.0 });
        // The board's spot, kept while it's on a display.
        assert_eq!(place(Some((40.0, 60.0)), 280.0, 400.0, &[screen], home, &[]).x, 40.0);
        // A spot on a display that's gone: back to the default.
        assert_eq!(place(Some((3000.0, 60.0)), 280.0, 400.0, &[screen], home, &[]).x, 1128.0);
        // Spot taken: cascade 24pt down and right, past every frame there.
        let taken = [Rect { x: 40.0, y: 60.0, w: 280.0, h: 400.0 }, Rect { x: 64.0, y: 84.0, w: 280.0, h: 400.0 }];
        let r = place(Some((40.0, 60.0)), 280.0, 400.0, &[screen], home, &taken);
        assert_eq!((r.x, r.y), (88.0, 108.0));
    }
}
