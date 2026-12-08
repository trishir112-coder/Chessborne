import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { ChesscomImporter } from "@/components/chesscom-importer";
import { NotchedProjectCard } from "@/components/ui/notched-project-card";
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
    <main className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col items-center px-4 pb-16 pt-24 sm:px-6">
      {/* Compact Tool-First Hero */}
      <section className="flex w-full flex-col items-center text-center">
        <h1 className="hero-display-title max-w-3xl text-balance">
          Every move,
          <br />
          <span className="hero-gradient-word">sharply</span> understood.
        </h1>

        <p className="mt-3 max-w-xl text-base text-[#9c9c9d]">
          Instant Chess.com import, Stockfish 19 multi-threaded evaluation, 7-piece tablebases, and
          phase diagnostics in your browser.
        </p>

        {/* Tool-First Dark-Glass Command / Quick-Import Bar */}
        <div className="mt-6 w-full max-w-2xl rounded-[14px] border border-white/12 bg-[#0d0e12]/90 p-4 text-left backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.6),0_0_30px_rgba(255,120,30,0.08)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-white/10 bg-black/45 p-0.5">
              <button
                type="button"
                onClick={() => setLauncherTab("chesscom")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition",
                  launcherTab === "chesscom"
                    ? "bg-[#ff781e] text-white shadow-[0_0_14px_rgba(255,120,30,0.35)]"
                    : "text-[#9c9c9d] hover:text-white",
                )}
              >
                Chess.com
              </button>
              <button
                type="button"
                onClick={() => setLauncherTab("pgn")}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition",
                  launcherTab === "pgn"
                    ? "bg-[#ff781e] text-white shadow-[0_0_14px_rgba(255,120,30,0.35)]"
                    : "text-[#9c9c9d] hover:text-white",
                )}
              >
                Paste PGN
              </button>
            </div>

            <span className="font-mono text-[10px] uppercase tracking-wider text-[#ffb347]">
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
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <FileText className="pointer-events-none absolute left-3 top-3 size-4 text-[#9c9c9d]" />
                  <textarea
                    rows={2}
                    value={quickPgn}
                    onChange={(e) => {
                      setQuickPgn(e.target.value);
                      setPgnError(null);
                    }}
                    placeholder="Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6...)"
                    aria-label="Paste PGN"
                    className="w-full resize-none rounded-xl border border-white/12 bg-black/55 py-2.5 pl-9 pr-3 font-mono text-xs text-white placeholder:text-[#9c9c9d]/60 focus:border-[#ff781e] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="keycap-cta shrink-0 cursor-pointer self-stretch px-4 py-2.5 text-sm sm:self-start"
                >
                  Analyze PGN
                </button>
              </div>
              {pgnError && (
                <p className="rounded-lg border border-[#ff2f3a]/40 bg-[#ff2f3a]/12 px-3 py-1.5 text-xs text-[#ff6b4a]">
                  {pgnError}
                </p>
              )}
            </form>
          )}

          <p className="mt-3 border-t border-white/8 pt-2.5 text-center font-mono text-[11px] text-[#9c9c9d]">
            1-click Chess.com import • No login required • Runs locally in browser
          </p>
        </div>
      </section>

      {/* Asymmetric Bento Grid */}
      <section aria-label="Analysis Workspaces" className="mt-10 w-full">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Primary Bento Card (spans height of both stacked right cards) */}
          <div className="lg:col-span-7 lg:row-span-2">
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
              accent="#ff781e"
              accentForeground="#ffffff"
            />
          </div>

          {/* Top-Right Bento Card */}
          <div className="lg:col-span-5">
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
              accent="#ff781e"
              accentForeground="#ffffff"
            />
          </div>

          {/* Bottom-Right Bento Card */}
          <div className="lg:col-span-5">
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
              accent="#ff781e"
              accentForeground="#ffffff"
            />
          </div>
        </div>

        {/* Centered low-emphasis ghost pill beneath Bento */}
        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isAnalyzing}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-[#07080a]/70 px-4 py-2 text-sm text-[#9c9c9d] backdrop-blur-sm transition-colors hover:border-[#ff781e]/50 hover:text-white disabled:opacity-60"
          >
            <span>Or load a famous Grandmaster game</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </section>
    </main>
  );
}

export default HomePage;
