import { cn } from "@/lib/utils";

interface AuroraBackgroundProps {
  dimmed?: boolean;
  className?: string;
}

// Pre-baked static SVG noise data URI (tiled 128x128) — zero per-frame feTurbulence recomputation
const GRAIN_DATA_URI = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/></filter><rect width="128" height="128" filter="url(#n)" opacity="0.55"/></svg>`,
)}")`;

export function AuroraBackground({ dimmed = false, className }: AuroraBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07080a] transition-opacity duration-500",
        className,
      )}
      style={{ contain: "strict" }}
    >
      {/* Pre-softened radial gradient blades (GPU-only transform animation, zero expensive blur() filters) */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: dimmed ? 0.42 : 1 }}
      >
        {/* Blade 1 — Primary Warm Crimson to Coral/Amber */}
        <div
          className="aurora-streak-1 absolute -top-[28%] -left-[15%] h-[88vh] w-[105vw]"
          style={{
            willChange: "transform",
            background:
              "radial-gradient(ellipse 56% 32% at 50% 50%, rgba(255,47,58,0.44) 0%, rgba(255,107,74,0.26) 36%, rgba(255,179,71,0.12) 62%, rgba(7,8,10,0) 82%)",
          }}
        />

        {/* Blade 2 — Upper-right diagonal Amber into Crimson */}
        <div
          className="aurora-streak-2 absolute -top-[16%] -right-[22%] h-[82vh] w-[96vw]"
          style={{
            willChange: "transform",
            background:
              "radial-gradient(ellipse 54% 30% at 50% 50%, rgba(255,179,71,0.28) 0%, rgba(255,107,74,0.28) 38%, rgba(255,47,58,0.34) 64%, rgba(7,8,10,0) 84%)",
          }}
        />

        {/* Blade 3 — Deep Crimson core ribbon across center stage */}
        <div
          className="aurora-streak-3 absolute top-[14%] left-[0%] h-[74vh] w-[100vw]"
          style={{
            willChange: "transform",
            background:
              "radial-gradient(ellipse 58% 28% at 50% 50%, rgba(185,28,28,0.42) 0%, rgba(255,47,58,0.32) 40%, rgba(255,179,71,0.14) 68%, rgba(7,8,10,0) 86%)",
          }}
        />

        {/* Blade 4 — Lower-horizon warm amber & coral ember */}
        <div
          className="aurora-streak-4 absolute -bottom-[22%] left-[8%] h-[68vh] w-[90vw]"
          style={{
            willChange: "transform",
            background:
              "radial-gradient(ellipse 52% 28% at 50% 50%, rgba(255,107,74,0.25) 0%, rgba(255,47,58,0.28) 44%, rgba(255,179,71,0.14) 70%, rgba(7,8,10,0) 88%)",
          }}
        />
      </div>

      {/* Cached tiled grain overlay (GPU friendly, zero live SVG filter passes) */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: GRAIN_DATA_URI,
          backgroundRepeat: "repeat",
        }}
      />

      {/* Radial vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 75% at 50% 42%, rgba(7,8,10,0.06) 0%, rgba(7,8,10,0.56) 68%, rgba(7,8,10,0.92) 100%)",
        }}
      />
    </div>
  );
}

export default AuroraBackground;
