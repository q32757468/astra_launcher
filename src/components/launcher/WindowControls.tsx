import { Minus, X } from "lucide-react";

async function runWindowAction(action: "minimize" | "close") {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    if (action === "minimize") {
      await win.minimize();
    } else {
      await win.close();
    }
  } catch {
    // Ignore when previewed in a standard browser outside Tauri
  }
}

export function WindowControls() {
  return (
    <div
      data-tauri-drag-region
      className="fixed inset-x-0 top-0 z-40 flex h-9 items-center justify-end px-3"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => runWindowAction("minimize")}
          aria-label="最小化窗口"
          className="flex size-7 cursor-pointer items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-black/20 hover:text-white"
        >
          <Minus className="size-3.5 stroke-[2]" />
        </button>
        <button
          type="button"
          onClick={() => runWindowAction("close")}
          aria-label="关闭窗口"
          className="flex size-7 cursor-pointer items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-rose-500/80 hover:text-white"
        >
          <X className="size-3.5 stroke-[2]" />
        </button>
      </div>
    </div>
  );
}
