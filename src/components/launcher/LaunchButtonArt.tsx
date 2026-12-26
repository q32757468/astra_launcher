export function LaunchButtonArt() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      {/* Subtle inner luminous border inset 1px matching the refined outline in the design */}
      <div className="pointer-events-none absolute inset-[1px] rounded-[9px] border border-white/[0.14]" />

      {/* Gentle right-side violet-blue nebula ambiance */}
      <div
        className="launch-nebula-breathe absolute right-[32px] top-1/2 h-[84px] w-[124px] -translate-y-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(ellipse 56% 56% at 58% 48%, rgba(196, 186, 255, 0.24) 0%, rgba(132, 124, 224, 0.1) 52%, transparent 80%)",
        }}
      />

      {/* Silky diagonal light sheen sweep on button hover */}
      <div className="launch-hover-sheen absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-24deg]" />

      {/* Clipped strictly to the main launch area (left of the 38px dropdown divider) */}
      <div className="pointer-events-none absolute inset-y-0 left-0 right-[38px] overflow-hidden">
        <svg
          viewBox="0 0 110 50"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="xMaxYMid slice"
          className="absolute right-0 top-0 h-full w-[110px]"
        >
          <defs>
            {/* Brightest vertex star radial halo */}
            <radialGradient id="constellation-halo-main" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="24%" stopColor="#EFF4FF" stopOpacity="0.68" />
              <stop offset="54%" stopColor="#B8C8FF" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#9EB4FF" stopOpacity="0" />
            </radialGradient>

            {/* Secondary vertex star halo */}
            <radialGradient id="constellation-halo-sub" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="32%" stopColor="#DCE6FF" stopOpacity="0.45" />
              <stop offset="68%" stopColor="#A8BCFF" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#9AB0FF" stopOpacity="0" />
            </radialGradient>

            {/* Local-space edge gradients (rotate seamlessly with the constellation group) */}
            <linearGradient id="edge-top" x1="-9.5" y1="-11" x2="18.5" y2="-5.2" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DDE6FF" stopOpacity="0.34" />
              <stop offset="52%" stopColor="#C4D2FF" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.52" />
            </linearGradient>

            <linearGradient id="edge-right" x1="18.5" y1="-5.2" x2="3.2" y2="11.2" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.64" />
              <stop offset="55%" stopColor="#DCE6FF" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#E6EEFF" stopOpacity="0.56" />
            </linearGradient>

            <linearGradient id="edge-bottom" x1="-18.2" y1="5.4" x2="3.2" y2="11.2" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E4ECFF" stopOpacity="0.5" />
              <stop offset="50%" stopColor="#CFDDFD" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#EEF4FF" stopOpacity="0.56" />
            </linearGradient>

            <linearGradient id="edge-left" x1="-9.5" y1="-11" x2="-18.2" y2="5.4" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DCE6FF" stopOpacity="0.34" />
              <stop offset="52%" stopColor="#C2D0FA" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#E0EAFF" stopOpacity="0.38" />
            </linearGradient>

            <filter id="constellation-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="1" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Faint ambient background stardust */}
          <circle cx="16" cy="40" r="0.8" fill="#DCE6FF" className="launch-dust-1" />
          <circle cx="32" cy="14" r="0.65" fill="#CFD9FF" className="launch-dust-2" />
          <circle cx="52" cy="43" r="0.65" fill="#E6ECFF" className="launch-dust-3" />
          <circle cx="96" cy="11" r="0.7" fill="#EAE6FF" className="launch-dust-2" />
          <circle cx="99" cy="39" r="0.75" fill="#D5DCFF" className="launch-dust-1" />
          <circle cx="76" cy="7" r="0.6" fill="#E4ECFF" className="launch-dust-3" />

          {/* Positioned further right near the divider (cx=72), continuously rising bottom -> top -> bottom */}
          <g transform="translate(72 25)">
            <g className="launch-constellation-rise">
              <g className="launch-constellation-sway">
                {/* Continuous 360-degree spin around exact geometric center (0, 0) */}
                <g className="launch-constellation-spin">
                  {/* Four quadrilateral constellation connecting lines */}
                  <g className="launch-constellation-lines">
                    <line x1="-9.5" y1="-11" x2="18.5" y2="-5.2" stroke="url(#edge-top)" strokeWidth="0.75" />
                    <line x1="18.5" y1="-5.2" x2="3.2" y2="11.2" stroke="url(#edge-right)" strokeWidth="0.85" />
                    <line x1="3.2" y1="11.2" x2="-18.2" y2="5.4" stroke="url(#edge-bottom)" strokeWidth="0.8" />
                    <line x1="-18.2" y1="5.4" x2="-9.5" y2="-11" stroke="url(#edge-left)" strokeWidth="0.7" />
                  </g>

                  {/* Vertex 1: Upper-left star */}
                  <g transform="translate(-9.5 -11)">
                    <g className="launch-node-1">
                      <circle cx="0" cy="0" r="4.6" fill="url(#constellation-halo-sub)" />
                      <circle cx="0" cy="0" r="1.2" fill="#FFFFFF" />
                    </g>
                  </g>

                  {/* Vertex 2: Upper-right focal brightest star with delicate flare */}
                  <g transform="translate(18.5 -5.2)">
                    <g className="launch-node-main">
                      <circle cx="0" cy="0" r="8.8" fill="url(#constellation-halo-main)" />
                      <path
                        d="M0 -5C0.28 -1.15 1.15 -0.28 5 0C1.15 0.28 0.28 1.15 0 5C-0.28 1.15 -1.15 0.28 -5 0C-1.15 -0.28 -0.28 -1.15 0 -5Z"
                        fill="#FFFFFF"
                        fillOpacity="0.92"
                        filter="url(#constellation-glow)"
                      />
                      <circle cx="0" cy="0" r="1.65" fill="#FFFFFF" />
                    </g>
                  </g>

                  {/* Vertex 3: Lower-right star */}
                  <g transform="translate(3.2 11.2)">
                    <g className="launch-node-2">
                      <circle cx="0" cy="0" r="4.8" fill="url(#constellation-halo-sub)" />
                      <circle cx="0" cy="0" r="1.25" fill="#FFFFFF" />
                    </g>
                  </g>

                  {/* Vertex 4: Lower-left star */}
                  <g transform="translate(-18.2 5.4)">
                    <g className="launch-node-3">
                      <circle cx="0" cy="0" r="4.5" fill="url(#constellation-halo-sub)" />
                      <circle cx="0" cy="0" r="1.15" fill="#FFFFFF" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
