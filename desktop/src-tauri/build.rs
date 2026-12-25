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
        // Floating frames (frames.rs)
        "open_frame",
        "frame_place",
        "frame_flags",
        "frame_visible",
        "frames_visible",
        "close_frame",
        "snap_targets",
        "snap_preview",
        // Update (update.rs)
        "install_update",
        // Send to Quiet (quiet.rs)
        "has_quiet",
        "quiet_picture",
        "send_to_quiet",
    ])))
    .expect("failed to run tauri-build")
}
