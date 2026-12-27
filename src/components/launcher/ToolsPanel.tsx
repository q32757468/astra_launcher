import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Info,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type {
  FpsUnlockSettings,
  FpsUnlockState,
  FpsUpdateNotice,
  StubUpdateResult,
} from "@/hooks/useFpsUnlock";
import { cn } from "@/lib/utils";

const FPS_PRESETS = [60, 116, 120, 144, 165, 240];
const SLIDER_MIN = 10;
const SLIDER_MAX = 360;

interface ToolsPanelProps {
  isTauri: boolean;
  state: FpsUnlockState;
  loading: boolean;
  checkingUpdate: boolean;
  updateNotice: FpsUpdateNotice | null;
  onPatchSettings: (
    partial: Partial<FpsUnlockSettings>
  ) => Promise<FpsUnlockState>;
  onCheckUpdate: () => Promise<StubUpdateResult | null>;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(unixSec: number): string {
  if (!unixSec) return "-";
  try {
    return new Date(unixSec * 1000).toLocaleString("zh-CN", {
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-55",
        checked
          ? "border-primary bg-primary"
          : "border-slate-300/80 bg-slate-200/80"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none inline-block size-4.5 rounded-full bg-white shadow-sm transition-transform duration-200",
          checked ? "translate-x-[21px]" : "translate-x-[2px]"
        )}
      />
    </button>
  );
}

export function ToolsPanel({
  isTauri,
  state,
  loading,
  checkingUpdate,
  updateNotice,
  onPatchSettings,
  onCheckUpdate,
}: ToolsPanelProps) {
  const { settings, stub, stubReady, isElevated } = state;
  const [fpsInput, setFpsInput] = useState(String(settings.targetFps));
  const [actionError, setActionError] = useState<string | null>(null);
  const debounceRef = useRef<number | null>(null);
  const pendingFpsRef = useRef<number | null>(null);
  const isEditingInputRef = useRef<boolean>(false);
  const isDraggingSliderRef = useRef<boolean>(false);
  const onPatchSettingsRef = useRef(onPatchSettings);
  onPatchSettingsRef.current = onPatchSettings;

  useEffect(() => {
    if (!isEditingInputRef.current && !isDraggingSliderRef.current) {
      setFpsInput(String(settings.targetFps));
    }
  }, [settings.targetFps]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (pendingFpsRef.current !== null) {
        const value = pendingFpsRef.current;
        pendingFpsRef.current = null;
        void onPatchSettingsRef.current({ targetFps: value }).catch(() => {});
      }
    };
  }, []);

  const persistPatch = async (partial: Partial<FpsUnlockSettings>) => {
    setActionError(null);
    try {
      await onPatchSettings(partial);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "保存设置失败");
    }
  };

  const cancelPendingDebounce = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    pendingFpsRef.current = null;
  };

  const commitFpsValue = (raw: number) => {
    const clamped = Math.min(1000, Math.max(10, Math.round(raw)));
    setFpsInput(String(clamped));
    cancelPendingDebounce();
    void persistPatch({ targetFps: clamped });
  };

  const handleSliderChange = (value: number) => {
    isDraggingSliderRef.current = true;
    setFpsInput(String(value));
    pendingFpsRef.current = value;
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      const toSave = pendingFpsRef.current;
      pendingFpsRef.current = null;
      if (toSave !== null) {
        void persistPatch({ targetFps: toSave });
      }
    }, 150);
  };

  const handleSliderCommit = () => {
    isDraggingSliderRef.current = false;
    if (pendingFpsRef.current !== null) {
      const value = pendingFpsRef.current;
      cancelPendingDebounce();
      void persistPatch({ targetFps: value });
    }
  };

  const handleInputCommit = () => {
    isEditingInputRef.current = false;
    const parsed = Number.parseInt(fpsInput, 10);
    if (!Number.isFinite(parsed)) {
      setFpsInput(String(settings.targetFps));
      return;
    }
    commitFpsValue(parsed);
  };

  const parsedInput = Number.parseInt(fpsInput, 10);
  const sliderValue = Math.min(
    SLIDER_MAX,
    Math.max(
      SLIDER_MIN,
      Number.isFinite(parsedInput) ? parsedInput : settings.targetFps
    )
  );

  return (
    <section
      aria-label="扩展工具"
      className="relative z-10 flex h-full w-full flex-col overflow-hidden px-5 pt-11 pb-5"
    >
      <Card className="glass-card flex h-full w-full flex-1 flex-col gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent py-0 text-card-foreground shadow-none">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 px-8 py-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-[19px] font-medium tracking-[0.01em] text-foreground">
              扩展工具
            </h1>
            <span className="font-latin-sans text-[11px] font-normal tracking-[0.06em] text-muted-foreground">
              / TOOLS
            </span>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium",
              settings.enabled
                ? "border-primary/20 bg-primary/10 text-primary"
                : "border-border bg-white/55 text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                settings.enabled ? "bg-success" : "bg-slate-400"
              )}
            />
            {settings.enabled
              ? `帧率解锁已开启 · ${settings.targetFps} FPS`
              : "帧率解锁未开启"}
          </span>
        </div>

        <Separator className="bg-border" />

        {/* Scrollable Full-Window Content */}
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-8 py-6">
          {!isTauri && (
            <div className="flex items-center gap-2.5 rounded-[12px] border border-amber-500/25 bg-amber-50/75 px-4 py-3 text-[12.5px] text-amber-800">
              <Info className="size-4 shrink-0" />
              <span>
                当前处于浏览器预览模式，组件自动下载更新与游戏内帧率解锁请在桌面端窗口中使用。
              </span>
            </div>
          )}

          {/* Section 1: FPS Unlock Settings */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-1.5">
              <h2 className="text-[15px] font-medium tracking-[0.01em] text-foreground">
                帧率解锁
              </h2>
              <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
                / FPS UNLOCK
              </span>
            </div>

            <div className="flex flex-col overflow-hidden rounded-[12px] border border-border bg-white/55">
              {/* Row: Enable Toggle */}
              <div className="flex items-center justify-between gap-6 px-5 py-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13.5px] font-medium text-foreground">
                    开启帧率解锁
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    启动游戏时自动加载 UnlockerStub.dll，突破 60 FPS 上限。关闭启动器后解帧仍持续生效；关闭此开关将在下次启动游戏时生效。
                  </span>
                </div>
                <ToggleSwitch
                  checked={settings.enabled}
                  disabled={loading}
                  label="开启帧率解锁"
                  onChange={(enabled) => void persistPatch({ enabled })}
                />
              </div>

              <Separator className="bg-border" />

              {/* Row: Target FPS */}
              <div className="flex flex-col gap-3.5 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13.5px] font-medium text-foreground">
                      目标帧率
                    </span>
                    <span className="text-[12px] text-muted-foreground">
                      默认 120 FPS，可设置范围 10 – 1000 FPS。游戏运行中修改会即时同步。
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={10}
                      max={1000}
                      value={fpsInput}
                      disabled={loading}
                      onFocus={() => {
                        isEditingInputRef.current = true;
                      }}
                      onChange={(e) => setFpsInput(e.target.value)}
                      onBlur={handleInputCommit}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        }
                      }}
                      aria-label="目标帧率数值"
                      className="select-text h-9 w-[92px] rounded-[8px] border border-input bg-white/85 px-3 text-right text-[13.5px] font-medium tabular-nums text-foreground outline-none transition-colors focus:border-primary/60 focus:ring-2 focus:ring-ring/20 disabled:opacity-60"
                    />
                    <span className="font-latin-sans text-[12px] font-medium text-muted-foreground">
                      FPS
                    </span>
                  </div>
                </div>

                {/* Slider + Presets */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-latin-sans w-7 text-[11px] tabular-nums text-muted-foreground">
                      {SLIDER_MIN}
                    </span>
                    <input
                      type="range"
                      min={SLIDER_MIN}
                      max={SLIDER_MAX}
                      step={1}
                      value={sliderValue}
                      disabled={loading}
                      onChange={(e) =>
                        handleSliderChange(Number.parseInt(e.target.value, 10))
                      }
                      onPointerUp={handleSliderCommit}
                      onKeyUp={handleSliderCommit}
                      onBlur={handleSliderCommit}
                      aria-label="目标帧率滑块"
                      className="h-1.5 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <span className="font-latin-sans w-7 text-right text-[11px] tabular-nums text-muted-foreground">
                      {SLIDER_MAX}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-[11.5px] text-muted-foreground">
                      常用预设
                    </span>
                    {FPS_PRESETS.map((preset) => {
                      const active = settings.targetFps === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={loading}
                          onClick={() => commitFpsValue(preset)}
                          className={cn(
                            "font-latin-sans h-7 cursor-pointer rounded-[8px] border px-3 text-[12px] font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-white/75 text-secondary-foreground hover:border-primary/35 hover:bg-white hover:text-primary"
                          )}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <Separator className="bg-border" />

              {/* Row: Power Save Mode */}
              <div className="flex items-center justify-between gap-6 px-5 py-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13.5px] font-medium text-foreground">
                    后台省电模式
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    切出游戏窗口（失焦）时自动限制至 10 FPS，切回前台后恢复目标帧率。
                  </span>
                </div>
                <ToggleSwitch
                  checked={settings.powerSave}
                  disabled={loading}
                  label="后台省电模式"
                  onChange={(powerSave) => void persistPatch({ powerSave })}
                />
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="flex items-center gap-1.5 text-[12px] text-destructive"
              >
                <AlertCircle className="size-3.5 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
          </div>

          {/* Section 2: UnlockerStub.dll Version & Manual Update */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-1.5">
              <h2 className="text-[15px] font-medium tracking-[0.01em] text-foreground">
                组件与更新
              </h2>
              <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
                / UNLOCKER STUB
              </span>
            </div>

            <div className="flex flex-col gap-4 rounded-[12px] border border-border bg-white/55 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[13.5px] font-medium text-foreground">
                      UnlockerStub.dll
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        stubReady
                          ? "border-emerald-500/25 bg-emerald-50/85 text-emerald-700"
                          : "border-amber-500/25 bg-amber-50/85 text-amber-800"
                      )}
                    >
                      {stubReady ? (
                        <>
                          <CheckCircle2 className="size-3" />
                          已就绪
                        </>
                      ) : (
                        <>
                          <Download className="size-3" />
                          尚未下载
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-[12px] text-muted-foreground">
                    启动器开启时会自动检查 GitHub Release 是否有新版本，并在发现新版本时自动下载与校验 SHA-256。
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={() => void onCheckUpdate()}
                  disabled={!isTauri || checkingUpdate}
                  className="h-9 shrink-0 cursor-pointer rounded-[10px] bg-primary px-4 text-[12.5px] font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/92"
                >
                  <RefreshCw
                    className={cn(
                      "size-3.5 stroke-[1.8]",
                      checkingUpdate && "animate-spin"
                    )}
                  />
                  <span>{checkingUpdate ? "检查中…" : "检查更新"}</span>
                </Button>
              </div>

              <Separator className="bg-border" />

              <div className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">当前版本</span>
                  <span className="font-latin-sans font-medium text-foreground tabular-nums">
                    {stub
                      ? `${stub.version} (${stub.upstreamCommit.slice(0, 7)})`
                      : "未安装"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">文件大小</span>
                  <span className="font-latin-sans font-medium text-foreground tabular-nums">
                    {stub ? formatBytes(stub.size) : "-"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">最近更新</span>
                  <span className="font-latin-sans font-medium text-foreground tabular-nums">
                    {stub ? formatTimestamp(stub.updatedAt) : "-"}
                  </span>
                </div>
              </div>

              {updateNotice && (
                <div
                  aria-live="polite"
                  className={cn(
                    "flex items-center gap-2 rounded-[8px] border px-3 py-2 text-[12px]",
                    updateNotice.type === "success" &&
                      "border-emerald-500/20 bg-emerald-50/75 text-emerald-700",
                    updateNotice.type === "error" &&
                      "border-destructive/20 bg-red-50/75 text-destructive",
                    updateNotice.type === "info" &&
                      "border-primary/20 bg-primary/8 text-primary"
                  )}
                >
                  {updateNotice.type === "success" && (
                    <CheckCircle2 className="size-3.5 shrink-0" />
                  )}
                  {updateNotice.type === "error" && (
                    <AlertCircle className="size-3.5 shrink-0" />
                  )}
                  {updateNotice.type === "info" && (
                    <Info className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate" title={updateNotice.message}>
                    {updateNotice.message}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Privilege & Attribution Notes */}
          {isTauri && !isElevated && (
            <div className="mt-auto flex items-start gap-2.5 rounded-[12px] border border-amber-500/25 bg-amber-50/75 px-4 py-3 text-[12px] leading-relaxed text-amber-800">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              <span>
                当前启动器未以管理员权限运行。由于原神客户端本身为高权限进程，启用帧率解锁后需要以管理员身份运行本启动器才能完成附加注入。
              </span>
            </div>
          )}

          <p
            className={cn(
              "text-[11.5px] leading-relaxed text-muted-foreground",
              isTauri && !isElevated ? "" : "mt-auto"
            )}
          >
            组件由 GitHub Actions 定期同步编译自 34736384/genshin-fps-unlock（MIT 协议）并附带 SHA-256 校验，仅缓存于本地应用数据目录。
          </p>
        </div>
      </Card>
    </section>
  );
}
