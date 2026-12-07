import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { NotchedProjectCard } from "@/components/ui/notched-project-card";
import { useChess } from "@/context/chess-context";

export function HomePage() {
  const navigate = useNavigate();
  const { loadSampleAndReview, isAnalyzing } = useChess();

  const handleLoadSample = async () => {
    navigate("/review");
    await loadSampleAndReview("opera-game");
  };

  return (
    <main className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col items-center px-4 pb-20 pt-28 sm:px-6 sm:pt-32">
      {/* Compact Centered Hero Copy */}
      <section className="flex flex-col items-center text-center">
        <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#d4d4d6] backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ff2f3a] shadow-[0_0_8px_#ff2f3a]" />
          In-Browser Chess Analysis
        </span>

        <h1 className="hero-display-title max-w-3xl text-balance">
          Every move,
          <br />
          <span className="hero-gradient-word">sharply</span> understood.
        </h1>

        <p
          className="mt-5 max-w-[640px] text-[#9c9c9d]"
          style={{ fontSize: "18px", fontWeight: 400, letterSpacing: "0.2px", lineHeight: 1.55 }}
        >
          Free, instant game review, Stockfish 19 Lite evaluation lines, 7-piece tablebases, and
          opening breakdowns—running directly in your browser.
        </p>
      </section>

      {/* Main Interactive Stage: 3 NotchedProjectCards */}
      <section aria-label="Analysis Workspaces" className="mt-14 w-full">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 md:grid-cols-3">
          <NotchedProjectCard
            href="/review"
            badge="PGN & IMPORT"
            title="Instant Game Review"
            description="Paste a PGN or load a sample game for move-by-move accuracy, blunder detection, and an estimated game rating."
            image="/images/card-review.svg"
            imageAlt="Instant Game Review accuracy curve and move classification preview"
            tags={["Accuracy %", "Blunder Check", "Est. Elo"]}
            monochrome={true}
            accent="#ff2f3a"
            accentForeground="#ffffff"
          />

          <NotchedProjectCard
            href="/board"
            badge="LIVE ENGINE"
            title="Analysis Board"
            description="Play out what-if lines on an interactive board with a live evaluation bar, legal move explorer, and top engine lines."
            image="/images/card-board.svg"
            imageAlt="Interactive Analysis Board with knight vectors and Stockfish evaluation bar"
            tags={["Interactive Board", "Eval Bar", "Top Lines"]}
            monochrome={true}
            accent="#ff2f3a"
            accentForeground="#ffffff"
          />

          <NotchedProjectCard
            href="/insights"
            badge="INSIGHTS"
            title="Phase & Mistake Breakdown"
            description="Isolate where your advantage slips across the opening, middlegame, and endgame to fix recurring mistakes."
            image="/images/card-insights.svg"
            imageAlt="Phase and evaluation swing graph across opening, middlegame, and endgame"
            tags={["Opening Book", "Turning Points", "Phase Stats"]}
            monochrome={true}
            accent="#ff2f3a"
            accentForeground="#ffffff"
          />
        </div>

        {/* Single low-emphasis ghost pill beneath the grid */}
        <div className="mt-12 flex justify-center">
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isAnalyzing}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-transparent px-4 py-2 text-sm text-[#9c9c9d] transition-colors hover:border-white/30 hover:text-white disabled:opacity-60"
          >
            <span>Load a sample Grandmaster game</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </section>
    </main>
  );
}

export default HomePage;
