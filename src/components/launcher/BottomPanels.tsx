import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FolderClosed,
  HardDrive,
  Headphones,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  Trash2,
  Wrench,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import type { GameSettingsState } from "@/hooks/useGameSettings";
import { LaunchButtonArt } from "./LaunchButtonArt";

interface NewsItem {
  id: string;
  category: string;
  title: string;
  date: string;
}

const NEWS_ITEMS: NewsItem[] = [
  {
    id: "1",
    category: "活动",
    title: "「炽焰燃金之夜」限时祈愿开启",
    date: "12-25",
  },
  {
    id: "2",
    category: "公告",
    title: "5.3 版本服务器停服维护说明",
    date: "12-25",
  },
  {
    id: "3",
    category: "探索",
    title: "纳塔新区域探索指南与世界任务",
    date: "12-24",
  },
];

const SERVER_OPTIONS = [
  { id: "cn-official", label: "天空岛（官方服务器）" },
  { id: "cn-bili", label: "世界树（Bilibili 服）" },
  { id: "os-asia", label: "Asia（国际服）" },
];

interface LaunchNotice {
  type: "success" | "error" | "info";
  message: string;
}

interface BottomPanelsProps {
  gameSettings: GameSettingsState | null;
  launching: boolean;
  launchNotice: LaunchNotice | null;
  onLaunch: () => void;
  onOpenSettings: () => void;
}

export function BottomPanels({
  gameSettings,
  launching,
  launchNotice,
  onLaunch,
  onOpenSettings,
}: BottomPanelsProps) {
  const [selectedServer, setSelectedServer] = useState(SERVER_OPTIONS[0]);
  const hasInvalidGameDir =
    gameSettings !== null && !gameSettings.validation.valid;

  return (
    <section
      aria-label="资讯、系统与启动控制面板"
      className="relative z-10 grid grid-cols-3 gap-4 px-5 pb-5"
    >
      {/* Card 1: 最近动态 / NEWS */}
      <Card className="glass-card flex h-[170px] flex-col justify-between gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent px-[18px] py-4 text-card-foreground shadow-none">
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-baseline gap-1.5">
            <h2 className="text-[14.5px] font-medium tracking-[0.01em] text-foreground">
              最近动态
            </h2>
            <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
              / NEWS
            </span>
          </div>

          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-normal text-muted-foreground transition-colors hover:text-primary"
          >
            <span>查看全部</span>
            <ChevronRight className="size-3 stroke-[1.6]" />
          </button>
        </div>

        <div className="relative z-10 mt-2 flex flex-1 flex-col justify-between">
          {NEWS_ITEMS.map((item, idx) => (
            <div key={item.id} className="flex flex-col">
              <button
                type="button"
                className="group flex w-full cursor-pointer items-center justify-between gap-2.5 py-[6.5px] text-left transition-colors hover:text-primary"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="size-[3.5px] shrink-0 rounded-full bg-primary" />
                  <span className="truncate text-[12px] font-normal text-secondary-foreground transition-colors group-hover:text-primary">
                    <span className="font-medium text-foreground transition-colors group-hover:text-primary">
                      {item.category}
                    </span>
                    <span className="mx-1 text-muted-foreground/75">·</span>
                    {item.title}
                  </span>
                </div>
                <span className="shrink-0 text-[11.5px] font-normal tabular-nums text-secondary-foreground">
                  {item.date}
                </span>
              </button>
              {idx < NEWS_ITEMS.length - 1 && (
                <Separator className="bg-border" />
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Card 2: 系统与资源 / SYSTEM & STORAGE */}
      <Card className="glass-card flex h-[170px] flex-col justify-between gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent px-[18px] py-4 text-card-foreground shadow-none">
        <div className="relative z-10 flex items-baseline gap-1.5">
          <h2 className="text-[14.5px] font-medium tracking-[0.01em] text-foreground">
            系统与资源
          </h2>
          <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
            / SYSTEM &amp; STORAGE
          </span>
        </div>

        <div className="relative z-10 mt-2 flex flex-1 flex-col justify-between">
          {/* Game Version Row */}
          <div className="flex items-center gap-2 py-1 text-[12px] font-normal text-secondary-foreground">
            <span className="size-[4px] shrink-0 rounded-full bg-primary" />
            <span>游戏版本：v5.3.0，已是最新</span>
          </div>

          <Separator className="bg-border" />

          {/* Storage Usage Row + Progress Bar matching original design */}
          <div className="flex flex-col gap-2 py-1.5">
            <div className="flex items-center gap-2 text-[12px] font-normal text-secondary-foreground">
              <HardDrive className="size-[13px] shrink-0 stroke-[1.6] text-tertiary-foreground" />
              <span className="tabular-nums">
                54.2 GB / 128.0 GB 磁盘占用
              </span>
            </div>
            <div
              className="h-[4px] w-full overflow-hidden rounded-full bg-accent"
              role="progressbar"
              aria-valuenow={42}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="磁盘空间占用进度"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-primary/75"
                style={{ width: "42.3%" }}
              />
            </div>
          </div>

          {/* Quick Resource Tools */}
          <div className="flex items-center justify-between pt-1">
            {[
              { label: "校验完整性", icon: RotateCw },
              { label: "清理缓存", icon: Trash2 },
              { label: "本地文件", icon: FolderClosed },
              { label: "网络诊断", icon: Headphones },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  className="group inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-0.5 text-[11px] font-normal text-tertiary-foreground transition-colors hover:bg-accent/60 hover:text-primary"
                >
                  <Icon className="size-[12.5px] shrink-0 stroke-[1.55] text-tertiary-foreground transition-colors group-hover:text-primary" />
                  <span>{action.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Card 3: 启动控制 / LAUNCH */}
      <Card className="glass-card flex h-[170px] flex-col justify-between gap-0 overflow-hidden rounded-[14px] border-0 bg-transparent px-[18px] py-4 text-card-foreground shadow-none">
        <div className="relative z-10 flex items-baseline gap-1.5">
          <h2 className="text-[14.5px] font-medium tracking-[0.01em] text-foreground">
            启动控制
          </h2>
          <span className="font-latin-sans text-[10.5px] font-normal tracking-[0.04em] text-muted-foreground">
            / LAUNCH
          </span>
        </div>

        {/* Server / Launch Status Line */}
        <div className="relative z-10 mt-1 flex items-center gap-2 text-[11.5px] font-normal text-secondary-foreground">
          {launchNotice ? (
            <>
              <span
                className={
                  launchNotice.type === "success"
                    ? "size-[6.5px] shrink-0 rounded-full bg-success shadow-[0_0_6px_color-mix(in_srgb,var(--success)_55%,transparent)]"
                    : launchNotice.type === "info"
                      ? "size-[6.5px] shrink-0 rounded-full bg-primary"
                      : "size-[6.5px] shrink-0 rounded-full bg-destructive"
                }
              />
              <span
                className={
                  launchNotice.type === "error"
                    ? "truncate text-destructive"
                    : launchNotice.type === "info"
                      ? "truncate text-primary"
                      : "truncate text-emerald-700"
                }
                title={launchNotice.message}
              >
                {launchNotice.message}
              </span>
            </>
          ) : hasInvalidGameDir ? (
            <>
              <span className="size-[6.5px] shrink-0 rounded-full bg-amber-500" />
              <button
                type="button"
                onClick={onOpenSettings}
                className="cursor-pointer truncate text-left text-amber-700 transition-colors hover:text-primary"
                title={gameSettings.validation.message}
              >
                未配置有效游戏目录，点击前往设置
              </button>
            </>
          ) : (
            <>
              <span className="size-[6.5px] shrink-0 rounded-full bg-success shadow-[0_0_6px_color-mix(in_srgb,var(--success)_55%,transparent)]" />
              <span className="truncate">
                {selectedServer.label}，运行状态良好
              </span>
            </>
          )}
        </div>

        {/* Deep Midnight Royal Indigo to Rich Violet Split Start Button */}
        <div className="launch-btn-bg relative z-10 mt-1.5 flex h-[50px] w-full overflow-hidden rounded-[10px] text-white transition-all duration-200">
          {/* Animated celestial star-orbit & constellation pattern */}
          <LaunchButtonArt />

          {/* Main Launch Area */}
          <button
            type="button"
            onClick={onLaunch}
            disabled={launching}
            className="relative z-10 flex flex-1 cursor-pointer flex-col items-center justify-center pl-4 transition-opacity hover:opacity-95 active:scale-[0.995] disabled:cursor-wait disabled:opacity-80"
          >
            <span className="text-[15px] leading-tight font-medium tracking-[0.1em] text-white">
              {launching ? "正在启动" : "开始游戏"}
            </span>
            <span className="font-latin-sans mt-0.5 text-[9px] font-normal tracking-[0.2em] text-white/78 uppercase">
              {launching ? "LAUNCHING" : "START GAME"}
            </span>
          </button>

          {/* Right Server / Launch Options Dropdown Trigger */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="切换区服或启动选项"
                className="relative z-10 flex w-[38px] shrink-0 cursor-pointer items-center justify-center border-l border-white/18 bg-white/[0.06] transition-colors hover:bg-white/[0.14] focus-visible:outline-none"
              >
                <ChevronDown className="size-3.5 stroke-[1.9] text-white/92" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side="top"
              sideOffset={8}
              className="w-52 rounded-xl border-white/85 bg-white/95 backdrop-blur-xl"
            >
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                选择服务器
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {SERVER_OPTIONS.map((server) => (
                <DropdownMenuItem
                  key={server.id}
                  onClick={() => setSelectedServer(server)}
                  className="flex cursor-pointer items-center justify-between text-xs text-secondary-foreground"
                >
                  <span>{server.label}</span>
                  {selectedServer.id === server.id && (
                    <Check className="size-3.5 text-primary" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Bottom 4 Launch Utility Links */}
        <div className="relative z-10 mt-1.5 flex items-center justify-between">
          {[
            { label: "修复游戏", icon: Wrench },
            { label: "启动参数", icon: RotateCcw },
            { label: "截图目录", icon: ImageIcon },
            { label: "资源下载", icon: Download },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                className="group inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-0.5 text-[11px] font-normal text-tertiary-foreground transition-colors hover:bg-accent/60 hover:text-primary"
              >
                <Icon className="size-[12.5px] shrink-0 stroke-[1.55] text-tertiary-foreground transition-colors group-hover:text-primary" />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </section>
  );
}
