import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { ChesscomImporter } from "@/components/chesscom-importer";
import { KineticGrid } from "@/components/ui/kinetic-grid";
import { NotchedProjectCard } from "@/components/ui/notched-project-card";
import { ShinyBorderButton } from "@/components/ui/shiny-border-button";
import { useChess } from "@/context/chess-context";
import { cn } from "@/lib/utils";

export function HomePage() {
  const navigate = useNavigate();
  const { loadSampleAndReview, runReview, setPgnInput, isAnalyzing } = useChess();

  const [launcherTab, setLauncherTab] = useState<"chesscom" | "pgn">("chesscom");
  const [quickPgn, setQuickPgn] = useState<string>("");
  const [pgnError, setPgnError] = useState<string | null>(null);

  const handleLoadSample = async () => {
    navigate("/review");
    await loadSampleAndReview("opera-game");
  };

  const handleQuickPgnSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickPgn.trim();
    if (!trimmed) {
      setPgnError("Paste a valid PGN first.");
      return;
    }
    setPgnError(null);
    setPgnInput(trimmed);
    navigate("/review");
    await runReview(trimmed, { forceReanalyze: true, orientation: "w" });
  };

  return (
    <main className="relative flex flex-col">
      <KineticGrid />

      {/* Tool-First Hero Section */}
      <section className="relative z-10 w-full">

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center px-6 pb-8 pt-32 text-center sm:pt-36">
          <h1 className="synapse-enter-1 font-serif text-6xl font-normal leading-[0.92] tracking-[-0.03em] text-white sm:text-7xl lg:text-8xl">
          Every move,
          <br />
          sharply <span className="synapse-text-shimmer">understood.</span>
        </h1>

        <p className="synapse-enter-2 mx-auto mt-6 max-w-2xl text-lg font-light leading-relaxed text-neutral-400">
          1-click Chess.com imports. Local Stockfish analysis. Zero paywalls.
        </p>

        {/* Tool-First Glass Quick-Import Bar */}
        <div className="synapse-enter-3 mx-auto mt-8 w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0a0a0a]/70 p-4 text-left backdrop-blur-[16px] shadow-[0_0_30px_-12px_rgba(139,92,246,0.35)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5">
              <button
                type="button"
                onClick={() => setLauncherTab("chesscom")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition-colors",
                  launcherTab === "chesscom"
                    ? "bg-[#8B5CF6] text-white shadow-[0_0_16px_rgba(139,92,246,0.45)]"
                    : "text-neutral-400 hover:text-white",
                )}
              >
                Chess.com
              </button>
              <button
                type="button"
                onClick={() => setLauncherTab("pgn")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition-colors",
                  launcherTab === "pgn"
                    ? "bg-[#8B5CF6] text-white shadow-[0_0_16px_rgba(139,92,246,0.45)]"
                    : "text-neutral-400 hover:text-white",
                )}
              >
                Paste PGN
              </button>
            </div>

            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#22d3ee]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              Stockfish 19 Ready
            </span>
          </div>

          {launcherTab === "chesscom" ? (
            <ChesscomImporter
              onSelectGame={(game) => {
                navigate("/review");
                void runReview(game.pgn, {
                  forceReanalyze: true,
                  orientation: game.userColor,
                });
              }}
            />
          ) : (
            <form onSubmit={handleQuickPgnSubmit} className="space-y-2">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
                <div className="relative min-w-0 flex-1">
                  <FileText className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-neutral-500" />
                  <textarea
                    rows={2}
                    value={quickPgn}
                    onChange={(e) => {
                      setQuickPgn(e.target.value);
                      setPgnError(null);
                    }}
                    placeholder="Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6...)"
                    aria-label="Paste PGN"
                    className="w-full resize-none rounded-2xl border border-white/10 bg-black/55 py-3 pl-10 pr-3 font-mono text-xs text-white placeholder:text-neutral-500 focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>
                <ShinyBorderButton type="submit" disabled={isAnalyzing} className="px-6 py-3">
                  Analyze Game
                </ShinyBorderButton>
              </div>
              {pgnError && (
                <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-400">
                  {pgnError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Secondary subtle link */}
        <button
          type="button"
          onClick={handleLoadSample}
          disabled={isAnalyzing}
          className="synapse-enter-3 mt-5 inline-flex cursor-pointer items-center gap-1.5 text-sm text-neutral-400 transition-colors hover:text-white disabled:opacity-50"
        >
          <span>Or load a Grandmaster game</span>
          <ArrowRight className="size-3.5" />
        </button>
        </div>
      </section>

      {/* Asymmetric Bento Grid */}
      <section aria-label="Analysis Workspaces" className="relative z-10 w-full px-6 pb-16 pt-6">
        <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Dark feathered shield strictly behind the 3 Bento cards container */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 rounded-3xl bg-[#030303] shadow-[0_0_50px_18px_#030303]"
          />

          <div className="relative z-10 lg:col-span-7 lg:row-span-2">
            <NotchedProjectCard
              href="/review"
              badge="PGN & CHESS.COM IMPORT"
              title="Instant Game Review"
              description="Import Chess.com games in one click or paste any PGN for move-by-move accuracy, blunder checks, and estimated game ratings."
              image="/images/card-review.svg"
              imageAlt="Instant Game Review accuracy curve and move classification preview"
              tags={["1-Click Import", "Accuracy %", "Blunder Check", "Est. Elo"]}
              coverClassName="aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[380px]"
              monochrome={true}
              accent="#8B5CF6"
              accentForeground="#ffffff"
            />
          </div>

          <div className="relative z-10 lg:col-span-5">
            <NotchedProjectCard
              href="/board"
              badge="LIVE ENGINE"
              title="Analysis Board"
              description="Play out what-if variations on an interactive board with a live evaluation bar and top engine lines."
              image="/images/card-board.svg"
              imageAlt="Interactive Analysis Board with knight vectors and Stockfish evaluation bar"
              tags={["Stockfish", "Eval Bar", "Top Lines"]}
              coverClassName="aspect-[16/10]"
              compact={true}
              monochrome={true}
              accent="#8B5CF6"
              accentForeground="#ffffff"
            />
          </div>

          <div className="relative z-10 lg:col-span-5">
            <NotchedProjectCard
              href="/insights"
              badge="INSIGHTS"
              title="Phase & Mistake Breakdown"
              description="Isolate where your advantage slips across the opening, middlegame, and endgame."
              image="/images/card-insights.svg"
              imageAlt="Phase and evaluation swing graph across opening, middlegame, and endgame"
              tags={["Opening Book", "Turning Points", "Phase Stats"]}
              coverClassName="aspect-[16/10]"
              compact={true}
              monochrome={true}
              accent="#8B5CF6"
              accentForeground="#ffffff"
            />
          </div>
        </div>
      </section>
    </main>
  );
}

export default HomePage;
