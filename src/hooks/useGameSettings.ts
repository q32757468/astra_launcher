import { useCallback, useEffect, useState } from "react";

export type GameDirSource = "manual" | "registry" | "none";

export interface GameDirValidation {
  valid: boolean;
  client: string | null;
  clientLabel: string | null;
  exeName: string | null;
  exePath: string | null;
  dataDirExists: boolean;
  message: string;
}

export interface DetectedInstall {
  installDir: string;
  client: string;
  clientLabel: string;
  exeName: string;
  sourceLabel: string;
}

export interface GameSettingsState {
  gameDir: string | null;
  source: GameDirSource;
  closeAfterLaunch: boolean;
  validation: GameDirValidation;
  detectedInstalls: DetectedInstall[];
}

export interface LaunchResult {
  exePath: string;
  clientLabel: string;
  fpsMessage?: string | null;
  fpsWarning?: boolean;
  closing?: boolean;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function toErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "操作失败，请稍后重试";
}

export function useGameSettings() {
  const isTauri = isTauriRuntime();
  const [settings, setSettings] = useState<GameSettingsState | null>(null);
  const [loading, setLoading] = useState<boolean>(isTauri);
  const [saving, setSaving] = useState<boolean>(false);
  const [launching, setLaunching] = useState<boolean>(false);

  const refreshSettings = useCallback(async () => {
    if (!isTauri) {
      setLoading(false);
      return null;
    }
    setLoading(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const next = await invoke<GameSettingsState>("get_game_settings");
      setSettings(next);
      return next;
    } finally {
      setLoading(false);
    }
  }, [isTauri]);

  useEffect(() => {
    if (!isTauri) return;
    void refreshSettings().catch(() => {
      // Errors are surfaced via user interactions in settings or launch flow
    });
  }, [isTauri, refreshSettings]);

  const saveGameDir = useCallback(
    async (dir: string): Promise<GameSettingsState> => {
      if (!isTauri) {
        throw new Error("浏览器预览模式不支持保存游戏启动目录");
      }
      setSaving(true);
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const next = await invoke<GameSettingsState>("set_game_dir", { dir });
        setSettings(next);
        return next;
      } catch (err) {
        throw new Error(toErrorMessage(err));
      } finally {
        setSaving(false);
      }
    },
    [isTauri]
  );

  const resetGameDir = useCallback(async (): Promise<GameSettingsState> => {
    if (!isTauri) {
      throw new Error("浏览器预览模式不支持读取注册表");
    }
    setSaving(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const next = await invoke<GameSettingsState>("reset_game_dir");
      setSettings(next);
      return next;
    } catch (err) {
      throw new Error(toErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }, [isTauri]);

  const saveCloseAfterLaunch = useCallback(
    async (enabled: boolean): Promise<GameSettingsState> => {
      if (!isTauri) {
        throw new Error("浏览器预览模式不支持保存启动设置");
      }
      setSettings((prev) =>
        prev ? { ...prev, closeAfterLaunch: enabled } : prev
      );
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const next = await invoke<GameSettingsState>("set_close_after_launch", {
          enabled,
        });
        setSettings(next);
        return next;
      } catch (err) {
        setSettings((prev) =>
          prev ? { ...prev, closeAfterLaunch: !enabled } : prev
        );
        throw new Error(toErrorMessage(err));
      }
    },
    [isTauri]
  );

  const launchGame = useCallback(async (): Promise<LaunchResult> => {
    if (!isTauri) {
      throw new Error("浏览器预览模式不支持启动游戏");
    }
    setLaunching(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke<LaunchResult>("launch_game");
    } catch (err) {
      throw new Error(toErrorMessage(err));
    } finally {
      setLaunching(false);
    }
  }, [isTauri]);

  return {
    isTauri,
    settings,
    loading,
    saving,
    launching,
    refreshSettings,
    saveGameDir,
    resetGameDir,
    saveCloseAfterLaunch,
    launchGame,
  };
}
