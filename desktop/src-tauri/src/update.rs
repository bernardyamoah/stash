// Install a newer release in place (stash.pen "Update variants · Mac", A · Settings row): download the
// dmg the page found on GitHub, check it against the release's SHA-256, copy its Stash.app over the
// running one and relaunch. A file Stash downloads itself carries no quarantine flag, so macOS doesn't
// ask for Open Anyway. Any failure leaves the installed app as it was; the page then opens the dmg.
use std::ffi::OsStr;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};

const DOWNLOADS: &str = "https://github.com/bernardyamoah/stash/releases/download/";

#[tauri::command]
pub async fn install_update(app: AppHandle, url: String, sha256: Option<String>) -> Result<(), String> {
    if !cfg!(target_os = "macos") {
        return Err("Updates install on macOS only".into());
    }
    if !url.starts_with(DOWNLOADS) || !url.ends_with(".dmg") {
        return Err("Not a Stash release".into());
    }
    let bundle = running_bundle().ok_or("Stash isn't running from Stash.app")?;
    let dir = std::env::temp_dir().join(format!("stash-update-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let result = install(&app, &url, sha256.as_deref(), &dir, &bundle).await;
    let _ = std::fs::remove_dir_all(&dir);
    result?;
    relaunch(&app, &bundle);
    Ok(())
}

async fn install(app: &AppHandle, url: &str, sha256: Option<&str>, dir: &Path, bundle: &Path) -> Result<(), String> {
    let dmg = dir.join("Stash.dmg");
    download(app, url, &dmg).await?;
    if let Some(want) = sha256 {
        let out = run("/usr/bin/shasum", &[OsStr::new("-a"), OsStr::new("256"), dmg.as_os_str()])?;
        if out.split_whitespace().next() != Some(want) {
            return Err("The download didn't match the release".into());
        }
    }
    let mnt = dir.join("mnt");
    run("/usr/bin/hdiutil", &[OsStr::new("attach"), OsStr::new("-nobrowse"), OsStr::new("-readonly"), OsStr::new("-noautoopen"), OsStr::new("-mountpoint"), mnt.as_os_str(), dmg.as_os_str()])?;
    let swapped = swap(&mnt.join("Stash.app"), bundle);
    let _ = run("/usr/bin/hdiutil", &[OsStr::new("detach"), mnt.as_os_str(), OsStr::new("-force")]);
    swapped
}

/// Streams to disk, telling the main window (done, total) bytes about ten times a second.
async fn download(app: &AppHandle, url: &str, to: &Path) -> Result<(), String> {
    let mut res = tauri_plugin_http::reqwest::get(url)
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| "Couldn't download the update".to_string())?;
    let total = res.content_length().unwrap_or(0);
    let mut file = std::fs::File::create(to).map_err(|e| e.to_string())?;
    let (mut done, mut last) = (0u64, Instant::now());
    while let Some(chunk) = res.chunk().await.map_err(|_| "The download stopped".to_string())? {
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        done += chunk.len() as u64;
        if last.elapsed() > Duration::from_millis(100) {
            last = Instant::now();
            let _ = app.emit_to("main", "update-progress", (done, total));
        }
    }
    let _ = app.emit_to("main", "update-progress", (done, total.max(done)));
    Ok(())
}

/// Copies the new app beside the old one first, so a failed copy never touches the installed app.
fn swap(new_app: &Path, bundle: &Path) -> Result<(), String> {
    if !new_app.join("Contents/MacOS").is_dir() {
        return Err("The download has no Stash.app".into());
    }
    let parent = bundle.parent().ok_or("Stash.app has no folder")?;
    let staged = parent.join(".Stash-update.app");
    let old = parent.join(".Stash-old.app");
    let _ = std::fs::remove_dir_all(&staged);
    let _ = std::fs::remove_dir_all(&old);
    run("/usr/bin/ditto", &[new_app.as_os_str(), staged.as_os_str()]).map_err(|e| format!("Couldn't copy Stash.app: {e}"))?;
    if let Err(e) = std::fs::rename(bundle, &old) {
        let _ = std::fs::remove_dir_all(&staged);
        return Err(format!("Couldn't replace Stash.app: {e}"));
    }
    if let Err(e) = std::fs::rename(&staged, bundle) {
        let _ = std::fs::rename(&old, bundle);
        let _ = std::fs::remove_dir_all(&staged);
        return Err(format!("Couldn't replace Stash.app: {e}"));
    }
    let _ = std::fs::remove_dir_all(&old);
    Ok(())
}

/// Stash.app, from …/Stash.app/Contents/MacOS/stash-desktop. None in a dev build.
fn running_bundle() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let app = exe.parent()?.parent()?.parent()?.to_path_buf();
    (app.extension()? == "app").then_some(app)
}

/// Opens the new app once this process is gone: both serve the library on the same localhost port.
fn relaunch(app: &AppHandle, bundle: &Path) {
    let wait = format!("while kill -0 {} 2>/dev/null; do sleep 0.2; done; open \"$0\"", std::process::id());
    let _ = Command::new("/bin/sh").arg("-c").arg(wait).arg(bundle).spawn();
    app.exit(0);
}

fn run(cmd: &str, args: &[&OsStr]) -> Result<String, String> {
    let out = Command::new(cmd).args(args).output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}
