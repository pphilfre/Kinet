#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Seek, SeekFrom, Write},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn root(app: &AppHandle) -> Result<PathBuf> {
    app.path().app_local_data_dir().map_err(err)
}
fn folder(app: &AppHandle, name: &str) -> Result<PathBuf> {
    let p = root(app)?.join(name);
    fs::create_dir_all(&p).map_err(err)?;
    Ok(p)
}
fn validate(id: &str) -> Result<()> {
    if uuid::Uuid::parse_str(id)
        .map(|u| u.to_string() == id)
        .unwrap_or(false)
    {
        Ok(())
    } else {
        Err("Invalid identifier".into())
    }
}
#[tauri::command]
fn library(app: AppHandle) -> Result<Value> {
    let mut projects = json!({});
    for entry in fs::read_dir(folder(&app, "Projects")?).map_err(err)? {
        let p = entry.map_err(err)?.path();
        if p.extension().and_then(|s| s.to_str()) == Some("json") {
            let id = p.file_stem().unwrap().to_string_lossy();
            projects[id.as_ref()] = serde_json::from_slice(&fs::read(&p).map_err(err)?)
                .map_err(|e| format!("{}: {e}", p.display()))?;
        }
    }
    folder(&app, "Renders")?;
    Ok(json!({"root":root(&app)?,"projects":projects}))
}
#[tauri::command]
fn store_project(app: AppHandle, id: String, data: String) -> Result<()> {
    if ![
        "demo", "orbit", "fourier", "fields", "euler", "arc", "complex",
    ]
    .contains(&id.as_str())
    {
        validate(&id)?;
    }
    let path = folder(&app, "Projects")?.join(format!("{id}.json"));
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, data).map_err(err)?;
    fs::rename(tmp, path).map_err(err)
}
#[tauri::command]
fn show_workspace(app: AppHandle) -> Result<()> {
    Command::new("explorer.exe")
        .arg(root(&app)?)
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
async fn save_as(
    app: AppHandle,
    name: String,
    id: Option<String>,
    bytes: Option<Vec<u8>>,
) -> Result<()> {
    let video = id.is_some();
    let ext = if video {
        "mp4"
    } else if bytes.as_ref().is_some_and(|b| b.starts_with(b"\x89PNG")) {
        "png"
    } else {
        "zip"
    };
    let safe: String = name
        .chars()
        .filter(|c| c.is_alphanumeric() || " -_".contains(*c))
        .collect();
    if let Some(path) = rfd::AsyncFileDialog::new()
        .add_filter(ext, &[ext])
        .set_file_name(format!("{safe}.{ext}"))
        .save_file()
        .await
    {
        if let Some(key) = id {
            let source = if key == "demo" {
                app.path().resource_dir().map_err(err)?.join("example.mp4")
            } else {
                validate(&key)?;
                folder(&app, "Renders")?.join(key).join("video.mp4")
            };
            if path.path() != source {
                fs::copy(source, path.path()).map_err(err)?;
            }
        } else {
            fs::write(path.path(), bytes.ok_or("Missing archive")?).map_err(err)?;
        }
    }
    Ok(())
}
#[tauri::command]
async fn inspect_scene(
    app: AppHandle,
    source: String,
    selected: String,
    modules: Option<Value>,
) -> Result<Value> {
    let resources = app.path().resource_dir().map_err(err)?;
    let mut child = Command::new(resources.join("runtime/python.exe"))
        .args(["-B", "-X", "utf8"])
        .arg(resources.join("runner/inspect_scene.py"))
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(err)?;
    child
        .stdin
        .take()
        .unwrap()
        .write_all(
            json!({"source":source,"selected":selected,"modules":modules})
                .to_string()
                .as_bytes(),
        )
        .map_err(err)?;
    let result = child.wait_with_output().map_err(err)?;
    serde_json::from_slice(&result.stdout).map_err(err)
}
#[tauri::command]
async fn choose_update(app: AppHandle) -> Result<()> {
    if JOB.lock().unwrap().is_some() {
        return Err("Finish rendering first.".into());
    }
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Select a Kinet update installer")
        .add_filter("Kinet setup", &["exe"])
        .pick_file()
        .await
    else {
        return Ok(());
    };
    let name = file.file_name().to_lowercase();
    if !name.starts_with("kinet") || !name.contains("setup") || !name.ends_with(".exe") {
        return Err("Select a Kinet setup EXE.".into());
    }
    let answer = rfd::AsyncMessageDialog::new()
        .set_title("Install Kinet update?")
        .set_description(format!(
            "This will close Kinet and run {}. Only continue if you trust the installer.",
            file.path().display()
        ))
        .set_buttons(rfd::MessageButtons::YesNo)
        .show()
        .await;
    if answer == rfd::MessageDialogResult::Yes {
        Command::new(file.path()).spawn().map_err(err)?;
        app.exit(0);
    }
    Ok(())
}
#[tauri::command]
fn keep_clip(app: AppHandle, id: String) -> Result<()> {
    let mark = folder(&app, "Renders")?
        .join(key_checked(&id)?)
        .join(".kinet-preview");
    if mark.exists() {
        fs::remove_file(mark).map_err(err)?
    }
    Ok(())
}
// Only directories explicitly tagged by this version as temporary are eligible.
fn clean_previews(dir: &std::path::Path) {
    let Some(parent) = dir.parent() else { return };
    let Ok(files) = fs::read_dir(parent) else {
        return;
    };
    for entry in files.flatten() {
        let p = entry.path();
        if p != dir
            && validate(&entry.file_name().to_string_lossy()).is_ok()
            && entry.file_type().is_ok_and(|t| t.is_dir())
            && fs::read_to_string(p.join(".kinet-preview")).ok().as_deref()
                == entry.file_name().to_str()
        {
            let _ = fs::remove_dir_all(p);
        }
    }
}
static JOB: Mutex<Option<(String, u32)>> = Mutex::new(None);
fn cancel(key: Option<&str>) {
    let job = JOB.lock().unwrap();
    if let Some((id, pid)) = job.as_ref() {
        if key.is_none() || key == Some(id.as_str()) {
            let _ = Command::new("taskkill.exe")
                .args(["/PID", &pid.to_string(), "/T", "/F"])
                .creation_flags(0x08000000)
                .status();
        }
    }
}
#[tauri::command]
async fn choose_python() -> Option<String> {
    rfd::AsyncFileDialog::new()
        .add_filter("Python", &["exe"])
        .pick_file()
        .await
        .map(|f| f.path().display().to_string())
}
fn interpreter(value: &str) -> Result<PathBuf> {
    let path = PathBuf::from(value);
    if !path.is_absolute()
        || !path.is_file()
        || !path
            .file_name()
            .unwrap_or_default()
            .eq_ignore_ascii_case("python.exe")
    {
        return Err("Choose a local python.exe".into());
    }
    Ok(path)
}
#[tauri::command]
async fn manage_plugins(
    app: AppHandle,
    python: String,
    action: String,
    name: String,
) -> Result<String> {
    let resources = app.path().resource_dir().map_err(err)?;
    let gx = python == "gx";
    let bundled = gx || python.is_empty() || action == "catalogue";
    if bundled
        && !matches!(
            action.as_str(),
            "inventory" | "catalogue" | "download" | "remove" | "enable" | "disable"
        )
    {
        return Err("Choose a writable CE environment first.".into());
    }
    let mut cmd = Command::new(if gx {
        resources.join("gx/python.exe")
    } else if bundled {
        resources.join("runtime/python.exe")
    } else {
        interpreter(&python)?
    });
    cmd.creation_flags(0x08000000).args(["-I", "-X", "utf8"]);
    match action.as_str() {
        _ if bundled => {
            cmd.arg(resources.join("runner/plugins.py"))
                .arg(&action)
                .arg(folder(&app, if gx { "GXPlugins" } else { "Plugins" })?)
                .arg(&name);
        }
        "inventory" | "catalogue" => {
            cmd.arg(resources.join("runner/plugins.py")).arg(&action);
        }
        "check" => {
            cmd.args(["-m", "pip", "check"]);
        }
        "download" => {
            let Some((package, version)) = name.split_once("==") else {
                return Err("Expected a pinned package".into());
            };
            if package.is_empty()
                || version.is_empty()
                || package.starts_with('-')
                || !package
                    .chars()
                    .chain(version.chars())
                    .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
            {
                return Err("Invalid package or version".into());
            }
            cmd.args([
                "-m",
                "pip",
                "--isolated",
                "install",
                "--no-input",
                "--index-url",
                "https://pypi.org/simple",
                "--only-binary=:all:",
                &name,
            ]);
        }
        "install" => {
            let Some(wheel) = rfd::AsyncFileDialog::new()
                .add_filter("Trusted Python wheel", &["whl"])
                .pick_file()
                .await
            else {
                return Ok("Cancelled".into());
            };
            if wheel.path().extension().and_then(|v| v.to_str()) != Some("whl") {
                return Err("Select a wheel".into());
            }
            cmd.args([
                "-m",
                "pip",
                "--isolated",
                "install",
                "--no-input",
                "--only-binary=:all:",
            ])
            .arg(wheel.path());
        }
        "remove"
            if !name.is_empty()
                && !name.starts_with('-')
                && name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)) =>
        {
            cmd.args(["-m", "pip", "uninstall", "-y", &name]);
        }
        _ => return Err("Invalid package action or distribution name".into()),
    }
    let out = tauri::async_runtime::spawn_blocking(move || cmd.output())
        .await
        .map_err(err)?
        .map_err(err)?;
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    if !out.status.success() {
        return Err(format!(
            "{} {}",
            stdout,
            String::from_utf8_lossy(&out.stderr)
        ));
    }
    Ok(stdout)
}

#[tauri::command]
fn render(app: AppHandle, request: Value) -> Result<Value> {
    if let Some(key) = request["cancel"].as_str() {
        cancel(Some(key));
        let _ = fs::write(
            folder(&app, "Renders")?
                .join(key_checked(key)?)
                .join("cancelled"),
            "",
        );
        return Ok(json!({}));
    }
    let key = request["requestId"]
        .as_str()
        .ok_or("Missing job")?
        .to_owned();
    validate(&key)?;
    let mut active = JOB.lock().unwrap();
    if active.is_some() {
        return Err("Another render is in progress.".into());
    }
    let dir = folder(&app, "Renders")?.join(&key);
    fs::create_dir(&dir).map_err(err)?;
    let resources = app.path().resource_dir().map_err(err)?;
    if request["temporary"].as_bool() == Some(true) {
        fs::write(dir.join(".kinet-preview"), &key).map_err(err)?;
    }
    let log = fs::File::create(dir.join("render.log")).map_err(err)?;
    let python = if request["clips"].is_null() && request["engine"] != "ce" {
        "gx/python.exe"
    } else {
        "runtime/python.exe"
    };
    let exe = match request["cePython"].as_str() {
        Some(path) if request["engine"] == "ce" && request["clips"].is_null() => interpreter(path)?,
        _ => resources.join(python),
    };
    let mut command = Command::new(exe);
    command.env_remove("KINET_PLUGIN_DIR");
    let gx = request["engine"] != "ce";
    if request["clips"].is_null() && (gx || request["cePython"].as_str().is_none()) {
        command.env(
            "KINET_PLUGIN_DIR",
            folder(&app, if gx { "GXPlugins" } else { "Plugins" })?,
        );
    }
    let mut child = command
        .args(["-B", "-u", "-X", "utf8", "-W", "ignore::SyntaxWarning"])
        .arg(resources.join("runner/render.py"))
        .current_dir(&dir)
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(log.try_clone().map_err(err)?)
        .stderr(log)
        .spawn()
        .map_err(err)?;
    *active = Some((key.clone(), child.id()));
    std::thread::spawn(move || {
        let start = Instant::now();
        let _ = child
            .stdin
            .take()
            .unwrap()
            .write_all(request.to_string().as_bytes());
        loop {
            match child.try_wait() {
                Ok(None) if start.elapsed() < Duration::from_secs(1800) => {
                    std::thread::sleep(Duration::from_millis(120))
                }
                Ok(Some(status)) => {
                    if status.success() && dir.join("video.mp4").is_file() {
                        clean_previews(&dir);
                        let _ = fs::write(dir.join("ready"), "");
                    }
                    break;
                }
                _ => {
                    cancel(None);
                    let _ = child.wait();
                    break;
                }
            }
        }
        *JOB.lock().unwrap() = None;
    });
    Ok(json!({"key":key}))
}
fn key_checked(key: &str) -> Result<&str> {
    validate(key)?;
    Ok(key)
}
#[tauri::command]
fn progress(app: AppHandle, id: String) -> Result<Value> {
    let dir = folder(&app, "Renders")?.join(key_checked(&id)?);
    let running = JOB
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(|(key, _)| key == &id);
    let ready = dir.join("ready").exists();
    let mut buf = vec![];
    if let Ok(mut log) = fs::File::open(dir.join("render.log")) {
        let n = log.metadata().map_err(err)?.len();
        log.seek(SeekFrom::Start(n.saturating_sub(12000)))
            .map_err(err)?;
        log.read_to_end(&mut buf).map_err(err)?;
    }
    let log = if dir.join("cancelled").exists() {
        "Render cancelled.".into()
    } else if !running && !ready && buf.is_empty() {
        "Render interrupted. Run the scene again.".into()
    } else {
        String::from_utf8_lossy(&buf).into_owned()
    };
    Ok(json!({"state":if running{"running"}else if ready{"ready"}else{"failed"},"log":log}))
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![
            library,
            choose_python,
            manage_plugins,
            keep_clip,
            inspect_scene,
            choose_update,
            store_project,
            render,
            progress,
            show_workspace,
            save_as
        ])
        .build(tauri::generate_context!())
        .expect("Kinet startup failed")
        .run(|_, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                cancel(None)
            }
        });
}
