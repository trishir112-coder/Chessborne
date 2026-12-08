import { cn } from "@/lib/utils";

interface TickerItem {
  label: string;
  value: string;
  tone?: "violet" | "cyan" | "emerald" | "white";
  pulse?: boolean;
}

const ITEMS: TickerItem[] = [
  { label: "ENGINE", value: "STOCKFISH WASM", tone: "violet" },
  { label: "IMPORT", value: "CHESS.COM 1-CLICK", tone: "cyan" },
  { label: "PROCESSING", value: "100% IN-BROWSER", tone: "white" },
  { label: "LATENCY", value: "0MS LOCAL EVAL", tone: "white" },
  { label: "COST", value: "FREE FOREVER", tone: "emerald" },
  { label: "STATUS", value: "ALL SYSTEMS OPERATIONAL", tone: "emerald", pulse: true },
];

function valueToneClass(tone?: TickerItem["tone"]): string {
  switch (tone) {
    case "violet":
      return "text-[#a78bfa]";
    case "cyan":
      return "text-[#22d3ee]";
    case "emerald":
      return "text-[#10B981]";
    default:
      return "text-white";
  }
}

export function MetricsTicker() {
  const track = [...ITEMS, ...ITEMS, ...ITEMS, ...ITEMS];

  return (
    <section
      aria-label="Platform capabilities"
      className="relative z-10 flex h-[60px] w-full items-center overflow-hidden border-y border-white/5 bg-black/40"
    >
      <div className="synapse-ticker-track items-center">
        {track.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className="flex shrink-0 items-center gap-3 px-7"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
              {item.label}
            </span>
            <span className={cn("inline-flex items-center gap-2 font-mono text-sm", valueToneClass(item.tone))}>
              {item.pulse && (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
                </span>
              )}
              {item.value}
            </span>
            <span className="ml-4 text-white/10" aria-hidden="true">
              /
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default MetricsTicker;
