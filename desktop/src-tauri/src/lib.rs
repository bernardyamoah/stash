// Stash for macOS: the Expo web build (app/dist) in a Tauri window, plus what a web page can't do:
// the menu-bar popover (D03), clipboard capture (D07/D16), new screenshots, a global hotkey,
// stash:// links, and a folder for images saved on this Mac. The library itself lives in the web
// view (expo-sqlite).
//
// expo-sqlite on web needs SharedArrayBuffer. WebKit only gives a page that when it is cross-origin
// isolated (COOP + COEP require-corp; it has no `credentialless`) and served over http(s): on
// tauri://localhost it stays undefined. So release builds serve app/dist from a fixed localhost
// port, and require-corp means remote images come through stash-media://localhost/r?u=… below.
// That port is a remote origin to Tauri, so every command here is granted to it by name in
// capabilities/default.json (build.rs lists them); without that, Tauri rejects them.
// Floating frames (frames.rs) are more web views on the same build, like the popover.
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::http::Response;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
#[cfg(target_os = "macos")]
use tauri::{utils::config::WindowEffectsConfig, window::{Effect, EffectState}, LogicalPosition, TitleBarStyle};
#[cfg(target_os = "macos")]
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, ShortcutState};

mod frames;
mod quiet;
mod update;
#[cfg(target_os = "macos")]
mod pasteboard;

const TRAY_W: f64 = 360.0;
const TRAY_H: f64 = 480.0;
const HOTKEY: &str = "alt+shift+space";
/// Show or hide every floating frame; click-through for the frame under the pointer (FRAMES.md).
/// ⌃⌥⌘, since ⇧⌥F is Format Document in VS Code and Cursor, and ⌃⌥ letters belong to window managers.
const FRAMES_KEY: &str = "ctrl+alt+super+KeyF";
const LOCK_KEY: &str = "ctrl+alt+super+KeyL";
/// Click-through off for every frame, so a locked frame can never trap you.
const UNLOCK_KEY: &str = "ctrl+alt+super+KeyU";
/// Fixed, so the library (stored per origin) is found again on the next launch.
const PORT: u16 = 14217;
/// What the page may load. Images and the library API come from anywhere, scripts only from the app.
const CSP: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; \
img-src 'self' data: blob: https: stash-media: http://stash-media.localhost; media-src 'self' blob: https: stash-media: http://stash-media.localhost; \
font-src 'self' data:; connect-src 'self' https: http: ipc: http://ipc.localhost stash-media: http://stash-media.localhost; \
worker-src 'self' blob:; frame-src https:; object-src 'none'; base-uri 'none'; form-action 'none'";

#[derive(Default)]
struct Shared {
    capture: AtomicBool,
    links_only: AtomicBool,
    /// A Stash window has focus. Copies made inside Stash (Copy link) aren't captured.
    focused: AtomicBool,
    /// stash:// links that arrived before the page could listen.
    pending_links: Mutex<Vec<String>>,
    /// The page has asked for pending_clips. Until then copies wait there: only the page knows
    /// whether capture is on, and it can't listen before its library is open.
    listening: AtomicBool,
    pending_clips: Mutex<Vec<Clip>>,
    /// Settings > Save new screenshots, and the folder being watched with when watching began.
    shots: AtomicBool,
    shots_dir: Mutex<Option<(PathBuf, SystemTime)>>,
    /// The app is quitting: frames closing now stay saved for the next launch.
    quitting: AtomicBool,
}

/// What every Stash web view loads; the window's label says which part it is.
fn page_url() -> WebviewUrl {
    if cfg!(dev) {
        WebviewUrl::App("index.html".into())
    } else {
        WebviewUrl::External(format!("http://localhost:{PORT}").parse().unwrap())
    }
}

#[derive(Clone, Serialize)]
struct Clip {
    text: Option<String>,
    /// The page the text was copied from, when the browser says (org.chromium.source-url).
    url: Option<String>,
    /// A stash-media:// URL for a copied image.
    image: Option<String>,
    w: Option<u32>,
    h: Option<u32>,
}

#[tauri::command]
fn set_capture(state: tauri::State<Shared>, on: bool, links_only: bool) {
    state.capture.store(on, Ordering::Relaxed);
    state.links_only.store(links_only, Ordering::Relaxed);
}

#[derive(Serialize)]
struct ShotFolder {
    path: String,
    /// Why the folder can't be read, for Settings.
    error: Option<String>,
}

/// Turns screenshot saving on or off; returns the folder and, if it can't be read, why. Async so
/// the macOS folder-access prompt the first read brings up doesn't hold the main thread.
#[tauri::command]
async fn set_screenshots(state: tauri::State<'_, Shared>, on: bool) -> Result<ShotFolder, String> {
    let dir = screenshot_dir();
    let path = match std::env::var_os("HOME").and_then(|h| dir.strip_prefix(h).ok().map(Path::to_path_buf)) {
        Some(rest) => format!("~/{}", rest.display()),
        None => dir.display().to_string(),
    };
    let error = if on {
        std::fs::read_dir(&dir).err().map(|e| match e.kind() {
            std::io::ErrorKind::PermissionDenied => format!("Stash can't open {path}. Allow it in System Settings > Privacy & Security > Files and Folders."),
            std::io::ErrorKind::NotFound => format!("{path} doesn't exist."),
            _ => format!("Stash can't open {path}: {e}"),
        })
    } else {
        None
    };
    let mut cur = state.shots_dir.lock().unwrap();
    // Already watching this folder: keep the start, so files from before it still don't count.
    let watching = state.shots.load(Ordering::Relaxed) && cur.as_ref().is_some_and(|(d, _)| *d == dir);
    if on && !watching {
        *cur = Some((dir, SystemTime::now()));
    }
    state.shots.store(on, Ordering::Relaxed);
    Ok(ShotFolder { path, error })
}

/// Where macOS saves screenshots (`defaults read com.apple.screencapture location`), else ~/Desktop.
/// A location whose folder is gone (one an uninstalled app left behind, like Dynamic Notch's
/// cache) falls back to ~/Desktop too, the macOS default, instead of a "doesn't exist" error.
fn screenshot_dir() -> PathBuf {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let set = std::process::Command::new("defaults")
        .args(["read", "com.apple.screencapture", "location"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty());
    set.map(|s| match s.strip_prefix('~') {
        Some(rest) if rest.is_empty() || rest.starts_with('/') => home.join(rest.trim_start_matches('/')),
        _ => PathBuf::from(s),
    })
    .filter(|p| p.is_dir())
    .unwrap_or_else(|| home.join("Desktop"))
}

const SHOT_EXTS: [&str; 9] = ["png", "jpg", "jpeg", "heic", "heif", "tiff", "tif", "gif", "webp"];

/// New image files in `dir`, oldest first: created at or after `since`, unchanged for a second,
/// not hidden (screencapture writes a hidden file, then renames it), and not in `seen` (path + mtime).
/// Matched on what the file is, not its name, so every locale's "Screenshot …" counts.
fn fresh_shots(dir: &Path, since: SystemTime, now: SystemTime, seen: &HashSet<(PathBuf, SystemTime)>) -> Vec<(PathBuf, SystemTime)> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut out: Vec<_> = entries
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let ext = name.rsplit_once('.')?.1.to_ascii_lowercase();
            if name.starts_with('.') || !SHOT_EXTS.contains(&ext.as_str()) {
                return None;
            }
            let meta = e.metadata().ok()?;
            let mtime = meta.modified().ok()?;
            let settled = now.duration_since(mtime).is_ok_and(|d| d >= Duration::from_secs(1));
            let key = (e.path(), mtime);
            (meta.is_file() && meta.created().unwrap_or(mtime) >= since && settled && !seen.contains(&key)).then_some(key)
        })
        .collect();
    out.sort_by_key(|(_, t)| *t);
    out
}

/// While screenshot saving is on, checks the folder every second. Each new image is copied into
/// the media folder and its stash-media:// URL sent to the page, which saves it as an Image.
fn watch_screenshots(app: AppHandle) {
    std::thread::spawn(move || {
        let mut seen = HashSet::new();
        loop {
            std::thread::sleep(Duration::from_secs(1));
            let state = app.state::<Shared>();
            if !state.shots.load(Ordering::Relaxed) {
                continue;
            }
            let Some((dir, since)) = state.shots_dir.lock().unwrap().clone() else { continue };
            for (path, mtime) in fresh_shots(&dir, since, SystemTime::now(), &seen) {
                let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("png").to_string();
                if let Ok(image) = std::fs::read(&path).map_err(|e| e.to_string()).and_then(|bytes| write_media(&app, &bytes, &ext)) {
                    let _ = app.emit_to("main", "screenshot", image);
                }
                seen.insert((path, mtime));
            }
        }
    });
}

#[tauri::command]
fn pending_links(state: tauri::State<Shared>) -> Vec<String> {
    std::mem::take(&mut *state.pending_links.lock().unwrap())
}

/// The page is listening for `clip` events: send it the copies made while it loaded, if capture is
/// on. Later copies go to it straight away.
#[tauri::command]
fn pending_clips(app: AppHandle, state: tauri::State<Shared>, on: bool, links_only: bool) {
    let mut pending = state.pending_clips.lock().unwrap();
    state.listening.store(true, Ordering::Relaxed);
    for clip in pending.drain(..) {
        if on && (!links_only || clip.text.as_deref().map_or(true, is_link)) {
            let _ = app.emit_to("main", "clip", clip);
        } else if let Some(name) = clip.image.as_deref().and_then(|u| u.strip_prefix("stash-media://localhost/")) {
            // Not kept, so the image read for it goes too.
            let _ = media_dir(&app).map(|dir| std::fs::remove_file(dir.join(name)));
        }
    }
}

#[tauri::command]
fn show_main(app: AppHandle) {
    show_main_window(&app);
}

#[tauri::command]
fn hide_tray(app: AppHandle) {
    if let Some(w) = app.get_webview_window("tray") {
        let _ = w.hide();
    }
}

/// Saves a dropped or pasted file into the media folder; returns its stash-media:// URL.
#[tauri::command]
fn save_media(app: AppHandle, request: tauri::ipc::Request) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file's bytes".into());
    };
    let ext = request.headers().get("x-ext").and_then(|v| v.to_str().ok()).unwrap_or("bin");
    write_media(&app, bytes, ext)
}

fn media_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("media");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn write_media(app: &AppHandle, bytes: &[u8], ext: &str) -> Result<String, String> {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let ext: String = ext.chars().filter(|c| c.is_ascii_alphanumeric()).take(5).collect::<String>().to_lowercase();
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let name = format!("{stamp:x}{:x}.{}", SEQ.fetch_add(1, Ordering::Relaxed), if ext.is_empty() { "bin" } else { &ext });
    std::fs::write(media_dir(app)?.join(&name), bytes).map_err(|e| e.to_string())?;
    // shortcut: the macOS form of a custom-scheme URL; Windows serves these as http://stash-media.localhost/.
    Ok(format!("stash-media://localhost/{name}"))
}

fn mime(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("") {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "heic" | "heif" => "image/heic",
        "tif" | "tiff" => "image/tiff",
        "svg" => "image/svg+xml",
        "mp4" => "video/mp4",
        "mov" => "video/quicktime",
        "webm" => "video/webm",
        _ => "application/octet-stream",
    }
}

/// stash-media://localhost/<name> serves a saved file; /r?u=<url> fetches a remote image for the
/// isolated page (previews and favicons send no Cross-Origin-Resource-Policy header of their own).
async fn media_response(app: &AppHandle, req: tauri::http::Request<Vec<u8>>) -> Response<Vec<u8>> {
    let not_found = || Response::builder().status(404).body(Vec::new()).unwrap();
    let ok = |kind: &str, bytes: Vec<u8>| {
        Response::builder()
            .header("Content-Type", kind)
            .header("Cross-Origin-Resource-Policy", "cross-origin")
            .header("Access-Control-Allow-Origin", "*")
            .header("Cache-Control", "max-age=604800")
            .body(bytes)
            .unwrap()
    };
    let path = req.uri().path().trim_start_matches('/');
    if path == "r" {
        let Some(url) = req.uri().query().and_then(|q| q.strip_prefix("u=")).map(percent_decode) else { return not_found() };
        if !(url.starts_with("https://") || url.starts_with("http://")) {
            return not_found();
        }
        let Ok(res) = tauri_plugin_http::reqwest::get(&url).await else { return not_found() };
        if !res.status().is_success() {
            return not_found();
        }
        let kind = res.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("image/*").to_string();
        // Images only: the proxy must not hand the page arbitrary documents.
        if !kind.starts_with("image/") {
            return not_found();
        }
        return match res.bytes().await {
            Ok(bytes) => ok(&kind, bytes.to_vec()),
            Err(_) => not_found(),
        };
    }
    // Only plain names inside the media folder.
    let safe = !path.is_empty() && path.chars().all(|c| c.is_ascii_alphanumeric() || c == '.') && !path.contains("..");
    match safe.then(|| media_dir(app).ok()).flatten().and_then(|dir| std::fs::read(dir.join(path)).ok()) {
        Some(bytes) => ok(mime(path), bytes),
        None => not_found(),
    }
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(v) = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(if b[i] == b'+' { b' ' } else { b[i] });
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Shows the popover under the menu-bar icon, or hides it. `animate` is false for the hotkey:
/// keyboard-initiated, so it appears at once (motion-spec 3.5).
fn toggle_tray(app: &AppHandle, anchor: Option<(f64, f64, f64)>, animate: bool) {
    let Some(w) = app.get_webview_window("tray") else { return };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        return;
    }
    let scale = w.scale_factor().unwrap_or(2.0);
    if let Some((x, bottom, icon_w)) = anchor {
        // Centred under the icon, 4pt below the bar.
        let left = x + icon_w / 2.0 - TRAY_W * scale / 2.0;
        let _ = w.set_position(PhysicalPosition::new(left, bottom + 4.0 * scale));
    } else if let Ok(Some(m)) = w.primary_monitor() {
        // From the hotkey there's no click to anchor to: top right, where the icon usually sits.
        let size = m.size();
        let _ = w.set_position(PhysicalPosition::new(size.width as f64 - (TRAY_W + 12.0) * scale, 30.0 * scale));
    }
    let _ = w.show();
    let _ = w.set_focus();
    let _ = w.emit("tray:shown", animate);
}

#[cfg(target_os = "macos")]
fn watch_clipboard(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = pasteboard::change_count();
        loop {
            std::thread::sleep(Duration::from_millis(500));
            let count = pasteboard::change_count();
            if count == last {
                continue;
            }
            last = count;
            let state = app.state::<Shared>();
            // Before the page listens, every copy waits for it (pending_clips), which applies capture's settings.
            let listening = state.listening.load(Ordering::Relaxed);
            if (listening && !state.capture.load(Ordering::Relaxed)) || state.focused.load(Ordering::Relaxed) || pasteboard::concealed() {
                continue;
            }
            if let Some(clip) = read_clip(&app, listening && state.links_only.load(Ordering::Relaxed)) {
                let mut pending = state.pending_clips.lock().unwrap();
                if state.listening.load(Ordering::Relaxed) {
                    drop(pending);
                    let _ = app.emit_to("main", "clip", clip);
                } else if pending.len() < 50 {
                    pending.push(clip); // bounded, for a page that never loads
                }
            }
        }
    });
}

fn is_link(text: &str) -> bool {
    text.starts_with("http") && !text.contains(char::is_whitespace)
}

#[cfg(target_os = "macos")]
fn read_clip(app: &AppHandle, links_only: bool) -> Option<Clip> {
    if let Ok(text) = app.clipboard().read_text() {
        let text = text.trim().to_string();
        if text.is_empty() {
            return None;
        }
        if links_only && !is_link(&text) {
            return None;
        }
        return Some(Clip { text: Some(text), url: pasteboard::source_url(), image: None, w: None, h: None });
    }
    let img = app.clipboard().read_image().ok()?;
    let (w, h) = (img.width(), img.height());
    let mut png_bytes = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut png_bytes, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.write_header().ok()?.write_image_data(img.rgba()).ok()?;
    }
    let image = write_media(app, &png_bytes, "png").ok()?;
    Some(Clip { text: None, url: pasteboard::source_url(), image: Some(image), w: Some(w), h: Some(h) })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    if !cfg!(dev) {
        builder = builder.plugin(
            tauri_plugin_localhost::Builder::new(PORT)
                .on_request(|_, res| {
                    res.add_header("Cross-Origin-Opener-Policy", "same-origin");
                    res.add_header("Cross-Origin-Embedder-Policy", "require-corp");
                    // Report-only until a full session on the Mac shows no violations in the web
                    // inspector; then rename the header to Content-Security-Policy to enforce it.
                    res.add_header("Content-Security-Policy-Report-Only", CSP);
                })
                .build(),
        );
    }
    let app = builder
        .manage(Shared::default())
        .manage(frames::Frames::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        // Shared boards: new saves, new people and invites (desktop/notify.ts).
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_shortcuts([HOTKEY])
                .expect("hotkey")
                .with_handler(|app, shortcut, event| {
                    if event.state != ShortcutState::Pressed {
                        return;
                    }
                    match shortcut.key {
                        Code::KeyF => frames::show_all(app, None),
                        Code::KeyL => frames::lock_under_pointer(app),
                        Code::KeyU => frames::unlock_all(app),
                        _ => toggle_tray(app, None, false),
                    }
                })
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol("stash-media", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move { responder.respond(media_response(&app, req).await) });
        })
        .invoke_handler(tauri::generate_handler![
            set_capture, set_screenshots, pending_links, pending_clips, show_main, hide_tray, save_media,
            frames::open_frame, frames::frame_place, frames::frame_flags, frames::frame_visible, frames::frames_visible,
            frames::close_frame, frames::snap_targets, frames::snap_preview, update::install_update,
            quiet::has_quiet, quiet::quiet_picture, quiet::send_to_quiet
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            quiet::clear_pictures();
            // Registered apart from the menu-bar hotkey: if another app holds one, Stash still starts.
            for key in [FRAMES_KEY, LOCK_KEY, UNLOCK_KEY] {
                let _ = app.global_shortcut().register(key);
            }
            // Hidden title bar with the traffic lights inset over the sidebar (brief B, window chrome).
            let main = WebviewWindowBuilder::new(app, "main", page_url())
                .title("Stash")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 600.0)
                .center();
            // macOS window chrome only; Windows keeps its standard title bar and an opaque window.
            #[cfg(target_os = "macos")]
            let main = main
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                // In the title band (Sidebar D), where the Codex app has them: centres 23pt in and down, level with the toggle.
                .traffic_light_position(LogicalPosition::new(16.0, 25.0))
                // The sidebar sits on the real macOS sidebar material; the page leaves that area clear.
                .transparent(true)
                .effects(WindowEffectsConfig { effects: vec![Effect::Sidebar], state: Some(EffectState::FollowsWindowActiveState), radius: None, color: None, interactive: false });
            let main = main
                // Clips and screenshots arrive while the window is closed to the menu bar; WebKit's
                // default suspends an inactive web view's tasks, and the library lives in this page.
                .background_throttling(BackgroundThrottlingPolicy::Disabled)
                // Files dragged in from Finder reach the page as ordinary drop events (D05).
                .disable_drag_drop_handler()
                .build()?;

            // The popover: its own small web view on the same build, told apart by its label.
            let tray_win = WebviewWindowBuilder::new(app, "tray", page_url())
                .title("Stash")
                .inner_size(TRAY_W, TRAY_H)
                .resizable(false)
                .decorations(false)
                .transparent(true)
                .shadow(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .visible(false)
                .build()?;
            let h = handle.clone();
            tray_win.on_window_event(move |e| {
                if let WindowEvent::Focused(on) = e {
                    h.state::<Shared>().focused.store(*on, Ordering::Relaxed);
                    if !on {
                        if let Some(w) = h.get_webview_window("tray") {
                            let _ = w.hide();
                        }
                    }
                }
            });

            {
                let h = handle.clone();
                #[cfg(target_os = "macos")]
                let full = AtomicBool::new(main.is_fullscreen().unwrap_or(false));
                main.on_window_event(move |e| match e {
                    // Closing hides the window; Stash keeps running in the menu bar for clipboard capture.
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        if let Some(w) = h.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    WindowEvent::Focused(on) => h.state::<Shared>().focused.store(*on, Ordering::Relaxed),
                    // Entering full screen leaves the frames behind on the old Space: bring them over.
                    #[cfg(target_os = "macos")]
                    WindowEvent::Resized(_) => {
                        let Some(w) = h.get_webview_window("main") else { return };
                        let now = w.is_fullscreen().unwrap_or(false);
                        if !full.swap(now, Ordering::Relaxed) && now {
                            frames::front_on_fullscreen(&h);
                        }
                    }
                    _ => {}
                });
            }

            let open = MenuItem::with_id(app, "open", "Open Stash", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Stash", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::with_id("stash")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .tooltip("Stash")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, rect, .. } = e {
                        let app = tray.app_handle();
                        let scale = app.get_webview_window("tray").and_then(|w| w.scale_factor().ok()).unwrap_or(2.0);
                        let pos = rect.position.to_physical::<f64>(scale);
                        let size = rect.size.to_physical::<f64>(scale);
                        toggle_tray(app, Some((pos.x, pos.y + size.height, size.width)), true);
                    }
                })
                .build(app)?;

            // stash://item/<id> (the extension's "Open in Stash") and stash://pair?u=…&c=… (D15).
            let h = handle.clone();
            app.deep_link().on_open_url(move |event| {
                let urls: Vec<String> = event.urls().iter().map(|u| u.to_string()).collect();
                h.state::<Shared>().pending_links.lock().unwrap().extend(urls.clone());
                show_main_window(&h);
                let _ = h.emit_to("main", "deep-link", urls);
            });
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                handle.state::<Shared>().pending_links.lock().unwrap().extend(urls.iter().map(|u| u.to_string()));
            }

            watch_screenshots(handle.clone());
            #[cfg(target_os = "macos")]
            frames::watch_control(handle.clone());
            #[cfg(target_os = "macos")]
            watch_clipboard(handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Stash");

    app.run(|_app, _event| {
        if let RunEvent::ExitRequested { .. } = _event {
            _app.state::<Shared>().quitting.store(true, Ordering::Relaxed);
        }
        // Clicking the Dock icon brings the hidden window back.
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen { .. } = _event {
            show_main_window(_app);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{fresh_shots, percent_decode};
    use std::collections::HashSet;
    use std::time::{Duration, SystemTime};

    #[test]
    fn finds_each_new_screenshot_once() {
        let dir = std::env::temp_dir().join(format!("stash-shots-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let png = |name: &str| {
            let file = std::fs::File::create(dir.join(name)).unwrap();
            let mut enc = png::Encoder::new(file, 1, 1);
            enc.set_color(png::ColorType::Rgba);
            enc.write_header().unwrap().write_image_data(&[43, 63, 255, 255]).unwrap();
        };
        png("Earlier.png");
        std::thread::sleep(Duration::from_millis(50));
        let since = SystemTime::now();
        png("Screenshot 2026-11-29 at 10.41.12.png");
        png("Bildschirmfoto 2026-11-29 um 10.41.13.png");
        png(".Screenshot 2026-11-29 at 10.41.14.png"); // screencapture's temp file
        std::fs::write(dir.join("notes.txt"), "not an image").unwrap();

        let later = SystemTime::now() + Duration::from_secs(2);
        let found = fresh_shots(&dir, since, later, &HashSet::new());
        let names: Vec<_> = found.iter().map(|(p, _)| p.file_name().unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(names.len(), 2, "{names:?}");
        assert!(names.contains(&"Screenshot 2026-11-29 at 10.41.12.png".into()));
        assert!(names.contains(&"Bildschirmfoto 2026-11-29 um 10.41.13.png".into()));
        // Still being written (changed under a second ago): wait.
        assert!(fresh_shots(&dir, since, SystemTime::now(), &HashSet::new()).is_empty());
        // Sent once: never again.
        let seen: HashSet<_> = found.into_iter().collect();
        assert!(fresh_shots(&dir, since, later, &seen).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn decodes_proxy_urls() {
        assert_eq!(percent_decode("https%3A%2F%2Fi.ytimg.com%2Fvi%2Fx%2Fhq.jpg%3Fa%3D1"), "https://i.ytimg.com/vi/x/hq.jpg?a=1");
        // A stray or broken escape stays as written instead of panicking.
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(percent_decode("%zz%4"), "%zz%4");
        assert_eq!(percent_decode("%E2%9C%93"), "\u{2713}");
    }
}
