# Astra Launcher

基于 Tauri v2 + React + TypeScript 的原神启动器（Windows）。

## 已实现功能

- **动态背景**：拉取并本地缓存官方启动器背景（支持图片与视频轮播）。
- **游戏目录管理与启动**：自动检测本地国服 / 国际服安装路径，支持手动选择、切换及独立进程启动游戏。
- **帧率解锁（扩展工具）**：
  - 启动时自动请求管理员权限。
  - 支持开启/关闭帧率解锁、自定义目标帧率（10–1000 FPS）、常用预设及后台省电模式。
  - 自动检查、下载并校验（SHA-256）`UnlockerStub.dll`。

## 开发与构建

```bash
pnpm install
pnpm tauri dev
pnpm tauri build
```

## 开源项目与致谢

- [34736384/genshin-fps-unlock](https://github.com/34736384/genshin-fps-unlock)（`netcore` 分支）— 帧率解锁方案与 `UnlockerStub.dll` 上游源码（由 GitHub Actions 定时同步构建并发布至 Releases）
- [Tauri](https://github.com/tauri-apps/tauri) — 桌面应用框架
- [React](https://github.com/facebook/react) / [Vite](https://github.com/vitejs/vite) / [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss)
- [Radix UI](https://github.com/radix-ui/primitives) / [shadcn/ui](https://github.com/shadcn-ui/ui) / [Lucide](https://github.com/lucide-icons/lucide)

## 字体许可

- **HarmonyOS Sans SC** — Copyright 2021 Huawei Device Co., Ltd. 遵循 *HarmonyOS Sans Fonts License Agreement*（见 [`src/assets/fonts/LICENSE.txt`](./src/assets/fonts/LICENSE.txt)）。
- **Inter**（`@fontsource-variable/inter`）— 遵循 [SIL Open Font License 1.1](https://openfontlicense.org/)。
