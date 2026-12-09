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
      style={{ contain: "strict" }}
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: dimmed ? 0.45 : 1 }}
      >
        {/* Static top-center soft Violet radial glow (pre-softened stops, zero CSS blur filter cost) */}
        <div
          className="absolute -top-[220px] left-1/2 h-[720px] w-[1040px] -translate-x-1/2"
          style={{
            background:
              "radial-gradient(ellipse 52% 52% at 50% 48%, rgba(139, 92, 246, 0.24) 0%, rgba(139, 92, 246, 0.10) 36%, rgba(139, 92, 246, 0.03) 60%, rgba(3, 3, 3, 0) 78%)",
          }}
        />

        {/* Static left-center subtle Cyan radial glow */}
        <div
          className="absolute top-[16%] -left-[220px] h-[740px] w-[780px]"
          style={{
            background:
              "radial-gradient(ellipse 52% 52% at 50% 50%, rgba(6, 182, 212, 0.09) 0%, rgba(6, 182, 212, 0.035) 38%, rgba(6, 182, 212, 0.01) 62%, rgba(3, 3, 3, 0) 80%)",
          }}
        />
      </div>
    </div>
  );
}

export default SynapseBackground;
