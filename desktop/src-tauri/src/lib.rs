// Stash for macOS: the Expo web build (app/dist) in a Tauri window, plus what a web page can't do:
// the menu-bar popover (D03), clipboard capture (D07/D16), a global hotkey, stash:// links,
// and a folder for images saved on this Mac. The library itself lives in the web view (expo-sqlite).
//
// expo-sqlite on web needs SharedArrayBuffer. WebKit only gives a page that when it is cross-origin
// isolated (COOP + COEP require-corp; it has no `credentialless`) and served over http(s): on
// tauri://localhost it stays undefined. So release builds serve app/dist from a fixed localhost
// port, and require-corp means remote images come through stash-media://localhost/r?u=… below.
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::http::Response;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, Manager, PhysicalPosition, RunEvent, TitleBarStyle, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::ShortcutState;

#[cfg(target_os = "macos")]
mod pasteboard;

const TRAY_W: f64 = 360.0;
const TRAY_H: f64 = 480.0;
const HOTKEY: &str = "alt+shift+space";
/// Fixed, so the library (stored per origin) is found again on the next launch.
const PORT: u16 = 14217;

#[derive(Default)]
struct Shared {
    capture: AtomicBool,
    links_only: AtomicBool,
    /// A Stash window has focus. Copies made inside Stash (Copy link) aren't captured.
    focused: AtomicBool,
    /// stash:// links that arrived before the page could listen.
    pending_links: Mutex<Vec<String>>,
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

#[tauri::command]
fn pending_links(state: tauri::State<Shared>) -> Vec<String> {
    std::mem::take(&mut *state.pending_links.lock().unwrap())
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
            if !state.capture.load(Ordering::Relaxed) || state.focused.load(Ordering::Relaxed) || pasteboard::concealed() {
                continue;
            }
            if let Some(clip) = read_clip(&app, state.links_only.load(Ordering::Relaxed)) {
                let _ = app.emit_to("main", "clip", clip);
            }
        }
    });
}

#[cfg(target_os = "macos")]
fn read_clip(app: &AppHandle, links_only: bool) -> Option<Clip> {
    if let Ok(text) = app.clipboard().read_text() {
        let text = text.trim().to_string();
        if text.is_empty() {
            return None;
        }
        let is_link = text.starts_with("http") && !text.contains(char::is_whitespace);
        if links_only && !is_link {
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
                })
                .build(),
        );
    }
    let app = builder
        .manage(Shared::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_shortcuts([HOTKEY])
                .expect("hotkey")
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        toggle_tray(app, None, false);
                    }
                })
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol("stash-media", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move { responder.respond(media_response(&app, req).await) });
        })
        .invoke_handler(tauri::generate_handler![set_capture, pending_links, show_main, hide_tray, save_media])
        .setup(|app| {
            let handle = app.handle().clone();

            let url = || if cfg!(dev) {
                WebviewUrl::App("index.html".into())
            } else {
                WebviewUrl::External(format!("http://localhost:{PORT}").parse().unwrap())
            };
            // Hidden title bar with the traffic lights inset over the sidebar (brief B, window chrome).
            let main = WebviewWindowBuilder::new(app, "main", url())
                .title("Stash")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 600.0)
                .center()
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(LogicalPosition::new(18.0, 24.0))
                // Files dragged in from Finder reach the page as ordinary drop events (D05).
                .disable_drag_drop_handler()
                .build()?;

            // The popover: its own small web view on the same build, told apart by its label.
            let tray_win = WebviewWindowBuilder::new(app, "tray", url())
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
                main.on_window_event(move |e| match e {
                    // Closing hides the window; Stash keeps running in the menu bar for clipboard capture.
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        if let Some(w) = h.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    WindowEvent::Focused(on) => h.state::<Shared>().focused.store(*on, Ordering::Relaxed),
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

            #[cfg(target_os = "macos")]
            watch_clipboard(handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Stash");

    app.run(|app, event| {
        // Clicking the Dock icon brings the hidden window back.
        if let RunEvent::Reopen { .. } = event {
            show_main_window(app);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_proxy_urls() {
        assert_eq!(percent_decode("https%3A%2F%2Fi.ytimg.com%2Fvi%2Fx%2Fhq.jpg%3Fa%3D1"), "https://i.ytimg.com/vi/x/hq.jpg?a=1");
        // A stray or broken escape stays as written instead of panicking.
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(percent_decode("%zz%4"), "%zz%4");
        assert_eq!(percent_decode("%E2%9C%93"), "\u{2713}");
    }
}
