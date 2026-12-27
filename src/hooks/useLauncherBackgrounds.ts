import { useCallback, useEffect, useState } from "react";

export interface LauncherBackground {
  id: string;
  imageUrl: string;
  videoUrl?: string | null;
}

const API_PATH =
  "/api/mihoyo/hyp/hyp-connect/api/getAllGameBasicInfo?launcher_id=jGHBHlcOq1&language=zh-cn";
const GENSHIN_CN_BIZ = "hk4e_cn";
const MAX_SLIDES = 3;

const STORAGE_MANIFEST_KEY = "astra_launcher_bg_manifest_v1";
const STORAGE_INDEX_KEY = "astra_launcher_bg_index_v1";

const DEFAULT_API_BACKGROUNDS: LauncherBackground[] = [
  {
    id: "3citmgCMOP",
    imageUrl:
      "https://launcher-webstatic.mihoyo.com/launcher-public/2026/12/16/4b52acf4d5eaa8a21d94b21ca7894bc9_9013920341145075916.webp",
  },
  {
    id: "d7eCRqQwNc",
    imageUrl:
      "https://launcher-webstatic.mihoyo.com/launcher-public/2026/12/08/d4f12f55446d3fe8573e6c632ea792c0_3621866978492699413.webp",
  },
  {
    id: "Lpbk6DFGXh",
    imageUrl:
      "https://launcher-webstatic.mihoyo.com/launcher-public/2026/11/26/502d148d9c6834f79bb4aa2f96b0fbef_2048032358989456367.webp",
  },
];

interface MihoyoApiResponse {
  retcode: number;
  data?: {
    game_info_list?: Array<{
      game?: { biz?: string };
      backgrounds?: Array<{
        id?: string;
        background?: { url?: string };
        video?: { url?: string };
      }>;
    }>;
  };
}

interface SessionState {
  slides: LauncherBackground[];
  selectedIndex: number;
  initialized: boolean;
  displayUrl: string | null;
  objectUrl: string | null;
  failedIndices: Set<number>;
}

let session: SessionState | null = null;
let bootstrapPromise: Promise<void> | null = null;
let backgroundSyncStarted = false;

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function inferMimeType(url: string): string {
  const pathPart = url.split("?")[0]?.toLowerCase() ?? "";
  if (pathPart.endsWith(".png")) return "image/png";
  if (pathPart.endsWith(".jpg") || pathPart.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  return "image/webp";
}

function readStoredSlides(): LauncherBackground[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_MANIFEST_KEY);
    if (!raw) return DEFAULT_API_BACKGROUNDS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_API_BACKGROUNDS;

    const valid = parsed
      .filter(
        (item): item is LauncherBackground =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as LauncherBackground).id === "string" &&
          typeof (item as LauncherBackground).imageUrl === "string" &&
          (item as LauncherBackground).imageUrl.startsWith("https://")
      )
      .slice(0, MAX_SLIDES);

    return valid.length > 0 ? valid : DEFAULT_API_BACKGROUNDS;
  } catch {
    return DEFAULT_API_BACKGROUNDS;
  }
}

function writeStoredSlides(slides: LauncherBackground[]): void {
  try {
    window.localStorage.setItem(STORAGE_MANIFEST_KEY, JSON.stringify(slides));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Resolves the single background slide for this launch once at session start.
 * Kept outside React render/effect lifecycles so StrictMode never advances twice.
 */
function getOrInitSession(): SessionState {
  if (session) return session;

  const slides = readStoredSlides();
  let nextIndex = 0;

  try {
    const rawIndex = window.localStorage.getItem(STORAGE_INDEX_KEY);
    if (rawIndex !== null) {
      const prevIndex = Number.parseInt(rawIndex, 10);
      if (Number.isFinite(prevIndex) && prevIndex >= 0) {
        nextIndex = (prevIndex + 1) % slides.length;
      }
    }
    window.localStorage.setItem(STORAGE_INDEX_KEY, String(nextIndex));
  } catch {
    nextIndex = 0;
  }

  session = {
    slides,
    selectedIndex: nextIndex,
    initialized: false,
    displayUrl: null,
    objectUrl: null,
    failedIndices: new Set<number>(),
  };

  return session;
}

async function fetchLatestBackgrounds(): Promise<LauncherBackground[] | null> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const items = await invoke<LauncherBackground[]>(
        "fetch_genshin_backgrounds"
      );
      if (Array.isArray(items) && items.length > 0) {
        return items.slice(0, MAX_SLIDES);
      }
    } catch {
      // Fall through to proxy fetch if IPC fails
    }
  }

  try {
    const res = await fetch(API_PATH);
    if (!res.ok) return null;
    const json = (await res.json()) as MihoyoApiResponse;
    if (json.retcode !== 0 || !json.data?.game_info_list) return null;

    const genshin = json.data.game_info_list.find(
      (entry) => entry.game?.biz === GENSHIN_CN_BIZ
    );
    if (!genshin?.backgrounds) return null;

    const parsed: LauncherBackground[] = genshin.backgrounds
      .filter((bg) => Boolean(bg.background?.url?.trim()))
      .slice(0, MAX_SLIDES)
      .map((bg, index) => ({
        id: bg.id || `bg-${index}`,
        imageUrl: bg.background!.url!.trim(),
        videoUrl: bg.video?.url?.trim() || null,
      }));

    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function readCachedObjectUrl(
  slide: LauncherBackground
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const buffer = await invoke<ArrayBuffer>("get_cached_background", {
      id: slide.id,
      url: slide.imageUrl,
    });
    if (!buffer || buffer.byteLength === 0) return null;
    const blob = new Blob([buffer], { type: inferMimeType(slide.imageUrl) });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function preloadBrowserImages(
  slides: LauncherBackground[],
  skipUrl: string | null
): void {
  for (const slide of slides) {
    if (slide.imageUrl === skipUrl) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = slide.imageUrl;
  }
}

async function syncAndPrecacheBackgrounds(
  state: SessionState
): Promise<void> {
  const liveSlides = await fetchLatestBackgrounds();
  const targetSlides = liveSlides ?? state.slides;

  if (liveSlides) {
    writeStoredSlides(liveSlides);
  }

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("cache_backgrounds", { items: targetSlides });
    } catch {
      // Ignore background cache errors; solid background or remote URL still works
    }
    return;
  }

  preloadBrowserImages(targetSlides, state.displayUrl);
}

export function useLauncherBackgrounds() {
  const currentSession = getOrInitSession();
  const [imageUrl, setImageUrl] = useState<string | null>(() => {
    if (currentSession.initialized) {
      return currentSession.displayUrl;
    }
    if (!isTauriRuntime()) {
      const url = currentSession.slides[currentSession.selectedIndex]?.imageUrl ?? null;
      currentSession.displayUrl = url;
      currentSession.initialized = true;
      return url;
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false;
    const state = getOrInitSession();

    const bootstrap = async () => {
      if (!state.initialized) {
        if (!bootstrapPromise) {
          bootstrapPromise = (async () => {
            const chosen = state.slides[state.selectedIndex];
            if (chosen) {
              const cachedUrl = await readCachedObjectUrl(chosen);
              if (cachedUrl) {
                state.objectUrl = cachedUrl;
                state.displayUrl = cachedUrl;
              } else {
                state.displayUrl = chosen.imageUrl;
              }
            }
            state.initialized = true;
          })();
        }
        await bootstrapPromise;
        if (!cancelled) {
          setImageUrl(state.displayUrl);
        }
      }

      if (!backgroundSyncStarted) {
        backgroundSyncStarted = true;
        void syncAndPrecacheBackgrounds(state);
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleImageError = useCallback(async () => {
    const state = getOrInitSession();
    state.failedIndices.add(state.selectedIndex);

    // Clear invalid object URL if any
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }

    // Try remaining slides once, preferring locally cached copies
    for (let offset = 1; offset < state.slides.length; offset++) {
      const idx = (state.selectedIndex + offset) % state.slides.length;
      if (state.failedIndices.has(idx)) continue;

      const candidate = state.slides[idx];
      const cachedUrl = await readCachedObjectUrl(candidate);
      state.selectedIndex = idx;

      if (cachedUrl) {
        state.objectUrl = cachedUrl;
        state.displayUrl = cachedUrl;
        setImageUrl(cachedUrl);
        return;
      }

      state.displayUrl = candidate.imageUrl;
      setImageUrl(candidate.imageUrl);
      return;
    }

    // All slides failed — fall back cleanly to solid background color
    state.displayUrl = null;
    setImageUrl(null);
  }, []);

  return {
    imageUrl,
    handleImageError,
  };
}
