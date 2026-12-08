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
        {/* Static top-center soft Violet radial glow */}
        <div
          className="absolute -top-[160px] left-1/2 h-[540px] w-[780px] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(139, 92, 246, 0.32) 0%, rgba(139, 92, 246, 0.08) 55%, rgba(3, 3, 3, 0) 75%)",
            filter: "blur(100px)",
          }}
        />

        {/* Static left-center subtle Cyan radial glow */}
        <div
          className="absolute top-[24%] -left-[140px] h-[520px] w-[560px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(6, 182, 212, 0.10) 0%, rgba(6, 182, 212, 0.03) 55%, rgba(3, 3, 3, 0) 75%)",
            filter: "blur(120px)",
          }}
        />
      </div>
    </div>
  );
}

export default SynapseBackground;
