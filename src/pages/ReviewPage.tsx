import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type PieceSymbol } from "chess.js";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crown,
  RotateCcw,
  Send,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ChessBoard, EvalBar } from "@/components/chess-board";
import { useChess } from "@/context/chess-context";
import {
  formatClassificationGlyph,
  formatClassificationLabel,
} from "@/services/coach";
import { SAMPLE_GAMES } from "@/services/openings";
import type { MoveClassification } from "@/types/chess";
import { cn } from "@/lib/utils";

function chipClasses(c: MoveClassification): string {
  switch (c) {
    case "brilliant":
      return "border-[#ffb347]/50 bg-[#ffb347]/20 text-[#ffb347]";
    case "great":
    case "best":
      return "border-white/30 bg-white/15 text-white";
    case "excellent":
    case "good":
    case "book":
      return "border-white/10 bg-white/[0.06] text-[#d4d4d6]";
    case "inaccuracy":
      return "border-[#ffb347]/40 bg-[#ffb347]/15 text-[#ffb347]";
    case "mistake":
      return "border-[#ff6b4a]/45 bg-[#ff6b4a]/15 text-[#ff6b4a]";
    case "blunder":
    case "missed_win":
      return "border-[#ff2f3a]/50 bg-[#ff2f3a]/20 text-[#ff2f3a]";
  }
}

export function ReviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const pgnRef = useRef<HTMLTextAreaElement>(null);

  const {
    pgnInput,
    setPgnInput,
    reviewedGame,
    activePly,
    setActivePly,
    useStockfish,
    setUseStockfish,
    stockfishReady,
    isAnalyzing,
    analysisProgress,
    analysisError,
    quota,
    remainingFreeReviews,
    setTier,
    runReview,
    loadSampleAndReview,
    sendPositionToBoard,
  } = useChess();

  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [retryState, setRetryState] = useState<{
    ply: number;
    status: "prompt" | "solved" | "try_again";
    feedback: string;
  } | null>(null);

  // Focus PGN textarea when arriving via "Analyze PGN" keycap CTA
  useEffect(() => {
    const state = location.state as { focusPgn?: number } | null;
    if (state?.focusPgn) {
      window.setTimeout(() => {
        pgnRef.current?.focus();
      }, 60);
    }
  }, [location.state]);

  // Auto-analyze default sample on first visit if no game reviewed yet
  useEffect(() => {
    if (!reviewedGame && !isAnalyzing) {
      loadSampleAndReview("opera-game");
    }
  }, [reviewedGame, isAnalyzing, loadSampleAndReview]);

  // Keyboard navigation Left/Right/Home/End
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      if (!reviewedGame) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRetryState(null);
        setActivePly(Math.max(0, activePly - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setRetryState(null);
        setActivePly(Math.min(reviewedGame.moves.length, activePly + 1));
      } else if (e.key === "Home") {
        e.preventDefault();
        setRetryState(null);
        setActivePly(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setRetryState(null);
        setActivePly(reviewedGame.moves.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reviewedGame, activePly, setActivePly]);

  const currentMove = useMemo(() => {
    if (!reviewedGame || activePly === 0) return null;
    return reviewedGame.moves[activePly - 1] ?? null;
  }, [reviewedGame, activePly]);

  const currentFen = useMemo(() => {
    if (!reviewedGame) {
      return "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    }
    if (retryState && currentMove && retryState.ply === currentMove.ply && retryState.status !== "solved") {
      return currentMove.fenBefore;
    }
    if (activePly === 0) {
      return reviewedGame.moves[0]?.fenBefore ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    }
    return currentMove?.fenAfter ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  }, [reviewedGame, activePly, currentMove, retryState]);

  const bestArrow = useMemo(() => {
    if (!currentMove || retryState) return null;
    const isMistake =
      currentMove.classification === "inaccuracy" ||
      currentMove.classification === "mistake" ||
      currentMove.classification === "blunder" ||
      currentMove.classification === "missed_win";
    if (!isMistake || !currentMove.bestMoveUci || currentMove.bestMoveUci.length < 4) return null;
    return {
      from: currentMove.bestMoveUci.slice(0, 2),
      to: currentMove.bestMoveUci.slice(2, 4),
    };
  }, [currentMove, retryState]);

  const handleRetryMove = (from: string, to: string, promotion?: PieceSymbol) => {
    if (!retryState || !currentMove) return false;
    const uci = `${from}${to}${promotion ?? ""}`;
    const chess = new Chess(currentMove.fenBefore);
    const played = chess.move({ from, to, promotion });
    if (!played) return false;

    if (uci === currentMove.bestMoveUci || played.san === currentMove.bestMoveSan) {
      setRetryState({
        ply: currentMove.ply,
        status: "solved",
        feedback: `Spot on! ${played.san} is the engine's top move.`,
      });
      return true;
    }

    if (uci === currentMove.uci) {
      setRetryState({
        ply: currentMove.ply,
        status: "try_again",
        feedback: `That's ${played.san}, the mistake from the game. Try finding ${currentMove.bestMoveSan ?? "a stronger move"}!`,
      });
      return false;
    }

    setRetryState({
      ply: currentMove.ply,
      status: "try_again",
      feedback: `${played.san} is legal, but the engine recommends ${currentMove.bestMoveSan ?? "another continuation"}. Try again!`,
    });
    return false;
  };

  const canRetryCurrent =
    currentMove &&
    (currentMove.classification === "inaccuracy" ||
      currentMove.classification === "mistake" ||
      currentMove.classification === "blunder" ||
      currentMove.classification === "missed_win");

  const pairedMoves = useMemo(() => {
    if (!reviewedGame) return [];
    const pairs: Array<{
      moveNumber: number;
      white?: (typeof reviewedGame.moves)[number];
      black?: (typeof reviewedGame.moves)[number];
    }> = [];
    for (let i = 0; i < reviewedGame.moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: reviewedGame.moves[i],
        black: reviewedGame.moves[i + 1],
      });
    }
    return pairs;
  }, [reviewedGame]);

  const evalCp = currentMove ? currentMove.evalAfterWhiteCp : 20;
  const mate = currentMove ? currentMove.mateAfter : null;

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-24 sm:px-6">
      {/* Top workspace bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Game Review</h1>
          <p className="text-xs text-[#9c9c9d]">
            {reviewedGame
              ? `${reviewedGame.white} vs ${reviewedGame.black} · ${reviewedGame.eco} ${reviewedGame.openingName}`
              : "Paste a PGN or choose a sample Grandmaster game."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Engine toggle */}
          <button
            type="button"
            onClick={() => setUseStockfish(!useStockfish)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
              useStockfish
                ? "border-[#ffb347]/40 bg-[#ffb347]/12 text-[#ffb347]"
                : "border-white/10 bg-white/[0.04] text-[#9c9c9d]",
            )}
            title="Toggle Stockfish 19 Lite WASM vs Fast PST Evaluator"
          >
            <Cpu className="size-3.5" />
            {useStockfish
              ? stockfishReady
                ? "Stockfish 19 Lite"
                : "SF19 Initializing"
              : "Fast Heuristic"}
          </button>

          {/* Free vs Pro daily review quota toggle */}
          <button
            type="button"
            onClick={() => setTier(quota.tier === "free" ? "pro" : "free")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
              quota.tier === "pro"
                ? "border-[#ff2f3a]/50 bg-[#ff2f3a]/15 text-white"
                : "border-white/12 bg-white/[0.04] text-[#9c9c9d] hover:text-white",
            )}
            title="Toggle Free (3/day) vs Pro (Unlimited) tier"
          >
            <Crown className="size-3.5 text-[#ffb347]" />
            {quota.tier === "pro"
              ? "PRO · Unlimited"
              : `FREE · ${remainingFreeReviews}/3 left`}
          </button>
        </div>
      </div>

      {/* Main workspace grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left column: Eval bar + Board + Navigation */}
        <div className="flex flex-col gap-3">
          <div className="flex items-stretch gap-3">
            <div className="hidden h-auto self-stretch sm:block">
              <EvalBar evalCp={evalCp} mate={mate} orientation={orientation} className="h-full" />
            </div>

            <div className="w-full">
              <ChessBoard
                fen={currentFen}
                orientation={orientation}
                interactive={Boolean(retryState && retryState.status !== "solved")}
                onMove={handleRetryMove}
                lastMove={
                  currentMove && !retryState
                    ? { from: currentMove.from, to: currentMove.to }
                    : null
                }
                classification={currentMove && !retryState ? currentMove.classification : null}
                bestMoveArrow={bestArrow}
              />
            </div>
          </div>

          {/* Transport controls */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setRetryState(null);
                  setActivePly(0);
                }}
                disabled={!reviewedGame || activePly === 0}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-[#d4d4d6] transition hover:bg-white/10 disabled:opacity-35"
                aria-label="First move"
              >
                <ChevronFirst className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRetryState(null);
                  setActivePly(Math.max(0, activePly - 1));
                }}
                disabled={!reviewedGame || activePly === 0}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-[#d4d4d6] transition hover:bg-white/10 disabled:opacity-35"
                aria-label="Previous move"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!reviewedGame) return;
                  setRetryState(null);
                  setActivePly(Math.min(reviewedGame.moves.length, activePly + 1));
                }}
                disabled={!reviewedGame || activePly >= reviewedGame.moves.length}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-[#d4d4d6] transition hover:bg-white/10 disabled:opacity-35"
                aria-label="Next move"
              >
                <ChevronRight className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!reviewedGame) return;
                  setRetryState(null);
                  setActivePly(reviewedGame.moves.length);
                }}
                disabled={!reviewedGame || activePly >= reviewedGame.moves.length}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-[#d4d4d6] transition hover:bg-white/10 disabled:opacity-35"
                aria-label="Last move"
              >
                <ChevronLast className="size-4" />
              </button>
            </div>

            <span className="font-mono text-xs text-[#9c9c9d]">
              Ply {activePly} / {reviewedGame?.moves.length ?? 0}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#d4d4d6] transition hover:text-white"
              >
                <ArrowLeftRight className="size-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => {
                  sendPositionToBoard(currentFen);
                  navigate("/board");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffb347]/35 bg-[#ffb347]/12 px-2.5 py-1.5 text-xs font-medium text-[#ffb347] transition hover:bg-[#ffb347]/20"
              >
                <Send className="size-3.5" />
                Send Position to Board
              </button>
            </div>
          </div>

          {/* Virtual Coach Card */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-[#ffb347]" />
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-white">
                  Virtual Coach
                </span>
                {currentMove && (
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold",
                      chipClasses(currentMove.classification),
                    )}
                  >
                    {formatClassificationGlyph(currentMove.classification)}{" "}
                    {formatClassificationLabel(currentMove.classification)}
                  </span>
                )}
              </div>

              {canRetryCurrent && (
                <button
                  type="button"
                  onClick={() =>
                    setRetryState(
                      retryState?.ply === currentMove.ply
                        ? null
                        : {
                            ply: currentMove.ply,
                            status: "prompt",
                            feedback: `Find a stronger move for ${currentMove.color === "w" ? "White" : "Black"} instead of ${currentMove.san}.`,
                          },
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ff2f3a]/50 bg-[#ff2f3a]/15 px-3 py-1 text-xs font-medium text-white transition hover:bg-[#ff2f3a]/25"
                >
                  <RotateCcw className="size-3" />
                  {retryState?.ply === currentMove.ply ? "Exit Retry" : "Retry Mistake"}
                </button>
              )}
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#d4d4d6]">
              {retryState
                ? retryState.feedback
                : currentMove
                  ? currentMove.coachNote
                  : "Starting position. Step forward with the arrow keys or click any move to inspect its evaluation and coach breakdown."}
            </p>
          </div>
        </div>

        {/* Right column: Summary + Move List + PGN Import */}
        <div className="flex flex-col gap-4">
          {/* Accuracy & Rating Summary */}
          {reviewedGame && (
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                  Match Summary
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/insights")}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-xs text-[#ffb347] hover:underline"
                >
                  <TrendingUp className="size-3.5" />
                  Phase Insights
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between text-xs text-[#9c9c9d]">
                    <span className="truncate font-medium text-white">{reviewedGame.white}</span>
                    <span className="font-mono">Est. {reviewedGame.estimatedWhiteElo}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-white">
                      {reviewedGame.whiteAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-[#9c9c9d]">
                      {reviewedGame.whiteCounts.mistake}M · {reviewedGame.whiteCounts.blunder}B
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between text-xs text-[#9c9c9d]">
                    <span className="truncate font-medium text-white">{reviewedGame.black}</span>
                    <span className="font-mono">Est. {reviewedGame.estimatedBlackElo}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-white">
                      {reviewedGame.blackAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-[#9c9c9d]">
                      {reviewedGame.blackCounts.mistake}M · {reviewedGame.blackCounts.blunder}B
                    </span>
                  </div>
                </div>
              </div>

              {/* Key moments strip */}
              {reviewedGame.moves.some((m) => m.isKeyMoment) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3">
                  <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-[#9c9c9d]">
                    Key Moments:
                  </span>
                  {reviewedGame.moves
                    .filter((m) => m.isKeyMoment)
                    .slice(0, 6)
                    .map((m) => (
                      <button
                        key={m.ply}
                        type="button"
                        onClick={() => {
                          setRetryState(null);
                          setActivePly(m.ply);
                        }}
                        className={cn(
                          "cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[11px] transition hover:brightness-125",
                          chipClasses(m.classification),
                        )}
                      >
                        {m.moveNumber}
                        {m.color === "w" ? "." : "..."}
                        {m.san}
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Move list */}
          <div className="glass-panel flex max-h-[290px] flex-col rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                Move Classification
              </span>
              <span className="font-mono text-[11px] text-[#9c9c9d]">
                Use ← / → arrow keys
              </span>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto pr-1">
              {pairedMoves.map((row) => (
                <div
                  key={row.moveNumber}
                  className="grid grid-cols-[36px_1fr_1fr] items-center gap-1.5 text-sm"
                >
                  <span className="font-mono text-xs text-[#9c9c9d]">{row.moveNumber}.</span>

                  {row.white ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRetryState(null);
                        setActivePly(row.white!.ply);
                      }}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 font-mono text-xs transition",
                        activePly === row.white.ply
                          ? "border-[#ffb347]/60 bg-white/12 text-white"
                          : "border-transparent bg-white/[0.02] text-[#d4d4d6] hover:bg-white/[0.06]",
                      )}
                    >
                      <span>{row.white.san}</span>
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px]",
                          chipClasses(row.white.classification),
                        )}
                      >
                        {formatClassificationGlyph(row.white.classification)}
                      </span>
                    </button>
                  ) : (
                    <div />
                  )}

                  {row.black ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRetryState(null);
                        setActivePly(row.black!.ply);
                      }}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 font-mono text-xs transition",
                        activePly === row.black.ply
                          ? "border-[#ffb347]/60 bg-white/12 text-white"
                          : "border-transparent bg-white/[0.02] text-[#d4d4d6] hover:bg-white/[0.06]",
                      )}
                    >
                      <span>{row.black.san}</span>
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px]",
                          chipClasses(row.black.classification),
                        )}
                      >
                        {formatClassificationGlyph(row.black.classification)}
                      </span>
                    </button>
                  ) : (
                    <div />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* PGN Input */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pgn-textarea"
                className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]"
              >
                Import PGN
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_GAMES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => loadSampleAndReview(s.id)}
                    className="cursor-pointer rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-[#9c9c9d] transition hover:text-white disabled:opacity-50"
                  >
                    {s.label.split(" (")[0]}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              ref={pgnRef}
              id="pgn-textarea"
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              rows={4}
              placeholder="Paste PGN moves or headers here..."
              className="w-full rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-xs text-white placeholder:text-[#9c9c9d]/50 focus:border-[#ffb347] focus:outline-none"
            />

            {analysisError && (
              <p className="mt-2 rounded-lg border border-[#ff2f3a]/40 bg-[#ff2f3a]/15 px-3 py-2 text-xs text-[#ff6b4a]">
                {analysisError}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => loadSampleAndReview("opera-game")}
                className="cursor-pointer rounded-lg border border-white/12 bg-transparent px-3 py-2 text-xs font-medium text-[#9c9c9d] transition hover:text-white disabled:opacity-50"
              >
                Load Sample Game
              </button>

              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => runReview(pgnInput)}
                className="keycap-cta cursor-pointer px-4 py-2 disabled:opacity-60"
              >
                {isAnalyzing && analysisProgress
                  ? `Analyzing ${analysisProgress.done}/${analysisProgress.total}...`
                  : "Analyze Game"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default ReviewPage;
