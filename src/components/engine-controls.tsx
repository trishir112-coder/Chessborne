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
      {/* Engine Model Selector */}
      <label
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
          engineStatus.model !== "pst"
            ? "border-[#ffb347]/40 bg-[#ffb347]/10 text-[#ffb347]"
            : "border-white/12 bg-white/[0.04] text-[#d4d4d6]",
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
                className="bg-[#0d0e13] text-white"
              >
                {m.shortLabel}
                {disabled ? " (Needs COOP/COEP)" : ""}
              </option>
            );
          })}
        </select>
        <span className="border-l border-white/15 pl-1.5 text-[10px] text-[#ffb347]">
          {statusText}
        </span>
      </label>

      {/* Thread Count Selector */}
      {engineStatus.model !== "pst" && (
        <label
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-[#d4d4d6]",
            !isMultiThreaded && "opacity-65",
          )}
          title={
            isMultiThreaded
              ? "Adjust Stockfish 19 worker threads"
              : "Single-threaded engine runs on 1 thread"
          }
        >
          <Layers className="size-3.5 shrink-0 text-[#9c9c9d]" />
          <span>Threads</span>
          {isMultiThreaded ? (
            <select
              aria-label="Stockfish thread count"
              value={engineStatus.threads}
              onChange={(e) => setThreads(parseInt(e.target.value, 10))}
              className="cursor-pointer bg-transparent font-mono text-[11px] font-semibold text-[#ffb347] outline-none"
            >
              {Array.from({ length: engineStatus.maxThreads }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n} className="bg-[#0d0e13] text-white">
                  {n}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-semibold text-[#9c9c9d]">1</span>
          )}
        </label>
      )}
    </div>
  );
}

export default EngineControls;
