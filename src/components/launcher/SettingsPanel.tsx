import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FolderOpen,
  Info,
  RotateCcw,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { GameSettingsState } from "@/hooks/useGameSettings";
import { ToggleSwitch } from "./ToggleSwitch";
import { cn } from "@/lib/utils";

interface Notice {
  type: "success" | "error" | "info";
  message: string;
}

interface SettingsPanelProps {
  isTauri: boolean;
  settings: GameSettingsState | null;
  loading: boolean;
  saving: boolean;
  initialNotice?: Notice | null;
  onClearInitialNotice?: () => void;
  onRefresh: () => Promise<GameSettingsState | null>;
  onSaveDir: (dir: string) => Promise<GameSettingsState>;
  onResetDir: () => Promise<GameSettingsState>;
  onSaveCloseAfterLaunch: (enabled: boolean) => Promise<GameSettingsState>;
}

const SOURCE_BADGE: Partial<
  Record<GameSettingsState["source"], { label: string; className: string }>
> = {
  manual: {
    label: "手动指定",
    className: "border-slate-400/30 bg-white/65 text-secondary-foreground",
  },
  none: {
    label: "未检测到目录",
    className: "border-amber-500/30 bg-amber-50/80 text-amber-800",
  },
};

function normalizeForCompare(value: string): string {
  return value
    .trim()
    .replace(/^"+|"+$/g, "")
    .replace(/\//g, "\\")
    .replace(/\\+$/, "");
}

export function SettingsPanel({
  isTauri,
  settings,
  loading,
  saving,
  initialNotice,
  onClearInitialNotice,
  onRefresh,
  onSaveDir,
  onResetDir,
  onSaveCloseAfterLaunch,
}: SettingsPanelProps) {
  const [draftDir, setDraftDir] = useState(settings?.gameDir ?? "");
  const [notice, setNotice] = useState<Notice | null>(initialNotice ?? null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftDir(settings?.gameDir ?? "");
  }, [settings?.gameDir]);

  useEffect(() => {
    if (initialNotice) {
      setNotice(initialNotice);
      onClearInitialNotice?.();
    }
  }, [initialNotice, onClearInitialNotice]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showNotice = (next: Notice, autoClearMs?: number) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setNotice(next);
    if (autoClearMs) {
      timerRef.current = window.setTimeout(() => {
        setNotice(null);
        timerRef.current = null;
      }, autoClearMs);
    }
  };

  const isDirty =
    normalizeForCompare(draftDir) !==
    normalizeForCompare(settings?.gameDir ?? "");

  const handleBrowse = async () => {
    if (!isTauri || saving) return;
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        directory: true,
        multiple: false,
        title: "选择原神游戏启动目录",
        defaultPath: settings?.gameDir || undefined,
      });

      if (!selected || Array.isArray(selected)) return;

      setDraftDir(selected);
      const updated = await onSaveDir(selected);
      showNotice(
        {
          type: "success",
          message: `已保存游戏启动目录（${updated.validation.clientLabel ?? "已验证"}）`,
        },
        3500
      );
    } catch (err) {
      showNotice({
        type: "error",
        message: err instanceof Error ? err.message : "选择目录失败",
      });
    }
  };

  const handleSaveDraft = async () => {
    if (!isTauri || saving) return;
    const trimmed = draftDir.trim();
    if (!trimmed) {
      showNotice({ type: "error", message: "请输入或选择有效的游戏启动目录" });
      return;
    }
    try {
      const updated = await onSaveDir(trimmed);
      setDraftDir(updated.gameDir ?? trimmed);
      showNotice(
        {
          type: "success",
          message: `已保存游戏启动目录（${updated.validation.clientLabel ?? "已验证"}）`,
        },
        3500
      );
    } catch (err) {
      showNotice({
        type: "error",
        message: err instanceof Error ? err.message : "保存目录失败",
      });
    }
  };

  const handleResetOrRefresh = async () => {
    if (!isTauri || saving) return;
    try {
      if (settings?.source === "manual") {
        const updated = await onResetDir();
        setDraftDir(updated.gameDir ?? "");
        if (updated.gameDir) {
          showNotice({ type: "success", message: "已恢复默认目录" }, 3500);
        } else {
          showNotice({
            type: "info",
            message: "已清除手动设置，未检测到默认游戏目录",
          });
        }
      } else {
        const updated = await onRefresh();
        setDraftDir(updated?.gameDir ?? "");
        if (updated?.gameDir) {
          showNotice({ type: "success", message: "检测完成" }, 3500);
        } else {
          showNotice({
            type: "info",
            message: "检测完成，未检测到游戏目录，请手动选择",
          });
        }
      }
    } catch (err) {
      showNotice({
        type: "error",
        message: err instanceof Error ? err.message : "检测失败",
      });
    }
  };

  const handleSelectCandidate = async (installDir: string) => {
    if (!isTauri || saving) return;
    try {
      setDraftDir(installDir);
      const updated = await onSaveDir(installDir);
      showNotice(
        {
          type: "success",
          message: `已切换至 ${updated.validation.clientLabel ?? "所选"} 目录`,
        },
        3000
      );
    } catch (err) {
      showNotice({
        type: "error",
        message: err instanceof Error ? err.message : "切换目录失败",
      });
    }
  };

  const handleToggleCloseAfterLaunch = async (enabled: boolean) => {
    if (!isTauri) return;
    try {
      await onSaveCloseAfterLaunch(enabled);
    } catch (err) {
      showNotice({
        type: "error",
        message: err instanceof Error ? err.message : "保存启动设置失败",
      });
    }
  };

  const badge = settings ? SOURCE_BADGE[settings.source] : null;
  const showCandidates =
    settings &&
    settings.detectedInstalls.length > 0 &&
    (settings.detectedInstalls.length > 1 || settings.source === "manual");

  return (
    <section
      aria-label="系统设置"
      className="relative z-10 flex h-full w-full flex-col overflow-hidden px-5 pt-11 pb-5"
    >
      <Card className="glass-card flex h-full w-full flex-1 flex-col gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent py-0 text-card-foreground shadow-none">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 px-8 py-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-[19px] font-medium tracking-[0.01em] text-foreground">
              系统设置
            </h1>
            <span className="font-latin-sans text-[11px] font-normal tracking-[0.06em] text-muted-foreground">
              / SETTINGS
            </span>
          </div>

          {badge && (
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-3 py-1 text-[11.5px] font-medium",
                badge.className
              )}
            >
              {badge.label}
            </span>
          )}
        </div>

        <Separator className="bg-border" />

        {/* Scrollable Full-Window Content */}
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-8 py-6">
          {!isTauri && (
            <div className="flex items-center gap-2.5 rounded-[12px] border border-amber-500/25 bg-amber-50/75 px-4 py-3 text-[12.5px] text-amber-800">
              <Info className="size-4 shrink-0" />
              <span>
                当前处于浏览器预览模式，注册表读取、目录选择与启动游戏请在桌面端窗口中使用。
              </span>
            </div>
          )}

          {/* Game Launch Directory */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-1.5">
              <h2 className="text-[15px] font-medium tracking-[0.01em] text-foreground">
                游戏启动目录
              </h2>
              <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
                / GAME DIRECTORY
              </span>
            </div>

            <div className="flex flex-col gap-4 rounded-[12px] border border-border bg-white/55 px-5 py-5">
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                启动原神时将从此目录调用游戏程序。默认自动检测本地安装路径，也可以手动选择或粘贴目录路径。
              </p>

              {/* Path Input + Browse Button */}
              <div className="flex items-center gap-2.5">
                <input
                  type="text"
                  value={draftDir}
                  onChange={(e) => {
                    setDraftDir(e.target.value);
                    if (notice?.type === "error") setNotice(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && isDirty) {
                      void handleSaveDraft();
                    }
                  }}
                  disabled={!isTauri || loading || saving}
                  placeholder={
                    loading
                      ? "正在检测默认目录…"
                      : "例如：D:\\HoYoPlay\\games\\Genshin Impact game"
                  }
                  aria-label="游戏启动目录路径"
                  className="select-text h-10 flex-1 rounded-[10px] border border-input bg-white/80 px-3.5 text-[13px] text-foreground placeholder:text-muted-foreground/70 transition-colors outline-none focus:border-primary/60 focus:bg-white/95 focus:ring-2 focus:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-65"
                />

                <Button
                  type="button"
                  onClick={handleBrowse}
                  disabled={!isTauri || loading || saving}
                  className="h-10 shrink-0 cursor-pointer rounded-[10px] bg-primary px-4 text-[13px] font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/92"
                >
                  <FolderOpen className="size-4 stroke-[1.75]" />
                  <span>选择目录</span>
                </Button>
              </div>

              {/* Validation / Action Feedback + Secondary Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-1.5 text-[12px]">
                  {notice ? (
                    <>
                      {notice.type === "success" && (
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                      )}
                      {notice.type === "error" && (
                        <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                      )}
                      {notice.type === "info" && (
                        <Info className="size-3.5 shrink-0 text-primary" />
                      )}
                      <span
                        className={cn(
                          "truncate",
                          notice.type === "success" && "text-emerald-700",
                          notice.type === "error" && "text-destructive",
                          notice.type === "info" && "text-secondary-foreground"
                        )}
                        title={notice.message}
                      >
                        {notice.message}
                      </span>
                    </>
                  ) : loading ? (
                    <span className="text-muted-foreground">
                      正在检测目录状态…
                    </span>
                  ) : settings ? (
                    <>
                      {settings.validation.valid ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                      ) : (
                        <AlertCircle className="size-3.5 shrink-0 text-amber-600" />
                      )}
                      <span
                        className={cn(
                          "truncate",
                          settings.validation.valid
                            ? "text-secondary-foreground"
                            : "text-amber-700"
                        )}
                      >
                        {settings.validation.message}
                      </span>
                    </>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {isDirty && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSaveDraft}
                      disabled={!isTauri || saving}
                      className="h-8 cursor-pointer rounded-[8px] border-primary/30 bg-white/80 px-3 text-[12px] text-primary hover:bg-white hover:text-primary"
                    >
                      <Save className="size-3.5 stroke-[1.75]" />
                      <span>保存路径</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetOrRefresh}
                    disabled={!isTauri || loading || saving}
                    className="h-8 cursor-pointer rounded-[8px] px-2.5 text-[12px] text-tertiary-foreground hover:bg-accent/70 hover:text-foreground"
                  >
                    <RotateCcw className="size-3.5 stroke-[1.65]" />
                    <span>
                      {settings?.source === "manual"
                        ? "恢复默认目录"
                        : "重新检测"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Detected Candidates */}
          {showCandidates && settings && (
            <div className="flex flex-col gap-3">
              <span className="text-[13px] font-medium text-secondary-foreground">
                检测到的安装目录
              </span>
              <div className="flex flex-col gap-2">
                {settings.detectedInstalls.map((item) => {
                  const isCurrent =
                    normalizeForCompare(settings.gameDir ?? "").toLowerCase() ===
                    normalizeForCompare(item.installDir).toLowerCase();
                  return (
                    <button
                      key={item.installDir}
                      type="button"
                      onClick={() => handleSelectCandidate(item.installDir)}
                      disabled={saving || isCurrent}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors",
                        isCurrent
                          ? "cursor-default border-primary/25 bg-primary/8"
                          : "border-border bg-white/55 hover:border-primary/30 hover:bg-white/80"
                      )}
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[12.5px] font-medium text-foreground">
                            {item.clientLabel} · {item.exeName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {item.sourceLabel}
                          </span>
                        </div>
                        <span className="select-text truncate text-[12px] text-muted-foreground">
                          {item.installDir}
                        </span>
                      </div>
                      {isCurrent ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-primary">
                          <Check className="size-3.5" />
                          当前使用
                        </span>
                      ) : (
                        <span className="shrink-0 text-[12px] font-medium text-primary/90">
                          使用此目录
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Launch Behavior */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-1.5">
              <h2 className="text-[15px] font-medium tracking-[0.01em] text-foreground">
                启动行为
              </h2>
              <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
                / LAUNCH BEHAVIOR
              </span>
            </div>

            <div className="flex flex-col overflow-hidden rounded-[12px] border border-border bg-white/55">
              <div className="flex items-center justify-between gap-6 px-5 py-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13.5px] font-medium text-foreground">
                    启动游戏后自动关闭启动器
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    默认关闭。开启后，成功启动游戏将自动退出启动器；若同时开启了帧率解锁，将在解帧组件附加完成后再自动关闭。
                  </span>
                </div>
                <ToggleSwitch
                  checked={settings?.closeAfterLaunch ?? false}
                  disabled={!isTauri || loading}
                  label="启动游戏后自动关闭启动器"
                  onChange={(enabled) =>
                    void handleToggleCloseAfterLaunch(enabled)
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}
