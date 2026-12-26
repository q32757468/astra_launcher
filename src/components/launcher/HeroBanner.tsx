import { GenshinWordmark } from "./GenshinWordmark";

export function HeroBanner() {
  return (
    <section className="relative z-10 flex flex-col items-start px-9 pt-[40px] select-none">
      {/* Genshin Impact Logo */}
      <GenshinWordmark />

      {/* Main Version Title */}
      <div className="mt-7 flex flex-col items-start">
        <h1
          className="font-hero-serif text-[41px] leading-[1.16] font-semibold tracking-[0.05em] text-white"
          style={{
            textShadow:
              "0 3px 18px rgba(16, 26, 58, 0.42), 0 1px 3px rgba(14, 22, 48, 0.28)",
          }}
        >
          灵与火的织卷
        </h1>

        <p
          className="font-latin-sans mt-1.5 text-[11.5px] font-normal tracking-[0.09em] text-white/94 uppercase"
          style={{
            textShadow:
              "0 2px 10px rgba(16, 26, 58, 0.48), 0 1px 2px rgba(12, 20, 46, 0.34)",
          }}
        >
          CHAPTER V — THE WEAVE OF SPIRIT AND FIRE
        </p>

        <p
          className="mt-3 text-[13.5px] font-normal tracking-[0.03em] text-white"
          style={{
            textShadow:
              "0 2px 10px rgba(16, 26, 58, 0.48), 0 1px 2px rgba(12, 20, 46, 0.32)",
          }}
        >
          全新版本 5.3 现已准备就绪
        </p>

        {/* Serene Matte-Mist Translucent Pill Button */}
        <button
          type="button"
          className="hero-glass-pill mt-4 inline-flex h-[34px] cursor-pointer items-center gap-2 rounded-full px-[18px] text-[12px] font-normal tracking-[0.03em] text-white/95 transition-all duration-200 focus-visible:outline-none active:scale-[0.985]"
          style={{
            textShadow: "0 1px 4px rgba(24, 34, 60, 0.22)",
          }}
        >
          <span>查看版本更新日志</span>
          <svg
            viewBox="0 0 14 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[11px] w-[13px] shrink-0"
            aria-hidden="true"
          >
            <path
              d="M1 6H12.2M8.8 2.4L12.4 6L8.8 9.6"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}
