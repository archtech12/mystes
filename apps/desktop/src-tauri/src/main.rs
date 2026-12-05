#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    path::PathBuf,
    process::{Child, Command},
    sync::{Arc, Mutex},
};
use serde_json::Value;
use tauri::Manager;

struct BackendProcess(Arc<Mutex<Option<Child>>>);

fn find_sidecar_exe() -> Option<PathBuf> {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(parent) = exe_path.parent() {
            for name in [
                "stes-backend.exe",
                "stes-backend-x86_64-pc-windows-msvc.exe",
            ] {
                let candidate = parent.join(name);
                if candidate.exists() {
                    return Some(candidate);
                }
                let bin_candidate = parent.join("binaries").join(name);
                if bin_candidate.exists() {
                    return Some(bin_candidate);
                }
            }
        }
    }
    None
}

fn find_python() -> Option<PathBuf> {
    if let Some(path) = std::env::var_os("STES_BACKEND_EXECUTABLE").map(PathBuf::from) {
        if path.exists() {
            return Some(path);
        }
    }

    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../backend/.venv/Scripts/python.exe");
    if dev_path.exists() {
        return Some(dev_path);
    }

    let project_venv = PathBuf::from("D:\\user\\SmartTrade\\apps\\backend\\.venv\\Scripts\\python.exe");
    if project_venv.exists() {
        return Some(project_venv);
    }

    Some(PathBuf::from("python"))
}

fn start_backend() -> Result<Child, String> {
    #[cfg(windows)]
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    // 1. Prefer self-contained sidecar executable for commercial installations
    if let Some(sidecar) = find_sidecar_exe() {
        let mut cmd = Command::new(&sidecar);
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let data_dir = PathBuf::from(local_app_data).join("STES").join("data");
            let _ = std::fs::create_dir_all(&data_dir);
            cmd.env("STES_DATA_DIR", &data_dir);
        }
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        return cmd
            .spawn()
            .map_err(|error| format!("Could not start STES sidecar at {}: {error}", sidecar.display()));
    }

    // 2. Fallback to Python + uvicorn in development
    let python = find_python().ok_or_else(|| "Python executable could not be found.".to_string())?;

    let mut candidates = Vec::new();
    if let Ok(manifest_dir) = std::env::var("CARGO_MANIFEST_DIR") {
        candidates.push(PathBuf::from(manifest_dir).join("../../backend"));
    }
    candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../backend"));
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(parent) = exe_path.parent() {
            candidates.push(parent.join("backend"));
            candidates.push(parent.join("../backend"));
            candidates.push(parent.join("../../backend"));
        }
    }
    candidates.push(PathBuf::from("D:\\user\\SmartTrade\\apps\\backend"));

    let backend_directory = candidates
        .into_iter()
        .find(|p| p.join("app").exists() || p.join("alembic.ini").exists())
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../backend"));

    let configuration_path = backend_directory.join("data/deployment.json");
    let configuration: Value = std::fs::read_to_string(configuration_path)
        .ok()
        .and_then(|contents| serde_json::from_str(&contents).ok())
        .unwrap_or(Value::Null);

    let server_mode = configuration.get("mode").and_then(Value::as_str) == Some("server");
    // Server mode must accept both this PC (127.0.0.1) and the phone (LAN IP).
    // The QR still advertises server_host; the process listens on every interface.
    let host = if server_mode { "0.0.0.0" } else { "127.0.0.1" };
    let port = configuration.get("server_port").and_then(Value::as_u64).unwrap_or(8765).to_string();

    if let Ok(stream) = std::net::TcpStream::connect(format!("127.0.0.1:{port}")) {
        drop(stream);
        eprintln!("Backend port {port} is already active, skipping spawn.");
        return Err("Port already active".to_string());
    }

    let mut cmd = Command::new(&python);
    cmd.args(["-m", "uvicorn", "app.main:app", "--host", host, "--port", &port])
        .current_dir(&backend_directory);

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    cmd.spawn()
        .map_err(|error| format!("Could not start local STES backend at {}: {error}", python.display()))
}

/// Open an http(s) link in the operating system's default handler.
///
/// Only web links are accepted; the frontend uses this for WhatsApp receipt
/// sharing, while `window.open` remains the browser fallback.
#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http(s) links can be opened.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", url.as_str()])
            .spawn()
            .map_err(|error| format!("Could not open link: {error}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|error| format!("Could not open link: {error}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|error| format!("Could not open link: {error}"))?;
    }

    Ok(())
}

fn main() {
    let backend = start_backend().map_err(|error| eprintln!("{error}")).ok();
    let backend_process = BackendProcess(Arc::new(Mutex::new(backend)));

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![open_external_url])
        .manage(backend_process)
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let state = window.state::<BackendProcess>();
                if let Ok(mut child) = state.0.lock() {
                    if let Some(process) = child.as_mut() {
                        let _ = process.kill();
                    }
                };
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running STES");
}
