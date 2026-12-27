import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriRuntime } from "./useGameSettings";

export interface FpsUnlockSettings {
  enabled: boolean;
  targetFps: number;
  powerSave: boolean;
}

export interface LocalStubInfo {
  version: string;
  upstreamCommit: string;
  sha256: string;
  size: number;
  builtAt: string;
  updatedAt: number;
}

export interface FpsUnlockState {
  settings: FpsUnlockSettings;
  stub: LocalStubInfo | null;
  stubReady: boolean;
  isElevated: boolean;
}

export interface StubUpdateResult {
  status: "upToDate" | "updated" | "error";
  stub: LocalStubInfo | null;
  stubReady: boolean;
  message: string;
}

export interface FpsUpdateNotice {
  type: "success" | "error" | "info";
  message: string;
}

const DEFAULT_SETTINGS: FpsUnlockSettings = {
  enabled: false,
  targetFps: 120,
  powerSave: false,
};

let autoCheckStarted = false;

function clampFps(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SETTINGS.targetFps;
  return Math.min(1000, Math.max(10, Math.round(value)));
}

function toErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "操作失败，请稍后重试";
}

export function useFpsUnlock() {
  const isTauri = isTauriRuntime();
  const [state, setState] = useState<FpsUnlockState>({
    settings: DEFAULT_SETTINGS,
    stub: null,
    stubReady: false,
    isElevated: false,
  });
  const [loading, setLoading] = useState<boolean>(isTauri);
  const [savingCount, setSavingCount] = useState<number>(0);
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateNotice, setUpdateNotice] = useState<FpsUpdateNotice | null>(null);

  const latestSettingsRef = useRef<FpsUnlockSettings>(DEFAULT_SETTINGS);
  const committedSettingsRef = useRef<FpsUnlockSettings>(DEFAULT_SETTINGS);

  const loadState = useCallback(async (isCancelled?: () => boolean) => {
    if (!isTauri) {
      if (!isCancelled?.()) setLoading(false);
      return null;
    }
    if (!isCancelled?.()) setLoading(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const next = await invoke<FpsUnlockState>("get_fps_unlock_state");
      if (!isCancelled?.()) {
        latestSettingsRef.current = next.settings;
        committedSettingsRef.current = next.settings;
        setState(next);
      }
      return next;
    } finally {
      if (!isCancelled?.()) setLoading(false);
    }
  }, [isTauri]);

  const checkForUpdate = useCallback(
    async (opts?: { silent?: boolean }): Promise<StubUpdateResult | null> => {
      if (!isTauri) return null;
      setCheckingUpdate(true);
      if (!opts?.silent) {
        setUpdateNotice({ type: "info", message: "正在检查更新…" });
      }
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const result = await invoke<StubUpdateResult>(
          "check_and_update_unlocker_stub"
        );
        setState((prev) => ({
          ...prev,
          stub: result.stub,
          stubReady: result.stubReady,
        }));

        if (result.status === "updated") {
          setUpdateNotice({ type: "success", message: result.message });
        } else if (result.status === "upToDate") {
          if (!opts?.silent) {
            setUpdateNotice({ type: "success", message: result.message });
          }
        } else {
          setUpdateNotice({ type: "error", message: result.message });
        }
        return result;
      } catch (err) {
        const message = toErrorMessage(err);
        setUpdateNotice({ type: "error", message });
        return null;
      } finally {
        setCheckingUpdate(false);
      }
    },
    [isTauri]
  );

  useEffect(() => {
    if (!isTauri) return;
    let cancelled = false;

    void (async () => {
      try {
        await loadState(() => cancelled);
      } catch {
        // Ignore initial load error; UI still renders defaults
      }

      if (!autoCheckStarted) {
        autoCheckStarted = true;
        await checkForUpdate({ silent: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isTauri, loadState, checkForUpdate]);

  const patchSettings = useCallback(
    async (partial: Partial<FpsUnlockSettings>): Promise<FpsUnlockState> => {
      const merged: FpsUnlockSettings = {
        ...latestSettingsRef.current,
        ...partial,
      };
      const sanitized: FpsUnlockSettings = {
        ...merged,
        targetFps: clampFps(merged.targetFps),
      };

      latestSettingsRef.current = sanitized;
      setState((prev) => ({ ...prev, settings: sanitized }));

      if (!isTauri) {
        committedSettingsRef.current = sanitized;
        return {
          settings: sanitized,
          stub: null,
          stubReady: false,
          isElevated: false,
        };
      }

      setSavingCount((count) => count + 1);
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const updated = await invoke<FpsUnlockState>("save_fps_unlock_settings", {
          settings: sanitized,
        });
        committedSettingsRef.current = updated.settings;
        // Preserve any newer optimistic changes made while this IPC call was in flight
        if (
          latestSettingsRef.current.enabled === sanitized.enabled &&
          latestSettingsRef.current.targetFps === sanitized.targetFps &&
          latestSettingsRef.current.powerSave === sanitized.powerSave
        ) {
          latestSettingsRef.current = updated.settings;
          setState(updated);
        } else {
          setState((prev) => ({
            ...prev,
            stub: updated.stub,
            stubReady: updated.stubReady,
            isElevated: updated.isElevated,
          }));
        }
        return updated;
      } catch (err) {
        const fallback = committedSettingsRef.current;
        latestSettingsRef.current = fallback;
        setState((prev) => ({ ...prev, settings: fallback }));
        throw new Error(toErrorMessage(err));
      } finally {
        setSavingCount((count) => Math.max(0, count - 1));
      }
    },
    [isTauri]
  );

  return {
    isTauri,
    state,
    loading,
    saving: savingCount > 0,
    checkingUpdate,
    updateNotice,
    patchSettings,
    checkForUpdate,
  };
}
