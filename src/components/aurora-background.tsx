import { cn } from "@/lib/utils";

interface AuroraBackgroundProps {
  dimmed?: boolean;
  className?: string;
}

export function AuroraBackground({ dimmed = false, className }: AuroraBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07080a] transition-opacity duration-700",
        className,
      )}
    >
      {/* Living light-blade layer */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{ opacity: dimmed ? 0.45 : 1 }}
      >
        {/* Blade 1 — Primary Warm Crimson to Coral/Amber */}
        <div
          className="aurora-streak-1 absolute -top-[22%] left-[-12%] h-[78vh] w-[95vw] rounded-full blur-[90px]"
          style={{
            mixBlendMode: "screen",
            background:
              "linear-gradient(125deg, rgba(7,8,10,0) 6%, rgba(255,47,58,0.62) 34%, rgba(255,107,74,0.46) 58%, rgba(255,179,71,0.34) 78%, rgba(7,8,10,0) 96%)",
          }}
        />

        {/* Blade 2 — Upper-right diagonal Amber into Crimson */}
        <div
          className="aurora-streak-2 absolute -top-[10%] right-[-18%] h-[70vh] w-[88vw] rounded-full blur-[100px]"
          style={{
            mixBlendMode: "screen",
            background:
              "linear-gradient(142deg, rgba(7,8,10,0) 10%, rgba(255,179,71,0.36) 30%, rgba(255,107,74,0.48) 54%, rgba(255,47,58,0.58) 74%, rgba(7,8,10,0) 94%)",
          }}
        />

        {/* Blade 3 — Deep Crimson core ribbon across the center stage */}
        <div
          className="aurora-streak-3 absolute top-[18%] left-[4%] h-[62vh] w-[92vw] rounded-full blur-[110px]"
          style={{
            mixBlendMode: "screen",
            background:
              "linear-gradient(112deg, rgba(7,8,10,0) 8%, rgba(185,28,28,0.55) 32%, rgba(255,47,58,0.52) 52%, rgba(255,179,71,0.28) 76%, rgba(7,8,10,0) 95%)",
          }}
        />

        {/* Blade 4 — Lower-horizon warm amber & coral ember */}
        <div
          className="aurora-streak-4 absolute bottom-[-18%] left-[12%] h-[58vh] w-[82vw] rounded-full blur-[95px]"
          style={{
            mixBlendMode: "screen",
            background:
              "linear-gradient(120deg, rgba(7,8,10,0) 12%, rgba(255,107,74,0.34) 40%, rgba(255,47,58,0.42) 64%, rgba(255,179,71,0.24) 84%, rgba(7,8,10,0) 98%)",
          }}
        />
      </div>

      {/* Inline SVG feTurbulence film-grain overlay */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.045] mix-blend-overlay"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="chessborne-aurora-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#chessborne-aurora-grain)" />
      </svg>

      {/* Radial vignette so edges settle cleanly into #07080a and foreground stays legible */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 75% at 50% 42%, rgba(7,8,10,0.08) 0%, rgba(7,8,10,0.58) 68%, rgba(7,8,10,0.92) 100%)",
        }}
      />
    </div>
  );
}

export default AuroraBackground;
