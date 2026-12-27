use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::ipc::Response;
use tauri::Manager;

mod fps_unlock;
mod settings;

const MIHOYO_GAME_BASIC_INFO_URL: &str = "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getAllGameBasicInfo?launcher_id=jGHBHlcOq1&language=zh-cn";
const GENSHIN_CN_BIZ: &str = "hk4e_cn";

#[derive(Debug, Deserialize)]
struct ApiResponse {
    retcode: i32,
    message: String,
    data: Option<ApiData>,
}

#[derive(Debug, Deserialize)]
struct ApiData {
    game_info_list: Vec<GameInfo>,
}

#[derive(Debug, Deserialize)]
struct GameInfo {
    game: GameMeta,
    backgrounds: Vec<BackgroundItem>,
}

#[derive(Debug, Deserialize)]
struct GameMeta {
    biz: String,
}

#[derive(Debug, Deserialize)]
struct BackgroundItem {
    id: String,
    background: MediaAsset,
    video: Option<VideoAsset>,
}

#[derive(Debug, Deserialize)]
struct MediaAsset {
    url: String,
}

#[derive(Debug, Deserialize)]
struct VideoAsset {
    url: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherBackground {
    pub id: String,
    pub image_url: String,
    pub video_url: Option<String>,
}

fn fnv1a_64(input: &str) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn sanitize_id(id: &str) -> String {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect();
    if cleaned.is_empty() {
        "bg".to_string()
    } else {
        cleaned
    }
}

fn infer_extension(url: &str) -> &'static str {
    let path_part = url.split('?').next().unwrap_or(url).to_ascii_lowercase();
    if path_part.ends_with(".png") {
        "png"
    } else if path_part.ends_with(".jpg") || path_part.ends_with(".jpeg") {
        "jpg"
    } else {
        "webp"
    }
}

fn background_cache_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to resolve app cache dir: {e}"))?;
    Ok(base.join("backgrounds"))
}

fn background_cache_filename(id: &str, url: &str) -> String {
    format!(
        "{}_{:016x}.{}",
        sanitize_id(id),
        fnv1a_64(url),
        infer_extension(url)
    )
}

fn is_valid_image_file(path: &Path) -> bool {
    fs::metadata(path)
        .map(|meta| meta.is_file() && meta.len() > 0)
        .unwrap_or(false)
}

#[tauri::command]
fn get_cached_background(
    app: tauri::AppHandle,
    id: String,
    url: String,
) -> Result<Response, String> {
    let file_path = background_cache_dir(&app)?.join(background_cache_filename(&id, &url));
    if !is_valid_image_file(&file_path) {
        return Ok(Response::new(Vec::new()));
    }
    let bytes = fs::read(&file_path).map_err(|e| format!("Failed to read cached image: {e}"))?;
    Ok(Response::new(bytes))
}

#[tauri::command]
async fn cache_backgrounds(
    app: tauri::AppHandle,
    items: Vec<LauncherBackground>,
) -> Result<(), String> {
    if items.is_empty() {
        return Ok(());
    }

    let dir = background_cache_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create cache dir: {e}"))?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let mut keep_files = HashSet::new();

    for item in items.iter().take(6) {
        let url = item.image_url.trim();
        if !url.starts_with("https://") {
            continue;
        }

        let file_name = background_cache_filename(&item.id, url);
        let file_path = dir.join(&file_name);
        keep_files.insert(file_name.clone());

        if is_valid_image_file(&file_path) {
            continue;
        }

        let Ok(resp) = client.get(url).send().await else {
            continue;
        };
        if !resp.status().is_success() {
            continue;
        }
        let Ok(bytes) = resp.bytes().await else {
            continue;
        };
        if bytes.is_empty() {
            continue;
        }

        let tmp_path = dir.join(format!("{file_name}.tmp"));
        if fs::write(&tmp_path, &bytes).is_ok() {
            if fs::rename(&tmp_path, &file_path).is_err() {
                let _ = fs::remove_file(&tmp_path);
            }
        }
    }

    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !keep_files.contains(name) {
                let _ = fs::remove_file(&path);
            }
        }
    }

    Ok(())
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
async fn fetch_genshin_backgrounds() -> Result<Vec<LauncherBackground>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let payload = client
        .get(MIHOYO_GAME_BASIC_INFO_URL)
        .send()
        .await
        .map_err(|e| format!("Failed to request MiHoYo API: {e}"))?
        .error_for_status()
        .map_err(|e| format!("MiHoYo API returned error status: {e}"))?
        .json::<ApiResponse>()
        .await
        .map_err(|e| format!("Failed to parse MiHoYo API JSON: {e}"))?;

    if payload.retcode != 0 {
        return Err(format!(
            "MiHoYo API error (retcode {}): {}",
            payload.retcode, payload.message
        ));
    }

    let Some(data) = payload.data else {
        return Err("MiHoYo API returned empty data".to_string());
    };

    let genshin = data
        .game_info_list
        .into_iter()
        .find(|item| item.game.biz == GENSHIN_CN_BIZ)
        .ok_or_else(|| "Genshin Impact (hk4e_cn) entry not found".to_string())?;

    let backgrounds: Vec<LauncherBackground> = genshin
        .backgrounds
        .into_iter()
        .filter(|bg| !bg.background.url.trim().is_empty())
        .take(3)
        .map(|bg| LauncherBackground {
            id: bg.id,
            image_url: bg.background.url,
            video_url: bg
                .video
                .map(|v| v.url)
                .filter(|url| !url.trim().is_empty()),
        })
        .collect();

    if backgrounds.is_empty() {
        return Err("No valid background URLs returned".to_string());
    }

    Ok(backgrounds)
}

pub fn ensure_elevated() -> bool {
    fps_unlock::ensure_elevated()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            fetch_genshin_backgrounds,
            get_cached_background,
            cache_backgrounds,
            settings::get_game_settings,
            settings::set_game_dir,
            settings::reset_game_dir,
            settings::launch_game,
            fps_unlock::get_fps_unlock_state,
            fps_unlock::save_fps_unlock_settings,
            fps_unlock::check_and_update_unlocker_stub
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
