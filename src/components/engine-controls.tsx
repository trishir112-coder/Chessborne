import { Cpu, Layers } from "lucide-react";
import { useChess } from "@/context/chess-context";
import { ENGINE_MODELS, type EngineModelId } from "@/services/engine";
import { cn } from "@/lib/utils";

interface EngineControlsProps {
  depth?: number;
  className?: string;
}

export function EngineControls({ depth, className }: EngineControlsProps) {
  const { engineStatus, setEngineModel, setThreads } = useChess();

  const selectedMeta = ENGINE_MODELS.find((m) => m.id === engineStatus.model) ?? ENGINE_MODELS[0];
  const isMultiThreaded =
    selectedMeta.multiThreaded &&
    engineStatus.activeVariant !== "lite-single" &&
    engineStatus.maxThreads > 1;

  const statusText =
    engineStatus.model === "pst"
      ? "Instant"
      : !engineStatus.ready
        ? engineStatus.downloadPercent !== null
          ? `${engineStatus.downloadPercent}%`
          : "Loading"
        : depth !== undefined
          ? `d${depth}`
          : "Ready";

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <label
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
          engineStatus.model !== "pst"
            ? "border-[#8B5CF6]/40 bg-[#8B5CF6]/12 text-[#a78bfa]"
            : "border-white/10 bg-white/[0.04] text-neutral-300",
        )}
      >
        <Cpu className="size-3.5 shrink-0" />
        <span className="sr-only">Engine model</span>
        <select
          aria-label="Engine model"
          value={engineStatus.model}
          onChange={(e) => setEngineModel(e.target.value as EngineModelId)}
          className="cursor-pointer bg-transparent font-mono text-[11px] text-white outline-none"
        >
          {ENGINE_MODELS.map((m) => {
            const disabled = m.multiThreaded && !engineStatus.crossOriginIsolated;
            return (
              <option
                key={m.id}
                value={m.id}
                disabled={disabled}
                className="bg-[#0a0a0a] text-white"
              >
                {m.shortLabel}
                {disabled ? " (Needs COOP/COEP)" : ""}
              </option>
            );
          })}
        </select>
        <span className="border-l border-white/15 pl-1.5 text-[10px] text-[#22d3ee]">
          {statusText}
        </span>
      </label>

      {engineStatus.model !== "pst" && (
        <label
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-neutral-300",
            !isMultiThreaded && "opacity-65",
          )}
          title={
            isMultiThreaded
              ? "Adjust Stockfish 19 worker threads"
              : "Single-threaded engine runs on 1 thread"
          }
        >
          <Layers className="size-3.5 shrink-0 text-neutral-400" />
          <span>Threads</span>
          {isMultiThreaded ? (
            <select
              aria-label="Stockfish thread count"
              value={engineStatus.threads}
              onChange={(e) => setThreads(parseInt(e.target.value, 10))}
              className="cursor-pointer bg-transparent font-mono text-[11px] font-semibold text-[#22d3ee] outline-none"
            >
              {Array.from({ length: engineStatus.maxThreads }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n} className="bg-[#0a0a0a] text-white">
                  {n}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-semibold text-neutral-400">1</span>
          )}
        </label>
      )}
    </div>
  );
}

export default EngineControls;
