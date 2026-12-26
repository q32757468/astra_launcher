import { cn } from "@/lib/utils";

interface GenshinWordmarkProps {
  className?: string;
}

export function GenshinWordmark({ className }: GenshinWordmarkProps) {
  return (
    <div
      className={cn(
        "relative inline-flex flex-col items-start select-none",
        className
      )}
    >
      <div className="relative inline-flex items-baseline leading-none">
        <span
          className="font-wordmark-serif text-[46px] leading-none font-bold text-white"
          style={{
            textShadow:
              "0 3px 16px rgba(18, 28, 58, 0.4), 0 1px 3px rgba(14, 22, 48, 0.3)",
          }}
        >
          原
        </span>

        {/* Isolate '神' so the star sparkle and sword-tail anchor seamlessly to the vertical axis of '申' */}
        <span className="relative inline-block">
          <span
            className="font-wordmark-serif text-[46px] leading-none font-bold text-white"
            style={{
              textShadow:
                "0 3px 16px rgba(18, 28, 58, 0.4), 0 1px 3px rgba(14, 22, 48, 0.3)",
            }}
          >
            神
          </span>

          {/* Upper four-point primogem star directly crowning the right stem of 神 */}
          <svg
            viewBox="0 0 16 16"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="pointer-events-none absolute -top-[8px] left-[67.2%] size-[15px] -translate-x-1/2 drop-shadow-[0_2px_6px_rgba(18,28,58,0.45)]"
            aria-hidden="true"
          >
            <path
              d="M8 0.5L9.2 6.2L14.9 7.5L9.2 8.8L8 14.5L6.8 8.8L1.1 7.5L6.8 6.2L8 0.5Z"
              fill="white"
            />
          </svg>

          {/* Tapered vertical sword-tail continuing seamlessly downward from the vertical stroke of 申 */}
          <svg
            viewBox="0 0 6 30"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="pointer-events-none absolute top-[84%] left-[67.2%] h-[29px] w-[5px] -translate-x-1/2 drop-shadow-[0_2px_6px_rgba(18,28,58,0.4)]"
            aria-hidden="true"
          >
            <path
              d="M1.65 0H4.35L3.4 26.5L3 30L2.6 26.5L1.65 0Z"
              fill="white"
              fillOpacity="0.97"
            />
          </svg>
        </span>
      </div>

      {/* Subtitle cleanly nested under 原 and left of the extended stem */}
      <div className="mt-[5px] pl-[2px]">
        <span
          className="font-hero-serif text-[11px] font-medium tracking-[0.06em] text-white/95"
          style={{
            textShadow: "0 1px 8px rgba(16, 26, 54, 0.55)",
          }}
        >
          Genshin Impact
        </span>
      </div>
    </div>
  );
}
