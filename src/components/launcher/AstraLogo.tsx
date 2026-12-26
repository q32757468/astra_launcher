import { cn } from "@/lib/utils";

interface AstraLogoProps {
  className?: string;
}

export function AstraLogo({ className }: AstraLogoProps) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center select-none",
        className
      )}
    >
      <svg
        viewBox="0 0 108 108"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-[68px] drop-shadow-[0_6px_14px_rgba(38,48,92,0.22)]"
        aria-label="Astra Launcher Emblem"
      >
        <defs>
          <radialGradient id="astra-sky" cx="42%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#5B67B5" />
            <stop offset="44%" stopColor="#35407E" />
            <stop offset="82%" stopColor="#232957" />
            <stop offset="100%" stopColor="#1B1F46" />
          </radialGradient>
          <linearGradient id="astra-gold" x1="12%" y1="10%" x2="88%" y2="90%">
            <stop offset="0%" stopColor="#FFF5DC" />
            <stop offset="26%" stopColor="#E5CA90" />
            <stop offset="52%" stopColor="#BA9758" />
            <stop offset="78%" stopColor="#EAD29E" />
            <stop offset="100%" stopColor="#FAF0D2" />
          </linearGradient>
          <linearGradient id="astra-gold-light" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFBF0" />
            <stop offset="50%" stopColor="#F0DBA8" />
            <stop offset="100%" stopColor="#C4A264" />
          </linearGradient>
          <radialGradient id="astra-nebula" cx="52%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="45%" stopColor="#A2AEFF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#A2AEFF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft luminous ambient halo ring */}
        <circle cx="54" cy="54" r="45.5" fill="rgba(255,255,255,0.48)" />

        {/* Sculpted 4 cardinal compass diamond spikes */}
        <path d="M54 3.5L58.4 15.2H49.6L54 3.5Z" fill="url(#astra-gold)" />
        <path d="M54 104.5L58.4 92.8H49.6L54 104.5Z" fill="url(#astra-gold)" />
        <path d="M3.5 54L15.2 49.6V58.4L3.5 54Z" fill="url(#astra-gold)" />
        <path d="M104.5 54L92.8 49.6V58.4L104.5 54Z" fill="url(#astra-gold)" />

        {/* Subtle diagonal gold accent diamonds */}
        <path d="M21 21L25.5 23.2L23.2 25.5L21 21Z" fill="#DFC48B" />
        <path d="M87 21L84.8 25.5L82.5 23.2L87 21Z" fill="#DFC48B" />
        <path d="M21 87L23.2 82.5L25.5 84.8L21 87Z" fill="#DFC48B" />
        <path d="M87 87L82.5 84.8L84.8 82.5L87 87Z" fill="#DFC48B" />

        {/* Outer metallic gold bezel */}
        <circle
          cx="54"
          cy="54"
          r="41.5"
          fill="url(#astra-sky)"
          stroke="url(#astra-gold)"
          strokeWidth="3.2"
        />

        {/* Delicate engraved inner gold circle */}
        <circle
          cx="54"
          cy="54"
          r="35.6"
          stroke="#F0DCAD"
          strokeOpacity="0.52"
          strokeWidth="1"
        />

        {/* Nebula center mist */}
        <circle cx="54" cy="54" r="30" fill="url(#astra-nebula)" />

        {/* Fine celestial astrolabe orbits */}
        <ellipse
          cx="54"
          cy="54"
          rx="27"
          ry="11"
          transform="rotate(-29 54 54)"
          stroke="url(#astra-gold-light)"
          strokeOpacity="0.72"
          strokeWidth="1.25"
        />
        <ellipse
          cx="54"
          cy="54"
          rx="23"
          ry="10"
          transform="rotate(33 54 54)"
          stroke="#E0E7FF"
          strokeOpacity="0.5"
          strokeWidth="1"
        />

        {/* Geometric astrolabe rotated diamond */}
        <path
          d="M54 27.5L72.5 54L54 80.5L35.5 54L54 27.5Z"
          stroke="#F5E5BF"
          strokeOpacity="0.65"
          strokeWidth="1.15"
        />

        {/* Center glowing 4-point primogem star */}
        <path
          d="M54 36.5C55 46 62 53 71.5 54C62 55 55 62 54 71.5C53 62 46 55 36.5 54C46 53 53 46 54 36.5Z"
          fill="url(#astra-gold-light)"
        />
        <circle cx="54" cy="54" r="3.4" fill="#FFFFFF" />

        {/* Crisp twinkling stardust */}
        <circle cx="34" cy="37" r="1.35" fill="#FFFFFF" opacity="0.92" />
        <circle cx="74" cy="38.5" r="1.25" fill="#FAE7BA" opacity="0.92" />
        <circle cx="71" cy="71.5" r="1.4" fill="#DCE5FF" opacity="0.9" />
        <circle cx="38" cy="70" r="1.05" fill="#FFFFFF" opacity="0.75" />
        <circle cx="63" cy="30" r="0.95" fill="#FFFFFF" opacity="0.82" />
      </svg>
    </div>
  );
}
