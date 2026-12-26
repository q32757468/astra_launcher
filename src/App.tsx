import { useState } from "react";
import heroBg from "@/assets/bg_kv.jpg";
import { BottomPanels } from "@/components/launcher/BottomPanels";
import { HeroBanner } from "@/components/launcher/HeroBanner";
import { Sidebar, type NavKey } from "@/components/launcher/Sidebar";
import { WindowControls } from "@/components/launcher/WindowControls";

export function App() {
  const [activeNav, setActiveNav] = useState<NavKey>("home");

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#DFE5F1]">
      {/* Frameless Window Drag Bar & Minimal Top-Right Controls */}
      <WindowControls />

      {/* Full-Window Background Artwork */}
      <img
        src={heroBg}
        alt="原神主视觉背景"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-[1.01] object-cover object-[center_82%] brightness-[1.03] contrast-[1.01] saturate-[1.02]"
      />

      {/* Left Frosted Acrylic Navigation Sidebar */}
      <Sidebar activeNav={activeNav} onSelectNav={setActiveNav} />

      {/* Right Main Hero Canvas */}
      <main className="relative z-10 flex h-full flex-1 flex-col justify-between overflow-hidden">
        {/* Soft upper-left sky veil so hero typography stays clean and crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 46% 52% at 15% 24%, rgba(34, 50, 92, 0.32) 0%, rgba(44, 62, 108, 0.12) 54%, rgba(255, 255, 255, 0) 86%)",
          }}
        />

        {/* Very light bottom air haze so floating card shadows read gently without blocking glass translucency */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[160px]"
          style={{
            background:
              "linear-gradient(180deg, rgba(240, 244, 252, 0) 0%, rgba(235, 240, 250, 0.08) 55%, rgba(230, 236, 248, 0.18) 100%)",
          }}
        />

        {/* Top-Left Hero Content */}
        <HeroBanner />

        {/* Bottom 3-Column Luminous Frosted Glass Cards */}
        <BottomPanels />
      </main>
    </div>
  );
}

export default App;
