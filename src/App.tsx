import { useCallback, useEffect, useRef, useState } from "react";
import { BackgroundCarousel } from "@/components/launcher/BackgroundCarousel";
import { BottomPanels } from "@/components/launcher/BottomPanels";
import { SettingsPanel } from "@/components/launcher/SettingsPanel";
import { Sidebar, type NavKey } from "@/components/launcher/Sidebar";
import { ToolsPanel } from "@/components/launcher/ToolsPanel";
import { WindowControls } from "@/components/launcher/WindowControls";
import { useFpsUnlock } from "@/hooks/useFpsUnlock";
import { useGameSettings } from "@/hooks/useGameSettings";
import { useLauncherBackgrounds } from "@/hooks/useLauncherBackgrounds";

type LaunchNotice = { type: "success" | "error" | "info"; message: string };
type SettingsNotice = { type: "success" | "error" | "info"; message: string };

interface FpsRuntimeEvent {
  level: "info" | "success" | "error";
  message: string;
}

export function App() {
  const [activeNav, setActiveNav] = useState<NavKey>("home");
  const { imageUrl, handleImageError } = useLauncherBackgrounds();
  const {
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
  } = useGameSettings();
  const fpsUnlock = useFpsUnlock();

  const [launchNotice, setLaunchNotice] = useState<LaunchNotice | null>(null);
  const [settingsNotice, setSettingsNotice] = useState<SettingsNotice | null>(
    null
  );
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
      }
    };
  }, []);

  const showLaunchNotice = useCallback(
    (next: LaunchNotice, autoClearMs: number) => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
      setLaunchNotice(next);
      launchTimerRef.current = window.setTimeout(() => {
        setLaunchNotice(null);
        launchTimerRef.current = null;
      }, autoClearMs);
    },
    []
  );

  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | null = null;
    let cancelled = false;

    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const stop = await listen<FpsRuntimeEvent>(
          "fps-unlock-status",
          (event) => {
            const payload = event.payload;
            if (!payload) return;
            showLaunchNotice(
              {
                type: payload.level,
                message: payload.message,
              },
              payload.level === "error" ? 6500 : 4500
            );
          }
        );
        if (cancelled) {
          stop();
        } else {
          unlisten = stop;
        }
      } catch {
        // Ignore event subscription errors
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isTauri, showLaunchNotice]);

  const handleSelectNav = useCallback((key: NavKey) => {
    setActiveNav(key);
    setLaunchNotice(null);
  }, []);

  const handleClearSettingsNotice = useCallback(() => {
    setSettingsNotice(null);
  }, []);

  const handleLaunchGame = useCallback(async () => {
    if (isTauri && settings && !settings.validation.valid) {
      setSettingsNotice({
        type: "info",
        message: settings.gameDir
          ? `${settings.validation.message}，请重新选择游戏启动目录`
          : "尚未配置游戏启动目录，请先选择目录后再启动游戏",
      });
      setActiveNav("settings");
      return;
    }

    try {
      const result = await launchGame();
      if (result.fpsWarning && result.fpsMessage) {
        showLaunchNotice(
          { type: "error", message: `游戏已启动，但${result.fpsMessage}` },
          6500
        );
      } else if (result.fpsMessage) {
        showLaunchNotice(
          { type: "info", message: result.fpsMessage },
          4500
        );
      } else if (result.closing) {
        showLaunchNotice(
          {
            type: "success",
            message: `已启动原神（${result.clientLabel}），即将关闭启动器`,
          },
          4000
        );
      } else {
        showLaunchNotice(
          { type: "success", message: `已启动原神（${result.clientLabel}）` },
          4000
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "启动游戏失败，请稍后重试";
      showLaunchNotice({ type: "error", message }, 6000);
    }
  }, [isTauri, launchGame, settings, showLaunchNotice]);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-background">
      {/* Frameless Window Drag Bar & Minimal Top-Right Controls */}
      <WindowControls />

      {/* Left Navigation Sidebar with seamless edge-mirrored ambient background */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        imageUrl={imageUrl}
      />

      {/* Right Main Canvas: Full unobstructed official wallpaper + view content */}
      <main className="relative z-10 flex h-full flex-1 flex-col justify-end overflow-hidden bg-background">
        {/* Session background wallpaper confined strictly to the right canvas */}
        <BackgroundCarousel
          imageUrl={imageUrl}
          onImageError={handleImageError}
        />

        {activeNav === "settings" ? (
          <SettingsPanel
            isTauri={isTauri}
            settings={settings}
            loading={loading}
            saving={saving}
            initialNotice={settingsNotice}
            onClearInitialNotice={handleClearSettingsNotice}
            onRefresh={refreshSettings}
            onSaveDir={saveGameDir}
            onResetDir={resetGameDir}
            onSaveCloseAfterLaunch={saveCloseAfterLaunch}
          />
        ) : activeNav === "tools" ? (
          <ToolsPanel
            isTauri={fpsUnlock.isTauri}
            state={fpsUnlock.state}
            loading={fpsUnlock.loading}
            checkingUpdate={fpsUnlock.checkingUpdate}
            updateNotice={fpsUnlock.updateNotice}
            onPatchSettings={fpsUnlock.patchSettings}
            onCheckUpdate={() => fpsUnlock.checkForUpdate({ silent: false })}
          />
        ) : (
          <>
            {/* Very light bottom air haze so floating card shadows read gently without blocking glass translucency */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[160px]"
              style={{
                background:
                  "linear-gradient(180deg, rgba(240, 244, 252, 0) 0%, rgba(235, 240, 250, 0.08) 55%, rgba(230, 236, 248, 0.18) 100%)",
              }}
            />

            {/* Bottom 3-Column Luminous Frosted Glass Cards */}
            <BottomPanels
              gameSettings={settings}
              launching={launching}
              launchNotice={launchNotice}
              onLaunch={handleLaunchGame}
              onOpenSettings={() => handleSelectNav("settings")}
            />
          </>
        )}
      </main>
    </div>
  );
}

export default App;
