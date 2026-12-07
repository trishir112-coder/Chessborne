import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, BookOpen, Compass, Send, Sparkles } from "lucide-react";
import { useChess } from "@/context/chess-context";
import {
  formatClassificationGlyph,
  formatClassificationLabel,
} from "@/services/coach";
import type { GamePhase } from "@/types/chess";
import { cn } from "@/lib/utils";

const PHASE_META: Array<{ key: GamePhase; label: string; desc: string }> = [
  { key: "opening", label: "Opening", desc: "Development & early theory control" },
  { key: "middlegame", label: "Middlegame", desc: "Tactics, piece coordination & attacks" },
  { key: "endgame", label: "Endgame", desc: "King activity & conversion precision" },
];

export function InsightsPage() {
  const navigate = useNavigate();
  const {
    reviewedGame,
    isAnalyzing,
    loadSampleAndReview,
    jumpToReviewPly,
    sendPositionToBoard,
  } = useChess();

  const [hoveredPly, setHoveredPly] = useState<number | null>(null);

  useEffect(() => {
    if (!reviewedGame && !isAnalyzing) {
      loadSampleAndReview("opera-game");
    }
  }, [reviewedGame, isAnalyzing, loadSampleAndReview]);

  const criticalMoments = useMemo(() => {
    if (!reviewedGame) return [];
    return reviewedGame.moves.filter(
      (m) =>
        m.classification === "mistake" ||
        m.classification === "blunder" ||
        m.classification === "missed_win" ||
        m.classification === "inaccuracy" ||
        m.classification === "brilliant",
    );
  }, [reviewedGame]);

  const chartPoints = useMemo(() => {
    if (!reviewedGame || reviewedGame.moves.length === 0) return [];
    const width = 820;
    const height = 220;
    const midY = height / 2;
    const n = reviewedGame.moves.length;

    return reviewedGame.moves.map((m, idx) => {
      const clamped = Math.max(-700, Math.min(700, m.evalAfterWhiteCp));
      const x = n === 1 ? width / 2 : (idx / (n - 1)) * (width - 32) + 16;
      const y = midY - (clamped / 700) * (midY - 22);
      return {
        x,
        y,
        move: m,
      };
    });
  }, [reviewedGame]);

  const polylinePath = useMemo(() => {
    if (chartPoints.length === 0) return "";
    return chartPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  }, [chartPoints]);

  const areaPath = useMemo(() => {
    if (chartPoints.length === 0) return "";
    const midY = 110;
    const first = chartPoints[0];
    const last = chartPoints[chartPoints.length - 1];
    return `${polylinePath} L ${last.x.toFixed(1)} ${midY} L ${first.x.toFixed(1)} ${midY} Z`;
  }, [chartPoints, polylinePath]);

  const hoveredMove = useMemo(() => {
    if (!reviewedGame || hoveredPly === null) return null;
    return reviewedGame.moves.find((m) => m.ply === hoveredPly) ?? null;
  }, [reviewedGame, hoveredPly]);

  if (!reviewedGame) {
    return (
      <main className="relative z-10 mx-auto flex min-h-[70vh] max-w-6xl items-center justify-center px-4 pt-24">
        <div className="glass-panel rounded-2xl px-6 py-5 font-mono text-sm text-[#d4d4d6]">
          Preparing Phase & Mistake Breakdown...
        </div>
      </main>
    );
  }

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-24 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#ffb347]">
            <BookOpen className="size-3.5" />
            {reviewedGame.eco} · {reviewedGame.openingName}
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Phase & Mistake Breakdown
          </h1>
          <p className="mt-1 text-xs text-[#9c9c9d]">
            {reviewedGame.white} ({reviewedGame.whiteAccuracy}%) vs. {reviewedGame.black} (
            {reviewedGame.blackAccuracy}%) · Result {reviewedGame.result}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/review")}
          className="cursor-pointer rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white transition hover:border-white/30"
        >
          Back to Full Review
        </button>
      </div>

      {/* 3 Phase Accuracy Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PHASE_META.map((phase) => {
          const stats = reviewedGame.phaseAccuracy[phase.key];
          return (
            <div key={phase.key} className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-white">
                  {phase.label}
                </span>
                <Compass className="size-4 text-[#ffb347]" />
              </div>
              <p className="mt-1 text-xs text-[#9c9c9d]">{phase.desc}</p>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/8 pt-3">
                <div>
                  <span className="block font-mono text-[10px] uppercase text-[#9c9c9d]">
                    White
                  </span>
                  <span className="font-mono text-2xl font-bold text-white">
                    {stats.white}%
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase text-[#9c9c9d]">
                    Black
                  </span>
                  <span className="font-mono text-2xl font-bold text-[#ffb347]">
                    {stats.black}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Interactive SVG Evaluation Swing Graph */}
      <section className="glass-panel mt-6 rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Evaluation Swing Graph</h2>
            <p className="text-xs text-[#9c9c9d]">
              Click any point or turning marker to inspect that move in Game Review.
            </p>
          </div>
          {hoveredMove && (
            <div className="rounded-full border border-white/15 bg-black/50 px-3 py-1 font-mono text-xs text-white">
              {hoveredMove.moveNumber}
              {hoveredMove.color === "w" ? "." : "..."}
              {hoveredMove.san} ·{" "}
              <span className="text-[#ffb347]">
                {hoveredMove.evalAfterWhiteCp >= 0 ? "+" : ""}
                {(hoveredMove.evalAfterWhiteCp / 100).toFixed(2)}
              </span>{" "}
              ({formatClassificationLabel(hoveredMove.classification)})
            </div>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 820 220"
            className="h-52 w-full min-w-[540px]"
            role="img"
            aria-label="Evaluation swing chart across moves"
          >
            <defs>
              <linearGradient id="evalSwingLine" x1="0" y1="0" x2="820" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#9c9c9d" />
                <stop offset="45%" stopColor="#ffb347" />
                <stop offset="78%" stopColor="#ff6b4a" />
                <stop offset="100%" stopColor="#ff2f3a" />
              </linearGradient>
              <linearGradient id="evalSwingFill" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffb347" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#ff6b4a" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#ff2f3a" stopOpacity="0.25" />
              </linearGradient>
            </defs>

            {/* Zero baseline */}
            <line
              x1="12"
              y1="110"
              x2="808"
              y2="110"
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="4 4"
            />
            <text x="16" y="22" fill="#9c9c9d" fontSize="10" fontFamily="monospace">
              +7.0 White
            </text>
            <text x="16" y="210" fill="#9c9c9d" fontSize="10" fontFamily="monospace">
              -7.0 Black
            </text>

            {areaPath && <path d={areaPath} fill="url(#evalSwingFill)" />}
            {polylinePath && (
              <path
                d={polylinePath}
                fill="none"
                stroke="url(#evalSwingLine)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {chartPoints.map(({ x, y, move }) => {
              const isBlunder =
                move.classification === "blunder" || move.classification === "missed_win";
              const isMistake = move.classification === "mistake";
              const isBrilliant = move.classification === "brilliant";
              const radius = isBlunder || isMistake || isBrilliant ? 5.5 : 3;
              const fill = isBlunder
                ? "#ff2f3a"
                : isMistake
                  ? "#ff6b4a"
                  : isBrilliant
                    ? "#ffb347"
                    : "rgba(255,255,255,0.45)";
              return (
                <g
                  key={move.ply}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredPly(move.ply)}
                  onMouseLeave={() => setHoveredPly(null)}
                  onClick={() => {
                    jumpToReviewPly(move.ply);
                    navigate("/review");
                  }}
                >
                  <circle cx={x} cy={y} r={11} fill="transparent" />
                  <circle
                    cx={x}
                    cy={y}
                    r={hoveredPly === move.ply ? 6.5 : radius}
                    fill={fill}
                    stroke={hoveredPly === move.ply ? "#ffffff" : "none"}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Critical Mistakes & Turning Points List */}
      <section className="glass-panel mt-6 rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2">
          <AlertTriangle className="size-4 text-[#ff6b4a]" />
          <h2 className="text-base font-semibold text-white">
            Critical Turning Points & Mistakes
          </h2>
        </div>

        {criticalMoments.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-sm text-[#d4d4d6]">
            <Sparkles className="size-4 text-[#ffb347]" />
            Clean game! No major inaccuracies, mistakes, or blunders detected.
          </div>
        ) : (
          <div className="space-y-2.5">
            {criticalMoments.map((m) => (
              <div
                key={m.ply}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-white">
                      {m.moveNumber}
                      {m.color === "w" ? "." : "..."}
                      {m.san}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold",
                        m.classification === "brilliant"
                          ? "border-[#ffb347]/50 bg-[#ffb347]/20 text-[#ffb347]"
                          : m.classification === "blunder" || m.classification === "missed_win"
                            ? "border-[#ff2f3a]/50 bg-[#ff2f3a]/20 text-[#ff2f3a]"
                            : "border-[#ff6b4a]/45 bg-[#ff6b4a]/15 text-[#ff6b4a]",
                      )}
                    >
                      {formatClassificationGlyph(m.classification)}{" "}
                      {formatClassificationLabel(m.classification)}
                    </span>
                    <span className="font-mono text-[11px] uppercase text-[#9c9c9d]">
                      {m.phase}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#d4d4d6]">{m.coachNote}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      jumpToReviewPly(m.ply);
                      navigate("/review");
                    }}
                    className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/12"
                  >
                    Inspect in Review
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendPositionToBoard(m.fenBefore);
                      navigate("/board");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#ffb347]/35 bg-[#ffb347]/12 px-3 py-1.5 text-xs font-medium text-[#ffb347] transition hover:bg-[#ffb347]/22"
                  >
                    <Send className="size-3" />
                    Board
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default InsightsPage;
