import { cn } from "@/lib/utils";

interface SynapseBackgroundProps {
  dimmed?: boolean;
  className?: string;
}

export function SynapseBackground({ dimmed = false, className }: SynapseBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030303]",
        className,
      )}
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: dimmed ? 0.45 : 1 }}
      >
        {/* Top-center Violet radial glow */}
        <div
          className="synapse-orb-1 absolute -top-[160px] left-1/2 h-[540px] w-[780px] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(139, 92, 246, 0.32) 0%, rgba(139, 92, 246, 0.08) 55%, rgba(3, 3, 3, 0) 75%)",
            filter: "blur(100px)",
            willChange: "transform",
          }}
        />

        {/* Left-center subtle Cyan glow */}
        <div
          className="synapse-orb-2 absolute top-[24%] -left-[140px] h-[520px] w-[560px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(6, 182, 212, 0.14) 0%, rgba(6, 182, 212, 0.04) 55%, rgba(3, 3, 3, 0) 75%)",
            filter: "blur(120px)",
            willChange: "transform",
          }}
        />

        {/* Right-lower secondary Violet-Cyan orb */}
        <div
          className="synapse-orb-3 absolute -bottom-[140px] right-[6%] h-[420px] w-[520px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(139, 92, 246, 0.16) 0%, rgba(6, 182, 212, 0.08) 50%, rgba(3, 3, 3, 0) 75%)",
            filter: "blur(110px)",
            willChange: "transform",
          }}
        />
      </div>
    </div>
  );
}

export default SynapseBackground;
