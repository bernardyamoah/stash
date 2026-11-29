// Prevents an extra console window on Windows in release. Mac-only for now, kept for when Windows lands.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    stash_desktop_lib::run()
}
