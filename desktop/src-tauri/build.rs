fn main() {
    // The page is served from http://localhost (a remote origin to Tauri), which may only call
    // commands a capability allows by name, so each one gets an allow-* permission here.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
        "set_capture",
        "set_screenshots",
        "pending_links",
        "pending_clips",
        "show_main",
        "hide_tray",
        "save_media",
    ])))
    .expect("failed to run tauri-build")
}
