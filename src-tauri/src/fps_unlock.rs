use crate::settings::{
    read_stored_settings, with_settings_lock, write_stored_settings, FpsUnlockSettings,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{Emitter, Manager};

const EXPECTED_DOWNLOAD_PREFIX: &str =
    "https://github.com/q32757468/astra_launcher/releases/download/unlocker-stub/";
const STUB_MANIFEST_URL: &str =
    "https://github.com/q32757468/astra_launcher/releases/download/unlocker-stub/manifest.json";
const STUB_FILENAME: &str = "UnlockerStub.dll";
const STUB_META_FILENAME: &str = "unlocker_stub_meta.json";
const MAX_STUB_SIZE: usize = 16 * 1024 * 1024;

static ATTACH_IN_PROGRESS: AtomicBool = AtomicBool::new(false);
static UPDATE_IN_PROGRESS: AtomicBool = AtomicBool::new(false);

struct FlagResetGuard(&'static AtomicBool);

impl Drop for FlagResetGuard {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[cfg(windows)]
const IPC_SHARED_MEMORY_NAME: &str = r"Global\2DE95FDC-6AB7-4593-BFE6-760DD4AB422B";
#[cfg(windows)]
const IPC_SHARED_MEMORY_SIZE: u32 = 4096;
#[cfg(windows)]
const IPC_STATUS_OFFSET: isize = 0;
#[cfg(windows)]
const IPC_FRAMERATE_OFFSET: isize = 4;
#[cfg(windows)]
const IPC_POWER_SAVE_OFFSET: isize = 8;
#[cfg(windows)]
const IPC_MOBILE_UI_OFFSET: isize = 9;
#[cfg(windows)]
const IPC_STATUS_NONE: i8 = 0;
#[cfg(windows)]
const IPC_STATUS_ERROR: i8 = 1;
#[cfg(windows)]
const IPC_STATUS_READY: i8 = 2;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteStubManifest {
    pub version: String,
    pub upstream_commit: String,
    pub download_url: String,
    pub sha256: String,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub built_at: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalStubInfo {
    pub version: String,
    pub upstream_commit: String,
    pub sha256: String,
    pub size: u64,
    #[serde(default)]
    pub built_at: String,
    #[serde(default)]
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FpsUnlockState {
    pub settings: FpsUnlockSettings,
    pub stub: Option<LocalStubInfo>,
    pub stub_ready: bool,
    pub is_elevated: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StubUpdateResult {
    /// "upToDate" | "updated" | "error"
    pub status: String,
    pub stub: Option<LocalStubInfo>,
    pub stub_ready: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FpsRuntimeEvent {
    /// "info" | "success" | "error"
    pub level: String,
    pub message: String,
}

fn unlocker_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("无法获取本地数据目录：{e}"))?;
    Ok(base.join("unlocker"))
}

fn stub_dll_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(unlocker_dir(app)?.join(STUB_FILENAME))
}

fn stub_meta_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(unlocker_dir(app)?.join(STUB_META_FILENAME))
}

fn read_local_stub_info(app: &tauri::AppHandle) -> Option<LocalStubInfo> {
    let meta_path = stub_meta_path(app).ok()?;
    let raw = fs::read_to_string(meta_path).ok()?;
    serde_json::from_str::<LocalStubInfo>(raw.trim_start_matches('\u{feff}')).ok()
}

fn write_local_stub_info(app: &tauri::AppHandle, info: &LocalStubInfo) -> Result<(), String> {
    let path = stub_meta_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("无法创建组件目录：{e}"))?;
    }
    let json =
        serde_json::to_string_pretty(info).map_err(|e| format!("序列化组件信息失败：{e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("写入组件信息失败：{e}"))?;
    if let Err(e) = fs::rename(&tmp_path, &path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("保存组件信息失败：{e}"));
    }
    Ok(())
}

fn is_stub_file_ready(app: &tauri::AppHandle) -> bool {
    let Ok(path) = stub_dll_path(app) else {
        return false;
    };
    fs::metadata(path)
        .map(|m| m.is_file() && m.len() > 0)
        .unwrap_or(false)
}

fn local_file_matches_sha256(path: &Path, expected_sha256: &str) -> bool {
    let Ok(bytes) = fs::read(path) else {
        return false;
    };
    if !verify_pe_x64(&bytes) {
        return false;
    }
    let actual = hex::encode(Sha256::digest(&bytes));
    actual.eq_ignore_ascii_case(expected_sha256)
}

fn verify_pe_x64(bytes: &[u8]) -> bool {
    const IMAGE_FILE_MACHINE_AMD64: u16 = 0x8664;
    const IMAGE_FILE_DLL: u16 = 0x2000;

    if bytes.len() < 0x40 || &bytes[0..2] != b"MZ" {
        return false;
    }
    let e_lfanew = u32::from_le_bytes([bytes[0x3c], bytes[0x3d], bytes[0x3e], bytes[0x3f]]) as usize;
    let Some(header_end) = e_lfanew.checked_add(24) else {
        return false;
    };
    if header_end > bytes.len() {
        return false;
    }
    if &bytes[e_lfanew..e_lfanew + 4] != b"PE\0\0" {
        return false;
    }
    let machine = u16::from_le_bytes([bytes[e_lfanew + 4], bytes[e_lfanew + 5]]);
    let characteristics = u16::from_le_bytes([bytes[e_lfanew + 22], bytes[e_lfanew + 23]]);
    machine == IMAGE_FILE_MACHINE_AMD64 && (characteristics & IMAGE_FILE_DLL) != 0
}

fn replace_file_atomic(tmp_path: &Path, target_path: &Path) -> Result<(), String> {
    if let Err(err) = fs::rename(tmp_path, target_path) {
        let _ = fs::remove_file(tmp_path);
        #[cfg(windows)]
        if err.raw_os_error() == Some(5) || err.raw_os_error() == Some(32) {
            return Err(
                "UnlockerStub.dll 正在被占用（请先关闭游戏或等待附加完成）后重试".to_string(),
            );
        }
        return Err(format!("替换 UnlockerStub.dll 失败：{err}"));
    }
    Ok(())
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
fn is_process_elevated() -> bool {
    use windows::Win32::Foundation::{CloseHandle, HANDLE};
    use windows::Win32::Security::{
        GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    unsafe {
        let mut token = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut return_len = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some((&mut elevation as *mut TOKEN_ELEVATION).cast()),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut return_len,
        )
        .is_ok();
        let _ = CloseHandle(token);
        ok && elevation.TokenIsElevated != 0
    }
}

#[cfg(not(windows))]
fn is_process_elevated() -> bool {
    false
}

/// Automatically relaunches the current process with administrator privileges (`runas`)
/// if not already elevated, matching `unlockfps_nc`'s startup behavior.
/// Returns `true` when the current process should continue running, or `false` to exit.
#[cfg(windows)]
pub fn ensure_elevated() -> bool {
    // Guard against relaunch loops if elevation fails to set TokenElevation
    if std::env::args().any(|arg| arg == "--astra-elevated") {
        return true;
    }
    if is_process_elevated() {
        return true;
    }

    use windows::core::PCWSTR;
    use windows::Win32::Foundation::CloseHandle;
    #[cfg(debug_assertions)]
    use windows::Win32::System::Threading::{WaitForSingleObject, INFINITE};
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW};
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let Ok(exe_path) = std::env::current_exe() else {
        return true;
    };
    let verb = to_wide_null("runas");
    let file = to_wide_null(&exe_path.to_string_lossy());

    let mut params = String::from("--astra-elevated");
    for arg in std::env::args().skip(1) {
        params.push(' ');
        if arg.contains(' ') || arg.contains('\t') || arg.contains('"') {
            params.push('"');
            params.push_str(&arg.replace('"', "\\\""));
            params.push('"');
        } else {
            params.push_str(&arg);
        }
    }
    let params_wide = to_wide_null(&params);

    let work_dir_wide = std::env::current_dir()
        .ok()
        .or_else(|| exe_path.parent().map(Path::to_path_buf))
        .map(|p| to_wide_null(&p.to_string_lossy()));

    let mut sei = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS,
        lpVerb: PCWSTR(verb.as_ptr()),
        lpFile: PCWSTR(file.as_ptr()),
        lpParameters: PCWSTR(params_wide.as_ptr()),
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };
    if let Some(ref dir) = work_dir_wide {
        sei.lpDirectory = PCWSTR(dir.as_ptr());
    }

    unsafe {
        if ShellExecuteExW(&mut sei).is_err() {
            return false;
        }
        if !sei.hProcess.is_invalid() {
            // In dev (`pnpm tauri dev`), keep the unelevated parent alive until the elevated
            // instance exits so Tauri CLI does not terminate the Vite dev server prematurely.
            #[cfg(debug_assertions)]
            {
                let _ = WaitForSingleObject(sei.hProcess, INFINITE);
            }
            let _ = CloseHandle(sei.hProcess);
        }
    }

    false
}

#[cfg(not(windows))]
pub fn ensure_elevated() -> bool {
    true
}

#[cfg(windows)]
mod ipc {
    use super::*;
    use std::sync::{Mutex, OnceLock};
    use windows::core::{PCSTR, PCWSTR};
    use windows::Win32::Foundation::{
        CloseHandle, FreeLibrary, HWND, INVALID_HANDLE_VALUE, LPARAM, WPARAM,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows::Win32::System::Memory::{
        CreateFileMappingW, MapViewOfFile, OpenFileMappingW, UnmapViewOfFile, FILE_MAP_READ,
        FILE_MAP_WRITE, MEMORY_MAPPED_VIEW_ADDRESS, PAGE_READWRITE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowThreadProcessId, IsWindowVisible, PostThreadMessageW,
        SetWindowsHookExW, UnhookWindowsHookEx, HOOKPROC, WH_GETMESSAGE, WM_NULL,
    };

    /// Lifetime invariant: `SHARED_MEMORY` is never cleared or unmapped for the life
    /// of the launcher process, so the mapped `view` pointer remains valid once created.
    struct SharedMemoryHolder {
        _handle: isize,
        view: isize,
    }

    static SHARED_MEMORY: OnceLock<Mutex<Option<SharedMemoryHolder>>> = OnceLock::new();

    fn holder_mutex() -> &'static Mutex<Option<SharedMemoryHolder>> {
        SHARED_MEMORY.get_or_init(|| Mutex::new(None))
    }

    unsafe fn write_settings_bytes(base: *mut u8, settings: &FpsUnlockSettings) {
        let fps = settings.target_fps.clamp(10, 1000);
        let power_save: u8 = if settings.power_save { 1 } else { 0 };
        let mobile_ui: u8 = 0;

        unsafe {
            std::ptr::write_volatile(base.offset(IPC_FRAMERATE_OFFSET).cast::<i32>(), fps);
            std::ptr::write_volatile(base.offset(IPC_POWER_SAVE_OFFSET), power_save);
            std::ptr::write_volatile(base.offset(IPC_MOBILE_UI_OFFSET), mobile_ui);
        }
    }

    unsafe fn read_status(base: *const u8) -> i8 {
        unsafe { std::ptr::read_volatile(base.offset(IPC_STATUS_OFFSET).cast::<i8>()) }
    }

    unsafe fn write_status(base: *mut u8, status: i8) {
        unsafe {
            std::ptr::write_volatile(base.offset(IPC_STATUS_OFFSET).cast::<i8>(), status);
        }
    }

    fn ensure_shared_memory() -> Result<*mut u8, String> {
        let mut guard = holder_mutex()
            .lock()
            .map_err(|_| "共享内存锁状态异常".to_string())?;
        if let Some(holder) = guard.as_ref() {
            return Ok(holder.view as *mut u8);
        }

        let name = to_wide_null(IPC_SHARED_MEMORY_NAME);
        unsafe {
            let handle = CreateFileMappingW(
                INVALID_HANDLE_VALUE,
                None,
                PAGE_READWRITE,
                0,
                IPC_SHARED_MEMORY_SIZE,
                PCWSTR(name.as_ptr()),
            )
            .map_err(|e| format!("创建共享内存失败（请确认已以管理员身份运行）：{e}"))?;

            let view: MEMORY_MAPPED_VIEW_ADDRESS = MapViewOfFile(
                handle,
                FILE_MAP_READ | FILE_MAP_WRITE,
                0,
                0,
                IPC_SHARED_MEMORY_SIZE as usize,
            );
            if view.Value.is_null() {
                let _ = CloseHandle(handle);
                return Err("映射共享内存视图失败".to_string());
            }

            let view_ptr = view.Value as *mut u8;
            *guard = Some(SharedMemoryHolder {
                _handle: handle.0 as isize,
                view: view_ptr as isize,
            });
            Ok(view_ptr)
        }
    }

    pub fn sync_live_settings(settings: &FpsUnlockSettings) {
        if let Ok(guard) = holder_mutex().lock() {
            if let Some(holder) = guard.as_ref() {
                unsafe {
                    write_settings_bytes(holder.view as *mut u8, settings);
                }
                return;
            }
        }

        let name = to_wide_null(IPC_SHARED_MEMORY_NAME);
        unsafe {
            let Ok(handle) = OpenFileMappingW(
                (FILE_MAP_READ | FILE_MAP_WRITE).0,
                false,
                PCWSTR(name.as_ptr()),
            ) else {
                return;
            };
            let view = MapViewOfFile(
                handle,
                FILE_MAP_READ | FILE_MAP_WRITE,
                0,
                0,
                IPC_SHARED_MEMORY_SIZE as usize,
            );
            if !view.Value.is_null() {
                write_settings_bytes(view.Value.cast::<u8>(), settings);
                let _ = UnmapViewOfFile(view);
            }
            let _ = CloseHandle(handle);
        }
    }

    pub fn find_game_pid() -> Option<u32> {
        unsafe {
            let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };

            let mut found = None;
            if Process32FirstW(snapshot, &mut entry).is_ok() {
                loop {
                    let end = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let exe_name = String::from_utf16_lossy(&entry.szExeFile[..end]);
                    if exe_name.eq_ignore_ascii_case("YuanShen.exe")
                        || exe_name.eq_ignore_ascii_case("GenshinImpact.exe")
                    {
                        found = Some(entry.th32ProcessID);
                        break;
                    }
                    if Process32NextW(snapshot, &mut entry).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snapshot);
            found
        }
    }

    struct EnumContext {
        target_pid: u32,
        found_hwnd: HWND,
    }

    unsafe extern "system" fn enum_unity_window(
        hwnd: HWND,
        lparam: LPARAM,
    ) -> windows::core::BOOL {
        unsafe {
            let ctx = &mut *(lparam.0 as *mut EnumContext);
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid != ctx.target_pid {
                return true.into();
            }
            if !IsWindowVisible(hwnd).as_bool() {
                return true.into();
            }
            let mut buf = [0u16; 128];
            let len = GetClassNameW(hwnd, &mut buf);
            if len > 0 {
                let class_name = String::from_utf16_lossy(&buf[..len as usize]);
                if class_name == "UnityWndClass" {
                    ctx.found_hwnd = hwnd;
                    return false.into();
                }
            }
            true.into()
        }
    }

    fn find_unity_window(pid: u32) -> Option<HWND> {
        let mut ctx = EnumContext {
            target_pid: pid,
            found_hwnd: HWND::default(),
        };
        unsafe {
            let _ = EnumWindows(
                Some(enum_unity_window),
                LPARAM(&mut ctx as *mut EnumContext as isize),
            );
        }
        if ctx.found_hwnd.0.is_null() {
            None
        } else {
            Some(ctx.found_hwnd)
        }
    }

    pub fn attach_stub(
        dll_path: &Path,
        settings: &FpsUnlockSettings,
        pre_launch_pid: Option<u32>,
    ) -> Result<String, String> {
        let view = ensure_shared_memory()?;
        unsafe {
            write_settings_bytes(view, settings);
            // Only reuse IPC_STATUS_READY when a game instance was already running before launch;
            // otherwise it may be a stale value left in our mapping after a previous game exited.
            if pre_launch_pid.is_some() && read_status(view) == IPC_STATUS_READY {
                return Ok(format!("已连接运行中的解帧组件（{} FPS）", settings.target_fps));
            }
            write_status(view, IPC_STATUS_NONE);
        }

        // Wait up to 60s for the game process and its visible Unity window
        let mut target_window = None;
        for _ in 0..120 {
            if let Some(pid) = find_game_pid() {
                if let Some(hwnd) = find_unity_window(pid) {
                    target_window = Some(hwnd);
                    break;
                }
            }
            std::thread::sleep(Duration::from_millis(500));
        }

        let Some(hwnd) = target_window else {
            return Err("等待游戏窗口超时，未附加解帧组件".to_string());
        };

        // Brief settle delay so the game finishes creating its message queue / initial frame
        std::thread::sleep(Duration::from_millis(1500));

        let wide_dll = to_wide_null(&dll_path.to_string_lossy());
        unsafe {
            let hmod = LoadLibraryW(PCWSTR(wide_dll.as_ptr()))
                .map_err(|e| format!("加载 UnlockerStub.dll 失败：{e}"))?;

            let proc_addr = GetProcAddress(hmod, PCSTR(b"WndProc\0".as_ptr()));
            let Some(wnd_proc_fn) = proc_addr else {
                let _ = FreeLibrary(hmod);
                return Err("在 UnlockerStub.dll 中未找到 WndProc 导出函数".to_string());
            };

            let thread_id = GetWindowThreadProcessId(hwnd, None);
            if thread_id == 0 {
                let _ = FreeLibrary(hmod);
                return Err("无法获取游戏窗口线程 ID".to_string());
            }

            type WndProcHookFn = unsafe extern "system" fn(
                i32,
                WPARAM,
                LPARAM,
            ) -> windows::Win32::Foundation::LRESULT;
            let hook_proc: HOOKPROC = Some(std::mem::transmute::<
                unsafe extern "system" fn() -> isize,
                WndProcHookFn,
            >(wnd_proc_fn));
            let hook = SetWindowsHookExW(WH_GETMESSAGE, hook_proc, Some(hmod.into()), thread_id)
                .map_err(|e| {
                    let _ = FreeLibrary(hmod);
                    format!("安装窗口钩子失败（请确认以管理员身份运行）：{e}")
                })?;

            let post_res = PostThreadMessageW(thread_id, WM_NULL, WPARAM(0), LPARAM(0));
            if post_res.is_err() {
                let _ = UnhookWindowsHookEx(hook);
                let _ = FreeLibrary(hmod);
                return Err("唤醒游戏窗口线程失败".to_string());
            }

            // UnlockerStub.dll pins itself in the game process via LdrAddRefDll(1, ...)
            // before publishing IPC_STATUS_READY, so unhooking and freeing our local copy is safe.
            let mut result = Err("等待 UnlockerStub.dll 响应超时".to_string());
            for _ in 0..80 {
                match read_status(view) {
                    IPC_STATUS_READY => {
                        result = Ok(format!("已开启帧率解锁（目标 {} FPS）", settings.target_fps));
                        break;
                    }
                    IPC_STATUS_ERROR => {
                        result = Err("解帧组件初始化失败，可能游戏版本更新导致特征码失效".to_string());
                        break;
                    }
                    _ => std::thread::sleep(Duration::from_millis(250)),
                }
            }

            let _ = UnhookWindowsHookEx(hook);
            let _ = FreeLibrary(hmod);
            result
        }
    }
}

#[cfg(not(windows))]
mod ipc {
    use super::*;
    pub fn find_game_pid() -> Option<u32> {
        None
    }
    pub fn sync_live_settings(_settings: &FpsUnlockSettings) {}
    pub fn attach_stub(
        _dll_path: &Path,
        _settings: &FpsUnlockSettings,
        _pre_launch_pid: Option<u32>,
    ) -> Result<String, String> {
        Err("当前系统暂不支持帧率解锁".to_string())
    }
}

pub(crate) fn current_game_pid() -> Option<u32> {
    ipc::find_game_pid()
}

fn emit_runtime_event(app: &tauri::AppHandle, level: &str, message: String) {
    let _ = app.emit(
        "fps-unlock-status",
        FpsRuntimeEvent {
            level: level.to_string(),
            message,
        },
    );
}

pub(crate) struct FpsLaunchOutcome {
    pub message: Option<String>,
    pub warning: bool,
    pub attached_async: bool,
}

/// Validates preconditions and starts background attachment if FPS unlock is enabled.
/// When `exit_after_attach` is true, exits the launcher shortly after injection succeeds.
pub(crate) fn maybe_start_fps_unlocker(
    app: &tauri::AppHandle,
    pre_launch_pid: Option<u32>,
    exit_after_attach: bool,
) -> FpsLaunchOutcome {
    let stored = read_stored_settings(app);
    let fps_settings = stored.fps_unlock.sanitize();
    if !fps_settings.enabled {
        return FpsLaunchOutcome {
            message: None,
            warning: false,
            attached_async: false,
        };
    }

    let Ok(dll_path) = stub_dll_path(app) else {
        return FpsLaunchOutcome {
            message: Some("无法定位解帧组件目录".to_string()),
            warning: true,
            attached_async: false,
        };
    };
    if !dll_path.is_file() {
        return FpsLaunchOutcome {
            message: Some("尚未下载 UnlockerStub.dll，请前往「扩展工具」检查更新".to_string()),
            warning: true,
            attached_async: false,
        };
    }

    if !is_process_elevated() {
        return FpsLaunchOutcome {
            message: Some("开启解帧需要管理员权限，请以管理员身份运行启动器".to_string()),
            warning: true,
            attached_async: false,
        };
    }

    if ATTACH_IN_PROGRESS
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return FpsLaunchOutcome {
            message: Some("正在附加解帧组件，请稍候…".to_string()),
            warning: false,
            attached_async: true,
        };
    }

    let target_fps = fps_settings.target_fps;
    let app_handle = app.clone();
    std::thread::spawn(move || {
        let _guard = FlagResetGuard(&ATTACH_IN_PROGRESS);
        match ipc::attach_stub(&dll_path, &fps_settings, pre_launch_pid) {
            Ok(msg) => {
                emit_runtime_event(&app_handle, "success", msg);
                if exit_after_attach {
                    std::thread::sleep(Duration::from_millis(300));
                    app_handle.exit(0);
                }
            }
            Err(err) => emit_runtime_event(&app_handle, "error", err),
        }
    });

    FpsLaunchOutcome {
        message: Some(format!("正在附加解帧（{target_fps} FPS）…")),
        warning: false,
        attached_async: true,
    }
}

#[tauri::command]
pub fn get_fps_unlock_state(app: tauri::AppHandle) -> FpsUnlockState {
    let stored = read_stored_settings(&app);
    FpsUnlockState {
        settings: stored.fps_unlock.sanitize(),
        stub: read_local_stub_info(&app),
        stub_ready: is_stub_file_ready(&app),
        is_elevated: is_process_elevated(),
    }
}

#[tauri::command]
pub fn save_fps_unlock_settings(
    app: tauri::AppHandle,
    settings: FpsUnlockSettings,
) -> Result<FpsUnlockState, String> {
    let sanitized = settings.sanitize();
    with_settings_lock(|| {
        let mut stored = read_stored_settings(&app);
        stored.fps_unlock = sanitized.clone();
        write_stored_settings(&app, &stored)
    })?;

    if sanitized.enabled {
        ipc::sync_live_settings(&sanitized);
    }

    Ok(FpsUnlockState {
        settings: sanitized,
        stub: read_local_stub_info(&app),
        stub_ready: is_stub_file_ready(&app),
        is_elevated: is_process_elevated(),
    })
}

#[tauri::command]
pub async fn check_and_update_unlocker_stub(
    app: tauri::AppHandle,
) -> Result<StubUpdateResult, String> {
    if UPDATE_IN_PROGRESS
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(StubUpdateResult {
            status: "error".to_string(),
            stub: read_local_stub_info(&app),
            stub_ready: is_stub_file_ready(&app),
            message: "正在检查更新，请稍候…".to_string(),
        });
    }
    let _guard = FlagResetGuard(&UPDATE_IN_PROGRESS);

    let current_stub = read_local_stub_info(&app);
    let current_ready = is_stub_file_ready(&app);

    let client = reqwest::Client::builder()
        .user_agent("astra-launcher")
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("初始化网络客户端失败：{e}"))?;

    let resp = client
        .get(STUB_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("检查解帧组件更新失败：{e}"))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(StubUpdateResult {
            status: "error".to_string(),
            stub: current_stub,
            stub_ready: current_ready,
            message: "尚未在 GitHub Release 找到 UnlockerStub.dll，请先运行同步构建 Workflow"
                .to_string(),
        });
    }

    if !resp.status().is_success() {
        return Ok(StubUpdateResult {
            status: "error".to_string(),
            stub: current_stub,
            stub_ready: current_ready,
            message: format!("检查更新失败（HTTP {}）", resp.status().as_u16()),
        });
    }

    let manifest_text = resp
        .text()
        .await
        .map_err(|e| format!("读取版本清单失败：{e}"))?;
    let manifest: RemoteStubManifest =
        serde_json::from_str(manifest_text.trim_start_matches('\u{feff}'))
            .map_err(|e| format!("解析版本清单失败：{e}"))?;

    if !manifest.download_url.starts_with(EXPECTED_DOWNLOAD_PREFIX) {
        return Err("版本清单中的下载地址不受信任".to_string());
    }

    if manifest.size > MAX_STUB_SIZE as u64 {
        return Err("版本清单声明的文件大小异常".to_string());
    }

    let target_dll = stub_dll_path(&app)?;
    let already_latest = current_ready
        && current_stub.as_ref().is_some_and(|local| {
            local.upstream_commit == manifest.upstream_commit
                && local.sha256.eq_ignore_ascii_case(&manifest.sha256)
        })
        && local_file_matches_sha256(&target_dll, &manifest.sha256);

    if already_latest {
        return Ok(StubUpdateResult {
            status: "upToDate".to_string(),
            stub: current_stub,
            stub_ready: true,
            message: format!("当前已是最新版本（{}）", manifest.version),
        });
    }

    let download_client = reqwest::Client::builder()
        .user_agent("astra-launcher")
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("初始化下载客户端失败：{e}"))?;

    let dll_resp = download_client
        .get(&manifest.download_url)
        .send()
        .await
        .map_err(|e| format!("下载 UnlockerStub.dll 失败：{e}"))?;

    if !dll_resp.status().is_success() {
        return Err(format!(
            "下载 UnlockerStub.dll 失败（HTTP {}）",
            dll_resp.status().as_u16()
        ));
    }

    let bytes = dll_resp
        .bytes()
        .await
        .map_err(|e| format!("读取下载内容失败：{e}"))?;

    if bytes.is_empty() || bytes.len() > MAX_STUB_SIZE {
        return Err("下载的 UnlockerStub.dll 文件大小异常".to_string());
    }

    if manifest.size > 0 && bytes.len() as u64 != manifest.size {
        return Err("下载文件大小与版本清单不匹配，已放弃更新".to_string());
    }

    if !verify_pe_x64(&bytes) {
        return Err("下载的文件不是有效的 x64 DLL".to_string());
    }

    let actual_sha256 = hex::encode(Sha256::digest(&bytes));
    if !actual_sha256.eq_ignore_ascii_case(&manifest.sha256) {
        return Err("UnlockerStub.dll SHA-256 校验失败，已放弃更新".to_string());
    }

    let dir = unlocker_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建组件目录：{e}"))?;
    let target_path = dir.join(STUB_FILENAME);
    let tmp_path = dir.join(format!("{STUB_FILENAME}.tmp"));

    fs::write(&tmp_path, &bytes).map_err(|e| format!("写入临时文件失败：{e}"))?;
    replace_file_atomic(&tmp_path, &target_path)?;

    let updated_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let new_info = LocalStubInfo {
        version: manifest.version.clone(),
        upstream_commit: manifest.upstream_commit,
        sha256: actual_sha256,
        size: bytes.len() as u64,
        built_at: manifest.built_at,
        updated_at,
    };
    write_local_stub_info(&app, &new_info)?;

    Ok(StubUpdateResult {
        status: "updated".to_string(),
        stub: Some(new_info),
        stub_ready: true,
        message: format!("已下载并更新至 {}", manifest.version),
    })
}
