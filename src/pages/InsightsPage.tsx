import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Award, BookOpen, Compass, Send, Sparkles } from "lucide-react";
import { useChess } from "@/context/chess-context";
import {
  formatClassificationGlyph,
  formatClassificationLabel,
  getPerformanceTier,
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
      <main className="relative z-10 mx-auto flex min-h-[70vh] max-w-6xl items-center justify-center px-4 pt-28">
        <div className="glass-panel rounded-2xl px-6 py-5 font-mono text-sm text-neutral-300">
          Preparing Phase & Mistake Breakdown...
        </div>
      </main>
    );
  }

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-28 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#22d3ee]">
            <BookOpen className="size-3.5" />
            {reviewedGame.eco} · {reviewedGame.openingName}
          </span>
          <h1 className="mt-1 font-serif text-[36px] font-normal leading-tight tracking-[-0.02em] text-white sm:text-[42px]">
            Phase & Mistake Breakdown
          </h1>
          <p className="mt-1 text-xs text-neutral-400">
            {reviewedGame.white} ({reviewedGame.whiteAccuracy}%) vs. {reviewedGame.black} (
            {reviewedGame.blackAccuracy}%) · Result {reviewedGame.result}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/review")}
          className="cursor-pointer rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white transition hover:border-violet-500/40 hover:bg-white/[0.08]"
        >
          Back to Full Review
        </button>
      </div>

      {/* Estimated Match Rating Section (Chess.com style) */}
      <section className="glass-panel mb-6 rounded-2xl border-[#8B5CF6]/25 bg-gradient-to-r from-[#8B5CF6]/10 via-[#0a0a0a]/75 to-[#06B6D4]/10 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="size-4 text-[#22d3ee]" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-white">
              Estimated Match Rating
            </h2>
          </div>
          <span className="font-mono text-[11px] text-neutral-400">
            Performance Elo calculated from move accuracy
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            {
              name: reviewedGame.white,
              est: reviewedGame.estimatedWhiteElo,
              actual: reviewedGame.whiteElo,
              acc: reviewedGame.whiteAccuracy,
              color: "w" as const,
            },
            {
              name: reviewedGame.black,
              est: reviewedGame.estimatedBlackElo,
              actual: reviewedGame.blackElo,
              acc: reviewedGame.blackAccuracy,
              color: "b" as const,
            },
          ].map((p) => {
            const delta = p.actual ? p.est - p.actual : null;
            return (
              <div
                key={p.color}
                className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/55 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white/30",
                        p.color === "w" ? "bg-white" : "bg-neutral-900",
                      )}
                    />
                    <span className="truncate text-sm font-medium text-white">{p.name}</span>
                    {p.actual && (
                      <span className="font-mono text-xs text-neutral-400">({p.actual})</span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-neutral-400">
                    {getPerformanceTier(p.est)} · {p.acc}% Accuracy
                  </p>
                </div>

                <div className="text-right">
                  <span
                    className={cn(
                      "block font-mono text-3xl font-bold leading-none",
                      p.color === "w" ? "text-white" : "text-[#22d3ee]",
                    )}
                  >
                    {p.est}
                  </span>
                  {delta !== null && (
                    <span
                      className={cn(
                        "mt-1 inline-block font-mono text-[11px] font-semibold",
                        delta >= 0 ? "text-[#10B981]" : "text-rose-400",
                      )}
                    >
                      {delta >= 0 ? `+${delta} vs base` : `${delta} vs base`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3 Phase Accuracy Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PHASE_META.map((phase) => {
          const stats = reviewedGame.phaseAccuracy[phase.key];
          return (
            <div key={phase.key} className="glass-panel rounded-2xl p-5 hover:border-violet-500/35">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-white">
                  {phase.label}
                </span>
                <Compass className="size-4 text-[#a78bfa]" />
              </div>
              <p className="mt-1 text-xs font-light text-neutral-400">{phase.desc}</p>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/5 pt-3">
                <div className="min-w-0">
                  <span className="block truncate font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-400">
                    {reviewedGame.white}
                  </span>
                  <span className="font-mono text-2xl font-bold text-white">
                    {stats.white}%
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block truncate font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-400">
                    {reviewedGame.black}
                  </span>
                  <span className="font-mono text-2xl font-bold text-[#22d3ee]">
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
            <p className="text-xs text-neutral-400">
              Click any point or turning marker to inspect that move in Game Review.
            </p>
          </div>
          {hoveredMove && (
            <div className="rounded-full border border-white/10 bg-black/60 px-3 py-1 font-mono text-xs text-white">
              {hoveredMove.moveNumber}
              {hoveredMove.color === "w" ? "." : "..."}
              {hoveredMove.san} ·{" "}
              <span className="text-[#22d3ee]">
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
                <stop offset="0%" stopColor="#a3a3a3" />
                <stop offset="45%" stopColor="#8B5CF6" />
                <stop offset="78%" stopColor="#06B6D4" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
              <linearGradient id="evalSwingFill" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#06B6D4" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.22" />
              </linearGradient>
            </defs>

            <line
              x1="12"
              y1="110"
              x2="808"
              y2="110"
              stroke="rgba(255,255,255,0.14)"
              strokeDasharray="4 4"
            />
            <text x="16" y="22" fill="#a3a3a3" fontSize="10" fontFamily="monospace">
              +7.0 {reviewedGame.white}
            </text>
            <text x="16" y="210" fill="#a3a3a3" fontSize="10" fontFamily="monospace">
              -7.0 {reviewedGame.black}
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
              const isBest = move.classification === "best" || move.classification === "great";
              const radius = isBlunder || isMistake || isBrilliant ? 5.5 : 3;
              const fill = isBlunder
                ? "#f43f5e"
                : isMistake
                  ? "#fb7185"
                  : isBrilliant
                    ? "#06B6D4"
                    : isBest
                      ? "#10B981"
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
          <AlertTriangle className="size-4 text-[#a78bfa]" />
          <h2 className="text-base font-semibold text-white">
            Critical Turning Points & Mistakes
          </h2>
        </div>

        {criticalMoments.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-sm text-neutral-300">
            <Sparkles className="size-4 text-[#10B981]" />
            Clean game! No major inaccuracies, mistakes, or blunders detected.
          </div>
        ) : (
          <div className="space-y-2.5">
            {criticalMoments.map((m) => (
              <div
                key={m.ply}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 sm:flex-row sm:items-center"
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
                          ? "border-[#06B6D4]/50 bg-[#06B6D4]/18 text-[#22d3ee]"
                          : m.classification === "inaccuracy"
                            ? "border-[#8B5CF6]/45 bg-[#8B5CF6]/18 text-[#a78bfa]"
                            : "border-rose-500/45 bg-rose-500/15 text-rose-400",
                      )}
                    >
                      {formatClassificationGlyph(m.classification)}{" "}
                      {formatClassificationLabel(m.classification)}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                      {m.phase}
                    </span>
                  </div>
                  <p className="text-xs font-light leading-relaxed text-neutral-300">{m.coachNote}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      jumpToReviewPly(m.ply);
                      navigate("/review");
                    }}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/12"
                  >
                    Inspect in Review
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendPositionToBoard(m.fenBefore);
                      navigate("/board");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-1.5 text-xs font-medium text-[#a78bfa] transition hover:bg-[#8B5CF6]/25"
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
