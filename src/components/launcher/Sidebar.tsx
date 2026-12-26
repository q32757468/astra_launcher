import {
  FolderClosed,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Settings,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AstraLogo } from "./AstraLogo";

export type NavKey =
  | "home"
  | "library"
  | "resources"
  | "tools"
  | "gallery"
  | "settings";

interface NavItem {
  key: NavKey;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { key: "home", label: "主页", icon: Home },
  { key: "library", label: "游戏库", icon: LayoutGrid },
  { key: "resources", label: "资源管理", icon: FolderClosed },
  { key: "tools", label: "扩展工具", icon: Wrench },
  { key: "gallery", label: "相册与视频", icon: ImageIcon },
  { key: "settings", label: "系统设置", icon: Settings },
];

interface SidebarProps {
  activeNav: NavKey;
  onSelectNav: (key: NavKey) => void;
}

export function Sidebar({ activeNav, onSelectNav }: SidebarProps) {
  return (
    <aside className="sidebar-surface relative z-20 flex h-full w-[156px] shrink-0 flex-col pt-[42px] pb-6 select-none">
      {/* Top Emblem Logo */}
      <div className="mb-[100px] flex items-center justify-center px-3">
        <AstraLogo />
      </div>

      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1.5 pr-3" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectNav(item.key)}
              className={cn(
                "group relative flex h-[40px] w-full cursor-pointer items-center gap-3 rounded-r-[8px] pr-3 pl-5 text-left transition-colors duration-150 focus-visible:outline-none",
                isActive
                  ? "bg-[#BCC7DF]/55 text-[#1B2130]"
                  : "text-[#293040] hover:bg-[#BCC7DF]/25 hover:text-[#171D2B]"
              )}
            >
              {/* Flush-left indicator bar in exact original color #4D59ED */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[4px] rounded-r-[3px] bg-[#4D59ED]"
                />
              )}

              <Icon
                className={cn(
                  "size-[16.5px] shrink-0 transition-colors",
                  isActive
                    ? "stroke-[1.75] text-[#222838]"
                    : "stroke-[1.55] text-[#363E4F] group-hover:text-[#1E2432]"
                )}
              />
              <span
                className={cn(
                  "text-[13.5px] tracking-[0.02em]",
                  isActive ? "font-medium" : "font-normal"
                )}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
