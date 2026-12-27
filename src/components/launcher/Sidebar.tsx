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
  imageUrl: string | null;
}

export function Sidebar({ activeNav, onSelectNav, imageUrl }: SidebarProps) {
  return (
    <aside className="relative z-20 flex h-full w-[156px] shrink-0 flex-col overflow-hidden select-none">
      {/* Edge-Mirrored Ambient Extension: horizontally mirrors the right canvas's left edge so colors flow seamlessly into the sidebar without covering the artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute top-0 right-0 h-full w-[calc(100vw-156px)] -scale-x-100">
          {imageUrl && (
            <img
              src={imageUrl}
              alt=""
              draggable={false}
              decoding="async"
              className="absolute inset-0 h-full w-full scale-[1.01] object-cover object-center brightness-[1.03] contrast-[1.01] saturate-[1.08]"
            />
          )}
        </div>
      </div>

      {/* Frosted Acrylic Surface refracting the edge-mirrored ambient layer */}
      <div
        aria-hidden="true"
        className="sidebar-surface pointer-events-none absolute inset-0"
      />

      {/* Foreground Content */}
      <div className="relative z-10 flex h-full flex-col pt-[42px] pb-6">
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
                    ? "bg-nav-active text-foreground"
                    : "text-secondary-foreground hover:bg-nav-hover hover:text-foreground"
                )}
              >
                {/* Flush-left indicator bar using theme primary color */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-[4px] rounded-r-[3px] bg-primary"
                  />
                )}

                <Icon
                  className={cn(
                    "size-[16.5px] shrink-0 transition-colors",
                    isActive
                      ? "stroke-[1.75] text-foreground"
                      : "stroke-[1.55] text-tertiary-foreground group-hover:text-foreground"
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
      </div>
    </aside>
  );
}
