// "Send to Quiet" in a board's menu (app/src/desktop/quiet.ts): the page hands over the board's pictures,
// then its Markdown, and the `quiet` command writes them as a new note in Quiet's Stash folder.
// Errors are finished sentences for the toast: no paths, and nothing of what `quiet` printed.
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde_json::Value;

const FOLDER: &str = "Stash";
/// The only kinds and sizes `quiet` copies into a note; it leaves any other as a link to the temp file.
const PICTURES: [&str; 5] = ["png", "jpg", "jpeg", "gif", "webp"];
const MAX_PICTURE: usize = 32 << 20;
/// A `quiet` that hangs is stopped, so the next send can start.
const LIMIT: Duration = Duration::from_secs(60);
const FAILED: &str = "Couldn't send to Quiet. Open Quiet, then try again.";
const NO_FOLDER: &str = "Couldn't find a folder in Quiet. Open Quiet, add one, then try again.";
const NOT_FOUND: &str = "Couldn't find Quiet. Install it, then try again.";

/// An app opened from Finder has no shell PATH, so the places Quiet installs to are named.
fn find_quiet() -> Option<PathBuf> {
    if !cfg!(target_os = "macos") {
        return None;
    }
    let home = PathBuf::from(std::env::var_os("HOME")?);
    let app = "Applications/Quiet.app/Contents/MacOS/quiet";
    [home.join(".local/bin/quiet"), Path::new("/").join(app), home.join(app)].into_iter().find(|p| p.is_file())
}

/// Inside the user's own temp folder, which macOS keeps private to them.
fn picture_dir() -> PathBuf {
    std::env::temp_dir().join("stash-quiet")
}

/// At launch: pictures left by a Stash that quit while sending.
pub fn clear_pictures() {
    let _ = std::fs::remove_dir_all(picture_dir());
}

#[tauri::command]
pub fn has_quiet() -> bool {
    find_quiet().is_some()
}

/// Keeps one picture until send_to_quiet; returns its path for the Markdown.
#[tauri::command]
pub async fn quiet_picture(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the picture's bytes".into());
    };
    let ext = request.headers().get("x-ext").and_then(|v| v.to_str().ok()).unwrap_or("");
    write_picture(&picture_dir(), bytes, ext).ok_or_else(|| "Couldn't copy the picture".into())
}

fn write_picture(dir: &Path, bytes: &[u8], ext: &str) -> Option<String> {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    if bytes.is_empty() || bytes.len() > MAX_PICTURE || !PICTURES.contains(&ext) {
        return None;
    }
    std::fs::create_dir_all(dir).ok()?;
    let path = dir.canonicalize().ok()?.join(format!("{}.{ext}", SEQ.fetch_add(1, Ordering::Relaxed)));
    std::fs::write(&path, bytes).ok()?;
    path.to_str().map(String::from)
}

#[tauri::command]
pub async fn send_to_quiet(title: String, markdown: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let sent = find_quiet().ok_or(NOT_FOUND).and_then(|bin| {
            let note = send(&bin, None, &picture_dir(), &title, &markdown)?;
            // Apart from `new --open`, so a note that is saved but doesn't open still counts as sent.
            let open = Command::new(&bin).args(["open", "--", &note]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
            if let Ok(mut child) = open {
                std::thread::spawn(move || child.wait());
            }
            Ok(())
        });
        clear_pictures();
        sent.map_err(String::from)
    })
    .await
    .unwrap_or_else(|_| Err(FAILED.into()))
}

/// Writes the note and returns its path in Quiet. `library`: a folder on its own, for the tests.
fn send(bin: &Path, library: Option<&Path>, dir: &Path, title: &str, markdown: &str) -> Result<String, &'static str> {
    let top = match library {
        Some(_) => None,
        None => Some(quiet(bin, None, &["ls", "--json"], "").and_then(|l| top_folder(&l)).ok_or(NO_FOLDER)?),
    };
    let find = || {
        let mut args = vec!["ls", "--json"];
        args.extend(top.as_deref().map(|t| ["--", t]).into_iter().flatten());
        quiet(bin, library, &args, "").map(|l| stash_folder(&l)).ok_or(FAILED)
    };
    let folder = match find()? {
        Some(f) => f,
        // Only when it's missing: a second mkdir would make "Stash (2)".
        None => {
            let mut args = vec!["mkdir", FOLDER, "--json"];
            args.extend(top.as_deref().map(|t| ["--in", t]).into_iter().flatten());
            quiet(bin, library, &args, "").ok_or(FAILED)?;
            find()?.ok_or(FAILED)?
        }
    };
    let title: String = title.split(|c: char| c.is_whitespace() || c.is_control()).filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ");
    let title = if title.is_empty() { "Untitled board" } else { &title };
    // After `--`, a title starting with "-" isn't read as an option.
    let new = |dry: &[&str]| quiet(bin, library, &[&["new", "--in", &folder, "--md", "-", "--json"], dry, &["--", title]].concat(), markdown).ok_or(FAILED);
    // A dry run first: the note must take in every picture it names, and only ones quiet_picture wrote.
    if !takes_pictures(&new(&["--dry-run"])?, dir, markdown) {
        return Err(FAILED);
    }
    // The note's own "path" leaves out the " (2)" of a second one; its change has it.
    let made = new(&[])?;
    let created = made["changes"].as_array().and_then(|c| c.iter().find(|c| c["action"] == "created"));
    created.and_then(|c| c["path"].as_str()).map(String::from).ok_or(FAILED)
}

/// Quiet's default top folder, else the first it can open.
fn top_folder(list: &Value) -> Option<String> {
    let open: Vec<_> = list.as_array()?.iter().filter(|f| f["available"] == true).collect();
    open.iter().find(|f| f["default"] == true).or(open.first())?["arg"].as_str().map(String::from)
}

fn stash_folder(list: &Value) -> Option<String> {
    let is = |f: &&Value| f["kind"] == "folder" && f["title"].as_str().is_some_and(|t| t.eq_ignore_ascii_case(FOLDER));
    list.as_array()?.iter().find(is)?["arg"].as_str().map(String::from)
}

fn takes_pictures(made: &Value, dir: &Path, markdown: &str) -> bool {
    // As write_picture spells it, also when the folder itself is gone.
    let Some(dir) = dir.parent().and_then(|p| p.canonicalize().ok()).zip(dir.file_name()).map(|(p, name)| p.join(name)) else { return false };
    let Some(changes) = made["changes"].as_array() else { return false };
    let taken: Vec<_> = changes.iter().filter_map(|c| c["source"].as_str()).map(Path::new).collect();
    let start = format!("![](<{}/", dir.display());
    let mut named = markdown.split(&start).skip(1).filter_map(|rest| rest.split('>').next());
    taken.iter().all(|s| s.parent() == Some(&dir)) && named.all(|name| taken.contains(&dir.join(name).as_path()))
}

/// Runs `quiet` and reads its JSON; None if it failed.
fn quiet(bin: &Path, library: Option<&Path>, args: &[&str], input: &str) -> Option<Value> {
    serde_json::from_slice(&run(bin, library, args, input, LIMIT)?).ok()
}

fn run(bin: &Path, library: Option<&Path>, args: &[&str], input: &str, limit: Duration) -> Option<Vec<u8>> {
    let end = Instant::now() + limit;
    let mut cmd = Command::new(bin);
    if let Some(l) = library {
        cmd.arg("--library").arg(l);
    }
    let mut child = cmd.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let (mut stdin, mut stdout) = (child.stdin.take()?, child.stdout.take()?);
    // Written beside the read: with both pipes full, each side would wait for the other.
    let input = input.to_owned();
    std::thread::spawn(move || stdin.write_all(input.as_bytes()));
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut out = Vec::new();
        let _ = tx.send(stdout.read_to_end(&mut out).map(|_| out));
    });
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < end => std::thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    };
    let out = rx.recv_timeout(end.saturating_duration_since(Instant::now())).ok()?.ok()?;
    status.success().then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn picks_the_folder() {
        let f = |arg: &str, available: bool, default: bool| json!({ "arg": arg, "available": available, "default": default });
        assert_eq!(top_folder(&json!([f("A", true, false), f("B", true, true)])).as_deref(), Some("B"));
        assert_eq!(top_folder(&json!([f("A", false, true), f("B", true, false)])).as_deref(), Some("B"));
        assert_eq!(top_folder(&json!([f("A", false, true)])), None);
        let list = json!([{ "arg": "Stash", "title": "Stash", "kind": "doc" }, { "arg": "X/Stash", "title": "Stash", "kind": "folder" }]);
        assert_eq!(stash_folder(&list).as_deref(), Some("X/Stash"));
    }

    /// The whole send against a throwaway library. Needs Quiet installed; passes without checking where it isn't.
    #[test]
    fn sends_a_note() {
        let Some(bin) = find_quiet() else { return };
        let root = std::env::temp_dir().join(format!("stash-quiet-test-{}", std::process::id()));
        let (lib, dir) = (root.join("lib"), root.join("pictures"));
        std::fs::create_dir_all(lib.join(".quiet")).unwrap();
        let secret = root.join("secret.png");
        std::fs::write(&secret, "secret").unwrap();
        assert_eq!(write_picture(&dir, b"x", "svg"), None);
        let picture = write_picture(&dir, b"picture", "png").unwrap();

        // Far more than a pipe holds, both ways.
        let md = format!("![](<{picture}>)\n\n{}", "A line of text.\n\n".repeat(20_000));
        let first = send(&bin, Some(&lib), &dir, "-Ideas", &md).unwrap();
        assert_eq!(first, "Stash/-Ideas.xml");
        let before = std::fs::read(lib.join(&first)).unwrap();
        let second = send(&bin, Some(&lib), &dir, "-Ideas", "Again").unwrap();
        assert_eq!(second, "Stash/-Ideas (2).xml");
        assert_eq!(std::fs::read(lib.join(&first)).unwrap(), before);
        assert_eq!(send(&bin, Some(&lib), &dir, " \n", "x").unwrap(), "Stash/Untitled board.xml");
        assert!(!lib.join("Stash (2)").exists());
        assert_eq!(std::fs::read_dir(lib.join("Stash/-Ideas.assets")).unwrap().count(), 1);

        // A picture that quiet_picture didn't write stops the send before anything is made.
        assert_eq!(send(&bin, Some(&lib), &dir, "Bad", &format!("![](<{}>)", secret.display())), Err(FAILED));
        // So does one that has gone missing, alone or beside one that's there.
        let gone = write_picture(&dir, b"gone", "png").unwrap();
        std::fs::remove_file(&gone).unwrap();
        assert_eq!(send(&bin, Some(&lib), &dir, "Bad", &format!("![](<{picture}>)\n\n![](<{gone}>)")), Err(FAILED));
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(send(&bin, Some(&lib), &dir, "Bad", &format!("![](<{gone}>)")), Err(FAILED));
        assert!(!lib.join("Stash/Bad.xml").exists());
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn stops_a_quiet_that_hangs() {
        let sh = |script: &str, limit| run(Path::new("/bin/sh"), None, &["-c", script], "", Duration::from_millis(limit));
        let start = Instant::now();
        assert_eq!(sh("sleep 20; echo late", 200), None);
        assert!(start.elapsed() < Duration::from_secs(5));
        assert_eq!(sh("echo hi", 5000).as_deref(), Some(&b"hi\n"[..]));
        assert_eq!(sh("echo hi; exit 1", 5000), None);
    }
}
