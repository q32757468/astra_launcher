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
  return value.trim().replace(/^"+|"+$/g, "").replace(/\//g, "\\").replace(/\\+$/, "");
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
          showNotice(
            { type: "success", message: "已恢复为注册表默认目录" },
            3500
          );
        } else {
          showNotice({
            type: "info",
            message: "已清除手动设置，未在注册表中检测到游戏目录",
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
        message: err instanceof Error ? err.message : "读取注册表失败",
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

  const badge = settings ? SOURCE_BADGE[settings.source] : null;
  const showCandidates =
    settings &&
    settings.detectedInstalls.length > 0 &&
    (settings.detectedInstalls.length > 1 || settings.source === "manual");

  return (
    <section
      aria-label="系统设置"
      className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-8 pt-12 pb-8"
    >
      <div className="mx-auto my-auto flex w-full max-w-[760px] flex-col">
        <Card className="glass-card gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent px-7 py-6 text-card-foreground shadow-none">
          {/* Header */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-baseline gap-2">
              <h1 className="text-[18px] font-medium tracking-[0.01em] text-foreground">
                系统设置
              </h1>
              <span className="font-latin-sans text-[11px] font-normal tracking-[0.06em] text-muted-foreground">
                / SETTINGS
              </span>
            </div>

            {badge && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  badge.className
                )}
              >
                {badge.label}
              </span>
            )}
          </div>

          <Separator className="my-5 bg-border" />

          {/* Game Launch Directory */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-1.5">
                <h2 className="text-[14.5px] font-medium tracking-[0.01em] text-foreground">
                  游戏启动目录
                </h2>
                <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
                  / GAME DIRECTORY
                </span>
              </div>
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                默认从 Windows 注册表自动识别（HoYoPlay / 原神启动器），点击「开始游戏」时将从此目录启动客户端，也可手动选择或粘贴目录路径。
              </p>
            </div>

            {!isTauri && (
              <div className="flex items-center gap-2 rounded-[10px] border border-amber-500/25 bg-amber-50/70 px-3.5 py-2.5 text-[12px] text-amber-800">
                <Info className="size-4 shrink-0" />
                <span>
                  当前处于浏览器预览模式，注册表读取、目录选择与启动游戏请在桌面端窗口中使用。
                </span>
              </div>
            )}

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
                    ? "正在从注册表检测默认目录…"
                    : "例如：D:\\HoYoPlay\\games\\Genshin Impact game"
                }
                aria-label="游戏启动目录路径"
                className="select-text h-10 flex-1 rounded-[10px] border border-input bg-white/75 px-3.5 text-[13px] text-foreground placeholder:text-muted-foreground/70 transition-colors outline-none focus:border-primary/60 focus:bg-white/92 focus:ring-2 focus:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-65"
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
            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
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
                  <span className="text-muted-foreground">正在检测目录状态…</span>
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
                    className="h-8 cursor-pointer rounded-[8px] border-primary/30 bg-white/75 px-3 text-[12px] text-primary hover:bg-white hover:text-primary"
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
                      ? "恢复注册表默认"
                      : "重新检测"}
                  </span>
                </Button>
              </div>
            </div>
          </div>

          {/* Detected Registry Candidates (shown when switching back or multiple installs exist) */}
          {showCandidates && settings && (
            <>
              <Separator className="my-5 bg-border" />
              <div className="flex flex-col gap-2.5">
                <span className="text-[12px] font-medium text-secondary-foreground">
                  注册表检测到的安装目录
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
                          "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors",
                          isCurrent
                            ? "border-primary/25 bg-primary/8 cursor-default"
                            : "border-border bg-white/55 hover:border-primary/30 hover:bg-white/80"
                        )}
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-medium text-foreground">
                              {item.clientLabel} · {item.exeName}
                            </span>
                            <span className="text-[10.5px] text-muted-foreground">
                              {item.sourceLabel}
                            </span>
                          </div>
                          <span className="select-text truncate text-[11.5px] text-muted-foreground">
                            {item.installDir}
                          </span>
                        </div>
                        {isCurrent ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-primary">
                            <Check className="size-3.5" />
                            当前使用
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11.5px] font-medium text-primary/90">
                            使用此目录
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </Card>
      </div>
    </section>
  );
}
