use serde::{Deserialize, Serialize};
#[cfg(windows)]
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

const SETTINGS_FILENAME: &str = "settings.json";
static SETTINGS_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

pub(crate) fn with_settings_lock<T>(f: impl FnOnce() -> T) -> T {
    let lock = SETTINGS_LOCK.get_or_init(|| Mutex::new(()));
    let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    f()
}

#[derive(Debug, Clone, Copy)]
struct ClientSpec {
    id: &'static str,
    label: &'static str,
    exe_name: &'static str,
    data_dir_name: &'static str,
}

const CLIENT_SPECS: [ClientSpec; 2] = [
    ClientSpec {
        id: "cn",
        label: "国服",
        exe_name: "YuanShen.exe",
        data_dir_name: "YuanShen_Data",
    },
    ClientSpec {
        id: "global",
        label: "国际服",
        exe_name: "GenshinImpact.exe",
        data_dir_name: "GenshinImpact_Data",
    },
];

#[cfg(windows)]
const HOYOPLAY_TARGETS: [(&str, &str, &str); 2] = [
    (r"Software\miHoYo\HYP", "hk4e_cn", "cn"),
    (r"Software\Cognosphere\HYP", "hk4e_global", "global"),
];

fn default_target_fps() -> i32 {
    120
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FpsUnlockSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_target_fps")]
    pub target_fps: i32,
    #[serde(default)]
    pub power_save: bool,
}

impl Default for FpsUnlockSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            target_fps: default_target_fps(),
            power_save: false,
        }
    }
}

impl FpsUnlockSettings {
    pub fn sanitize(mut self) -> Self {
        self.target_fps = self.target_fps.clamp(10, 1000);
        self
    }
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StoredSettings {
    #[serde(default)]
    pub game_dir: Option<String>,
    #[serde(default)]
    pub close_after_launch: bool,
    #[serde(default)]
    pub fps_unlock: FpsUnlockSettings,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameDirValidation {
    pub valid: bool,
    pub client: Option<String>,
    pub client_label: Option<String>,
    pub exe_name: Option<String>,
    pub exe_path: Option<String>,
    pub data_dir_exists: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedInstall {
    pub install_dir: String,
    pub client: String,
    pub client_label: String,
    pub exe_name: String,
    pub source_label: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSettingsState {
    pub game_dir: Option<String>,
    pub source: String,
    pub close_after_launch: bool,
    pub validation: GameDirValidation,
    pub detected_installs: Vec<DetectedInstall>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchResult {
    pub exe_path: String,
    pub client_label: String,
    pub fps_message: Option<String>,
    pub fps_warning: bool,
    pub closing: bool,
}

fn normalize_dir_string(raw: &str) -> String {
    let mut cleaned = raw.trim().trim_matches('"').trim().replace('/', "\\");
    while cleaned.ends_with('\\') && cleaned.len() > 3 {
        cleaned.pop();
    }
    if cleaned.len() == 2 && cleaned.as_bytes()[1] == b':' {
        cleaned.push('\\');
    }
    cleaned
}

fn settings_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("无法获取配置目录：{e}"))?;
    Ok(dir.join(SETTINGS_FILENAME))
}

pub(crate) fn read_stored_settings(app: &tauri::AppHandle) -> StoredSettings {
    let Ok(path) = settings_file_path(app) else {
        return StoredSettings::default();
    };
    let Ok(content) = fs::read_to_string(path) else {
        return StoredSettings::default();
    };
    let mut settings = serde_json::from_str::<StoredSettings>(&content).unwrap_or_default();
    settings.fps_unlock = settings.fps_unlock.sanitize();
    settings
}

pub(crate) fn write_stored_settings(
    app: &tauri::AppHandle,
    settings: &StoredSettings,
) -> Result<(), String> {
    let path = settings_file_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("无法创建配置目录：{e}"))?;
    }
    let json =
        serde_json::to_string_pretty(settings).map_err(|e| format!("序列化配置失败：{e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("写入临时配置文件失败：{e}"))?;
    if let Err(e) = fs::rename(&tmp_path, &path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("保存配置文件失败：{e}"));
    }
    Ok(())
}

fn validate_game_dir(raw_dir: &str) -> GameDirValidation {
    let normalized = normalize_dir_string(raw_dir);
    if normalized.is_empty() {
        return GameDirValidation {
            valid: false,
            client: None,
            client_label: None,
            exe_name: None,
            exe_path: None,
            data_dir_exists: false,
            message: "尚未设置游戏启动目录".to_string(),
        };
    }

    let dir_path = Path::new(&normalized);
    if !dir_path.exists() {
        return GameDirValidation {
            valid: false,
            client: None,
            client_label: None,
            exe_name: None,
            exe_path: None,
            data_dir_exists: false,
            message: "所选目录不存在".to_string(),
        };
    }
    if !dir_path.is_dir() {
        return GameDirValidation {
            valid: false,
            client: None,
            client_label: None,
            exe_name: None,
            exe_path: None,
            data_dir_exists: false,
            message: "所选路径不是有效文件夹".to_string(),
        };
    }

    for spec in CLIENT_SPECS {
        let exe_path = dir_path.join(spec.exe_name);
        if exe_path.is_file() {
            let data_dir_exists = dir_path.join(spec.data_dir_name).is_dir();
            let message = if data_dir_exists {
                format!("已识别{}客户端（{}）", spec.label, spec.exe_name)
            } else {
                format!(
                    "已找到 {}，但缺少 {} 目录，请确认游戏目录完整",
                    spec.exe_name, spec.data_dir_name
                )
            };
            return GameDirValidation {
                valid: data_dir_exists,
                client: Some(spec.id.to_string()),
                client_label: Some(spec.label.to_string()),
                exe_name: Some(spec.exe_name.to_string()),
                exe_path: Some(exe_path.to_string_lossy().into_owned()),
                data_dir_exists,
                message,
            };
        }
    }

    GameDirValidation {
        valid: false,
        client: None,
        client_label: None,
        exe_name: None,
        exe_path: None,
        data_dir_exists: false,
        message: "目录中未找到 YuanShen.exe 或 GenshinImpact.exe".to_string(),
    }
}

#[cfg(windows)]
fn push_detected(
    out: &mut Vec<DetectedInstall>,
    seen: &mut HashSet<String>,
    raw_dir: &str,
    source_label: &str,
) {
    let normalized = normalize_dir_string(raw_dir);
    if normalized.is_empty() {
        return;
    }
    let key = normalized.to_ascii_lowercase();
    if seen.contains(&key) {
        return;
    }
    let validation = validate_game_dir(&normalized);
    if !validation.valid {
        return;
    }
    if let (Some(client), Some(client_label), Some(exe_name)) = (
        validation.client,
        validation.client_label,
        validation.exe_name,
    ) {
        seen.insert(key);
        out.push(DetectedInstall {
            install_dir: normalized,
            client,
            client_label,
            exe_name,
            source_label: source_label.to_string(),
        });
    }
}

#[cfg(windows)]
fn parse_launcher_config_ini(ini_path: &Path) -> Option<String> {
    let content = fs::read_to_string(ini_path).ok()?;
    for line in content.lines() {
        let trimmed = line.trim().trim_start_matches('\u{feff}');
        if let Some((key, value)) = trimmed.split_once('=') {
            if key.trim().eq_ignore_ascii_case("game_install_path") {
                let value = value.trim();
                if !value.is_empty() {
                    return Some(value.to_string());
                }
            }
        }
    }
    None
}

#[cfg(windows)]
fn detect_genshin_installs() -> Vec<DetectedInstall> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};
    use winreg::RegKey;

    let mut installs = Vec::new();
    let mut seen = HashSet::new();
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    // 1. Primary: HoYoPlay registry entries (matching genshin-fps-unlock netcore branch)
    for (hyp_root, game_biz, _) in HOYOPLAY_TARGETS {
        let preferred_key_path = format!(r"{hyp_root}\1_1\{game_biz}");
        if let Ok(key) = hkcu.open_subkey_with_flags(&preferred_key_path, KEY_READ) {
            if let Ok(dir) = key.get_value::<String, _>("GameInstallPath") {
                push_detected(&mut installs, &mut seen, &dir, "HoYoPlay 注册表");
            }
        }

        // Also scan sibling HYP version subkeys (e.g. 1_0) if present
        if let Ok(root_key) = hkcu.open_subkey_with_flags(hyp_root, KEY_READ) {
            for version in root_key.enum_keys().flatten() {
                if version == "1_1" {
                    continue;
                }
                let sub_path = format!(r"{version}\{game_biz}");
                if let Ok(game_key) = root_key.open_subkey_with_flags(&sub_path, KEY_READ) {
                    if let Ok(dir) = game_key.get_value::<String, _>("GameInstallPath") {
                        push_detected(&mut installs, &mut seen, &dir, "HoYoPlay 注册表");
                    }
                }
            }
        }
    }

    // 2. Fallback: legacy standalone launcher Uninstall entry + config.ini
    if installs.is_empty() {
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        if let Ok(uninstall) = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            KEY_READ,
        ) {
            for sub_name in uninstall.enum_keys().flatten() {
                if !sub_name.contains("原神") && !sub_name.contains("Genshin Impact") {
                    continue;
                }
                let Ok(sub_key) = uninstall.open_subkey_with_flags(&sub_name, KEY_READ) else {
                    continue;
                };
                let Ok(launcher_dir) = sub_key.get_value::<String, _>("InstallPath") else {
                    continue;
                };
                let ini_path = Path::new(&launcher_dir).join("config.ini");
                if let Some(game_dir) = parse_launcher_config_ini(&ini_path) {
                    push_detected(&mut installs, &mut seen, &game_dir, "旧版启动器注册表");
                }
            }
        }
    }

    installs
}

#[cfg(not(windows))]
fn detect_genshin_installs() -> Vec<DetectedInstall> {
    Vec::new()
}

fn build_settings_state(app: &tauri::AppHandle) -> GameSettingsState {
    let stored = read_stored_settings(app);
    let detected_installs = detect_genshin_installs();

    let manual_dir = stored
        .game_dir
        .as_deref()
        .map(normalize_dir_string)
        .filter(|s| !s.is_empty());

    let (game_dir, source) = if let Some(dir) = manual_dir {
        (Some(dir), "manual".to_string())
    } else if let Some(first) = detected_installs.first() {
        (Some(first.install_dir.clone()), "registry".to_string())
    } else {
        (None, "none".to_string())
    };

    let validation = validate_game_dir(game_dir.as_deref().unwrap_or(""));

    GameSettingsState {
        game_dir,
        source,
        close_after_launch: stored.close_after_launch,
        validation,
        detected_installs,
    }
}

#[cfg(windows)]
fn to_wide_null(value: &str) -> Vec<u16> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    OsStr::new(value)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

#[cfg(windows)]
struct ComGuard(bool);

#[cfg(windows)]
impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe {
                windows::Win32::System::Com::CoUninitialize();
            }
        }
    }
}

#[cfg(windows)]
fn launch_via_explorer(exe_path: &str, work_dir: &str) -> Result<(), String> {
    use windows::core::{Interface, BSTR};
    use windows::Win32::Foundation::{RPC_E_CHANGED_MODE, S_FALSE, S_OK};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, IDispatch, IServiceProvider, CLSCTX_LOCAL_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Variant::VARIANT;
    use windows::Win32::UI::Shell::{
        IShellBrowser, IShellDispatch2, IShellFolderViewDual, IShellView, IShellWindows,
        SID_STopLevelBrowser, ShellWindows, SVGIO_BACKGROUND, SWC_DESKTOP, SWFO_NEEDDISPATCH,
    };
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninit = if hr == S_OK || hr == S_FALSE {
            true
        } else if hr == RPC_E_CHANGED_MODE {
            false
        } else {
            return Err(format!("CoInitializeEx 失败：{hr:?}"));
        };
        // Declared before all COM objects so COM interfaces release before CoUninitialize runs.
        let _com_guard = ComGuard(should_uninit);

        let shell_windows: IShellWindows =
            CoCreateInstance(&ShellWindows, None, CLSCTX_LOCAL_SERVER)
                .map_err(|e| format!("无法连接 Explorer ShellWindows：{e}"))?;

        let mut hwnd = 0i32;
        let empty = VARIANT::default();
        let desktop_disp = shell_windows
            .FindWindowSW(&empty, &empty, SWC_DESKTOP, &mut hwnd, SWFO_NEEDDISPATCH)
            .map_err(|e| format!("无法定位桌面窗口：{e}"))?;

        let service_provider: IServiceProvider = desktop_disp
            .cast()
            .map_err(|e| format!("获取桌面 IServiceProvider 失败：{e}"))?;
        let shell_browser: IShellBrowser = service_provider
            .QueryService(&SID_STopLevelBrowser)
            .map_err(|e| format!("获取桌面 IShellBrowser 失败：{e}"))?;
        let shell_view: IShellView = shell_browser
            .QueryActiveShellView()
            .map_err(|e| format!("获取桌面 IShellView 失败：{e}"))?;
        let view_disp: IDispatch = shell_view
            .GetItemObject(SVGIO_BACKGROUND)
            .map_err(|e| format!("获取桌面背景对象失败：{e}"))?;
        let folder_view: IShellFolderViewDual = view_disp
            .cast()
            .map_err(|e| format!("获取 IShellFolderViewDual 失败：{e}"))?;
        let app_disp: IDispatch = folder_view
            .Application()
            .map_err(|e| format!("获取 Shell Application 失败：{e}"))?;
        let shell_dispatch: IShellDispatch2 = app_disp
            .cast()
            .map_err(|e| format!("获取 IShellDispatch2 失败：{e}"))?;

        shell_dispatch
            .ShellExecute(
                &BSTR::from(exe_path),
                &VARIANT::default(),
                &VARIANT::from(BSTR::from(work_dir)),
                &VARIANT::from(BSTR::from("open")),
                &VARIANT::from(SW_SHOWNORMAL.0),
            )
            .map_err(|e| format!("通过 Explorer 启动游戏失败：{e}"))?;
    }

    Ok(())
}

#[cfg(windows)]
fn launch_with_breakaway(exe_path: &str, work_dir: &str) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        CreateProcessW, CREATE_BREAKAWAY_FROM_JOB, CREATE_NEW_PROCESS_GROUP, DETACHED_PROCESS,
        PROCESS_INFORMATION, STARTUPINFOW,
    };

    let file = to_wide_null(exe_path);
    let dir = to_wide_null(work_dir);
    let startup_info = STARTUPINFOW {
        cb: std::mem::size_of::<STARTUPINFOW>() as u32,
        ..Default::default()
    };
    let mut process_info = PROCESS_INFORMATION::default();

    let flags = DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB;
    unsafe {
        CreateProcessW(
            PCWSTR(file.as_ptr()),
            None,
            None,
            None,
            false,
            flags,
            None,
            PCWSTR(dir.as_ptr()),
            &startup_info,
            &mut process_info,
        )
        .map_err(|e| format!("CreateProcessW 脱离 Job 启动失败：{e}"))?;

        let _ = CloseHandle(process_info.hThread);
        let _ = CloseHandle(process_info.hProcess);
    }

    Ok(())
}

#[cfg(windows)]
fn launch_via_shell_execute(exe_path: &str, work_dir: &str) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::ERROR_CANCELLED;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let verb = to_wide_null("open");
    let file = to_wide_null(exe_path);
    let dir = to_wide_null(work_dir);

    let result = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(verb.as_ptr()),
            PCWSTR(file.as_ptr()),
            None,
            PCWSTR(dir.as_ptr()),
            SW_SHOWNORMAL,
        )
    };

    let code = result.0 as isize;
    if code > 32 {
        return Ok(());
    }

    let raw_os_error = std::io::Error::last_os_error().raw_os_error();
    let message = match code {
        2 | 3 => "未找到游戏可执行文件或启动目录".to_string(),
        5 if raw_os_error == Some(ERROR_CANCELLED.0 as i32) => {
            "已取消管理员权限授权，未启动游戏".to_string()
        }
        5 => "权限不足或已取消管理员权限授权，无法启动游戏".to_string(),
        _ => format!("启动游戏失败（错误码 {code}）"),
    };
    Err(message)
}

#[cfg(windows)]
fn launch_executable(exe_path: &str, work_dir: &str) -> Result<(), String> {
    let exe = exe_path.to_string();
    let dir = work_dir.to_string();

    // Run on a dedicated fresh STA thread so we never collide with WebView2's COM apartment.
    // Delegate launch to explorer.exe first so the game is parented outside this launcher's
    // Job Object and stays running after the launcher (or tauri dev) exits.
    std::thread::spawn(move || {
        match launch_via_explorer(&exe, &dir) {
            Ok(()) => return Ok(()),
            Err(_err) => {
                #[cfg(debug_assertions)]
                eprintln!("[launch_game] explorer shell launch failed: {_err}");
            }
        }
        match launch_with_breakaway(&exe, &dir) {
            Ok(()) => return Ok(()),
            Err(_err) => {
                #[cfg(debug_assertions)]
                eprintln!("[launch_game] breakaway launch failed: {_err}");
            }
        }
        launch_via_shell_execute(&exe, &dir)
    })
    .join()
    .map_err(|_| "启动游戏线程异常退出".to_string())?
}

#[cfg(not(windows))]
fn launch_executable(_exe_path: &str, _work_dir: &str) -> Result<(), String> {
    Err("当前系统暂不支持启动原神 PC 客户端".to_string())
}

#[tauri::command]
pub fn get_game_settings(app: tauri::AppHandle) -> GameSettingsState {
    build_settings_state(&app)
}

#[tauri::command]
pub fn set_game_dir(app: tauri::AppHandle, dir: String) -> Result<GameSettingsState, String> {
    let normalized = normalize_dir_string(&dir);
    let validation = validate_game_dir(&normalized);
    if !validation.valid {
        return Err(validation.message);
    }

    with_settings_lock(|| {
        let mut stored = read_stored_settings(&app);
        stored.game_dir = Some(normalized);
        write_stored_settings(&app, &stored)
    })?;

    Ok(build_settings_state(&app))
}

#[tauri::command]
pub fn reset_game_dir(app: tauri::AppHandle) -> Result<GameSettingsState, String> {
    with_settings_lock(|| {
        let mut stored = read_stored_settings(&app);
        stored.game_dir = None;
        write_stored_settings(&app, &stored)
    })?;

    Ok(build_settings_state(&app))
}

#[tauri::command]
pub fn set_close_after_launch(
    app: tauri::AppHandle,
    enabled: bool,
) -> Result<GameSettingsState, String> {
    with_settings_lock(|| {
        let mut stored = read_stored_settings(&app);
        stored.close_after_launch = enabled;
        write_stored_settings(&app, &stored)
    })?;

    Ok(build_settings_state(&app))
}

#[tauri::command]
pub async fn launch_game(app: tauri::AppHandle) -> Result<LaunchResult, String> {
    let state = build_settings_state(&app);
    let close_after_launch = state.close_after_launch;
    let Some(game_dir) = state.game_dir else {
        return Err("尚未配置游戏启动目录，请先在系统设置中选择游戏目录".to_string());
    };

    if !state.validation.valid {
        return Err(state.validation.message);
    }

    let Some(exe_path) = state.validation.exe_path else {
        return Err("未找到游戏可执行文件".to_string());
    };
    let client_label = state
        .validation
        .client_label
        .unwrap_or_else(|| "原神".to_string());

    // Capture whether a game instance was already running before spawning a new one
    // so the FPS unlocker never trusts a stale IPC_STATUS_READY flag from a closed game.
    let pre_launch_pid = crate::fps_unlock::current_game_pid();

    let exe_clone = exe_path.clone();
    let dir_clone = game_dir;
    tauri::async_runtime::spawn_blocking(move || launch_executable(&exe_clone, &dir_clone))
        .await
        .map_err(|e| format!("启动任务执行失败：{e}"))??;

    let fps_outcome =
        crate::fps_unlock::maybe_start_fps_unlocker(&app, pre_launch_pid, close_after_launch);

    let closing = close_after_launch && !fps_outcome.warning;
    if closing && !fps_outcome.attached_async {
        let app_handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(300));
            app_handle.exit(0);
        });
    }

    Ok(LaunchResult {
        exe_path,
        client_label,
        fps_message: fps_outcome.message,
        fps_warning: fps_outcome.warning,
        closing,
    })
}
