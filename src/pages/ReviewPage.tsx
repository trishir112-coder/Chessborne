import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type PieceSymbol } from "chess.js";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  Award,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ChessBoard, EvalBar } from "@/components/chess-board";
import { ChesscomImporter } from "@/components/chesscom-importer";
import { EngineControls } from "@/components/engine-controls";
import { ShinyBorderButton } from "@/components/ui/shiny-border-button";
import { useChess } from "@/context/chess-context";
import {
  formatClassificationGlyph,
  formatClassificationLabel,
  getPerformanceTier,
} from "@/services/coach";
import { SAMPLE_GAMES } from "@/services/openings";
import { isSoundEnabled, playMoveSound, setSoundEnabled } from "@/services/sounds";
import type { MoveClassification } from "@/types/chess";
import { cn } from "@/lib/utils";

function chipClasses(c: MoveClassification): string {
  switch (c) {
    case "brilliant":
      return "border-[#06B6D4]/50 bg-[#06B6D4]/18 text-[#22d3ee]";
    case "great":
    case "best":
      return "border-[#10B981]/50 bg-[#10B981]/18 text-[#10B981]";
    case "excellent":
    case "good":
    case "book":
      return "border-white/10 bg-white/[0.06] text-neutral-300";
    case "inaccuracy":
      return "border-[#8B5CF6]/45 bg-[#8B5CF6]/18 text-[#a78bfa]";
    case "mistake":
      return "border-rose-400/45 bg-rose-400/15 text-rose-300";
    case "blunder":
    case "missed_win":
      return "border-rose-500/55 bg-rose-500/20 text-rose-400";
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
    reviewOrientation,
    isAnalyzing,
    analysisProgress,
    analysisError,
    runReview,
    loadSampleAndReview,
    sendPositionToBoard,
  } = useChess();

  const [orientation, setOrientation] = useState<"w" | "b">(reviewOrientation);
  const [importMode, setImportMode] = useState<"chesscom" | "pgn">("pgn");
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);
  const [retryState, setRetryState] = useState<{
    ply: number;
    status: "prompt" | "solved" | "try_again";
    feedback: string;
  } | null>(null);

  useEffect(() => {
    setOrientation(reviewOrientation);
  }, [reviewOrientation, reviewedGame?.id]);

  useEffect(() => {
    const state = location.state as { focusPgn?: number } | null;
    if (state?.focusPgn) {
      setImportMode("pgn");
      window.setTimeout(() => {
        pgnRef.current?.focus();
      }, 60);
    }
  }, [location.state]);

  useEffect(() => {
    if (!reviewedGame && !isAnalyzing) {
      loadSampleAndReview("opera-game");
    }
  }, [reviewedGame, isAnalyzing, loadSampleAndReview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      if (!reviewedGame) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRetryState(null);
        const nextPly = Math.max(0, activePly - 1);
        setActivePly(nextPly);
        if (nextPly > 0) playMoveSound({ san: reviewedGame.moves[nextPly - 1]?.san });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setRetryState(null);
        const nextPly = Math.min(reviewedGame.moves.length, activePly + 1);
        setActivePly(nextPly);
        if (nextPly > activePly) {
          playMoveSound({ san: reviewedGame.moves[nextPly - 1]?.san });
        }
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
      playMoveSound({ san: played.san });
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

  const topPlayer = reviewedGame
    ? orientation === "w"
      ? {
          name: reviewedGame.black,
          elo: reviewedGame.blackElo,
          est: reviewedGame.estimatedBlackElo,
          acc: reviewedGame.blackAccuracy,
          color: "b" as const,
        }
      : {
          name: reviewedGame.white,
          elo: reviewedGame.whiteElo,
          est: reviewedGame.estimatedWhiteElo,
          acc: reviewedGame.whiteAccuracy,
          color: "w" as const,
        }
    : null;

  const bottomPlayer = reviewedGame
    ? orientation === "w"
      ? {
          name: reviewedGame.white,
          elo: reviewedGame.whiteElo,
          est: reviewedGame.estimatedWhiteElo,
          acc: reviewedGame.whiteAccuracy,
          color: "w" as const,
        }
      : {
          name: reviewedGame.black,
          elo: reviewedGame.blackElo,
          est: reviewedGame.estimatedBlackElo,
          acc: reviewedGame.blackAccuracy,
          color: "b" as const,
        }
    : null;

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-28 sm:px-6">
      {/* Top workspace bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[34px] font-normal leading-tight tracking-[-0.02em] text-white">
            Game Review
          </h1>
          <p className="text-xs text-neutral-400">
            {reviewedGame
              ? `${reviewedGame.white} vs ${reviewedGame.black} · ${reviewedGame.eco} ${reviewedGame.openingName}`
              : "Import from Chess.com, paste a PGN, or choose a Grandmaster game."}
          </p>
        </div>

        <EngineControls />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left column: Player strips + Eval bar + Board + Navigation + Virtual Coach */}
        <div className="flex flex-col gap-3">
          {topPlayer && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0a0a0a]/70 px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    "inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white/30",
                    topPlayer.color === "w" ? "bg-white" : "bg-neutral-900",
                  )}
                />
                <span className="truncate text-sm font-medium text-white">{topPlayer.name}</span>
                {topPlayer.elo && (
                  <span className="font-mono text-xs text-neutral-400">({topPlayer.elo})</span>
                )}
              </div>
              <span className="font-mono text-xs text-[#22d3ee]">{topPlayer.acc}%</span>
            </div>
          )}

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

          {bottomPlayer && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0a0a0a]/70 px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    "inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white/30",
                    bottomPlayer.color === "w" ? "bg-white" : "bg-neutral-900",
                  )}
                />
                <span className="truncate text-sm font-medium text-white">{bottomPlayer.name}</span>
                {bottomPlayer.elo && (
                  <span className="font-mono text-xs text-neutral-400">({bottomPlayer.elo})</span>
                )}
              </div>
              <span className="font-mono text-xs text-[#a78bfa]">{bottomPlayer.acc}%</span>
            </div>
          )}

          <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setRetryState(null);
                  setActivePly(0);
                }}
                disabled={!reviewedGame || activePly === 0}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-neutral-300 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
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
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-neutral-300 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
                aria-label="Previous move"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!reviewedGame) return;
                  setRetryState(null);
                  const next = Math.min(reviewedGame.moves.length, activePly + 1);
                  setActivePly(next);
                  if (next > activePly) playMoveSound({ san: reviewedGame.moves[next - 1]?.san });
                }}
                disabled={!reviewedGame || activePly >= reviewedGame.moves.length}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-neutral-300 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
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
                className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-neutral-300 transition hover:bg-white/10 hover:text-white disabled:opacity-35"
                aria-label="Last move"
              >
                <ChevronLast className="size-4" />
              </button>
            </div>

            <span className="font-mono text-xs text-neutral-400">
              Ply {activePly} / {reviewedGame?.moves.length ?? 0}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  setSoundEnabled(next);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-neutral-300 transition hover:text-white"
                aria-label={soundOn ? "Mute board sounds" : "Enable board sounds"}
                title={soundOn ? "Sound On" : "Sound Off"}
              >
                {soundOn ? <Volume2 className="size-3.5 text-[#22d3ee]" /> : <VolumeX className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 transition hover:text-white"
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-2.5 py-1.5 text-xs font-medium text-[#a78bfa] transition hover:bg-[#8B5CF6]/25"
              >
                <Send className="size-3.5" />
                Send Position to Board
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-[#22d3ee]" />
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-white">
                  Virtual Coach
                </span>
                {currentMove && (
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold",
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
                            feedback: `Find a stronger move for ${
                              currentMove.color === "w"
                                ? (reviewedGame?.white ?? "Player 1")
                                : (reviewedGame?.black ?? "Player 2")
                            } instead of ${currentMove.san}.`,
                          },
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 px-3 py-1 text-xs font-medium text-white transition hover:bg-[#8B5CF6]/30"
                >
                  <RotateCcw className="size-3" />
                  {retryState?.ply === currentMove.ply ? "Exit Retry" : "Retry Mistake"}
                </button>
              )}
            </div>

            <p className="mt-2.5 text-sm font-light leading-relaxed text-neutral-300">
              {retryState
                ? retryState.feedback
                : currentMove
                  ? currentMove.coachNote
                  : "Starting position. Step forward with the arrow keys or click any move to inspect its evaluation and coach breakdown."}
            </p>
          </div>
        </div>

        {/* Right column: Summary + Move List + PGN/Chess.com Import */}
        <div className="flex flex-col gap-4">
          {reviewedGame && (
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                  Match Summary
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/insights")}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-xs text-[#22d3ee] hover:underline"
                >
                  <TrendingUp className="size-3.5" />
                  Phase Insights
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="truncate font-medium text-white">{reviewedGame.white}</span>
                    <span className="font-mono">Est. {reviewedGame.estimatedWhiteElo}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-white">
                      {reviewedGame.whiteAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400">
                      {reviewedGame.whiteCounts.mistake}M · {reviewedGame.whiteCounts.blunder}B
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="truncate font-medium text-white">{reviewedGame.black}</span>
                    <span className="font-mono">Est. {reviewedGame.estimatedBlackElo}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-[#a78bfa]">
                      {reviewedGame.blackAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400">
                      {reviewedGame.blackCounts.mistake}M · {reviewedGame.blackCounts.blunder}B
                    </span>
                  </div>
                </div>
              </div>

              {/* Chess.com-Style Estimated Match Rating Section */}
              <div className="mt-3 rounded-xl border border-[#8B5CF6]/25 bg-gradient-to-r from-[#8B5CF6]/10 via-[#0a0a0a]/60 to-[#06B6D4]/10 p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#a78bfa]">
                    <Award className="size-3.5 text-[#22d3ee]" />
                    Estimated Match Rating
                  </span>
                  <span className="font-mono text-[10px] text-neutral-400">
                    Game Rating
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      name: reviewedGame.white,
                      est: reviewedGame.estimatedWhiteElo,
                      actual: reviewedGame.whiteElo,
                      color: "w" as const,
                    },
                    {
                      name: reviewedGame.black,
                      est: reviewedGame.estimatedBlackElo,
                      actual: reviewedGame.blackElo,
                      color: "b" as const,
                    },
                  ].map((p) => {
                    const delta = p.actual ? p.est - p.actual : null;
                    return (
                      <div
                        key={p.color}
                        className="rounded-xl border border-white/10 bg-black/55 px-3 py-2.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-block h-2 w-2 shrink-0 rounded-full border border-white/30",
                              p.color === "w" ? "bg-white" : "bg-neutral-900",
                            )}
                          />
                          <span className="truncate text-xs font-medium text-neutral-200">
                            {p.name}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-baseline gap-2">
                          <span
                            className={cn(
                              "font-mono text-2xl font-bold",
                              p.color === "w" ? "text-white" : "text-[#22d3ee]",
                            )}
                          >
                            {p.est}
                          </span>
                          {delta !== null && (
                            <span
                              className={cn(
                                "font-mono text-[11px] font-semibold",
                                delta >= 0 ? "text-[#10B981]" : "text-rose-400",
                              )}
                            >
                              {delta >= 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-neutral-400">
                          <span>{getPerformanceTier(p.est)}</span>
                          {p.actual && <span>Base {p.actual}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {reviewedGame.moves.some((m) => m.isKeyMoment) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-3">
                  <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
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

          <div className="glass-panel flex max-h-[290px] flex-col rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                Move Classification
              </span>
              <span className="font-mono text-[11px] text-neutral-500">
                Use ← / → arrow keys
              </span>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto pr-1">
              {pairedMoves.map((row) => (
                <div
                  key={row.moveNumber}
                  className="grid grid-cols-[36px_1fr_1fr] items-center gap-1.5 text-sm"
                >
                  <span className="font-mono text-xs text-neutral-500">{row.moveNumber}.</span>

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
                          ? "border-[#8B5CF6]/70 bg-[#8B5CF6]/15 text-white"
                          : "border-transparent bg-white/[0.02] text-neutral-300 hover:bg-white/[0.06]",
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
                          ? "border-[#8B5CF6]/70 bg-[#8B5CF6]/15 text-white"
                          : "border-transparent bg-white/[0.02] text-neutral-300 hover:bg-white/[0.06]",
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

          {/* PGN & Chess.com Import */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setImportMode("chesscom")}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 font-mono text-[11px] font-medium transition",
                    importMode === "chesscom"
                      ? "bg-[#8B5CF6] text-white"
                      : "text-neutral-400 hover:text-white",
                  )}
                >
                  Chess.com
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode("pgn")}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 font-mono text-[11px] font-medium transition",
                    importMode === "pgn"
                      ? "bg-[#8B5CF6] text-white"
                      : "text-neutral-400 hover:text-white",
                  )}
                >
                  Paste PGN
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_GAMES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => loadSampleAndReview(s.id)}
                    className="cursor-pointer rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-neutral-400 transition hover:text-white disabled:opacity-50"
                  >
                    {s.label.split(" (")[0]}
                  </button>
                ))}
              </div>
            </div>

            {importMode === "chesscom" ? (
              <ChesscomImporter compact />
            ) : (
              <>
                <textarea
                  ref={pgnRef}
                  id="pgn-textarea"
                  value={pgnInput}
                  onChange={(e) => setPgnInput(e.target.value)}
                  rows={4}
                  placeholder="Paste PGN moves or headers here..."
                  className="w-full rounded-xl border border-white/10 bg-black/55 p-3 font-mono text-xs text-white placeholder:text-neutral-500 focus:border-[#8B5CF6] focus:outline-none"
                />

                {analysisError && (
                  <p className="mt-2 rounded-lg border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-400">
                    {analysisError}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => loadSampleAndReview("opera-game")}
                    className="cursor-pointer rounded-lg border border-white/10 bg-transparent px-3 py-2 text-xs font-medium text-neutral-400 transition hover:text-white disabled:opacity-50"
                  >
                    Load Sample Game
                  </button>

                  <ShinyBorderButton
                    disabled={isAnalyzing}
                    onClick={() => runReview(pgnInput, { forceReanalyze: true })}
                    className="px-5 py-2 text-xs"
                  >
                    {isAnalyzing && analysisProgress
                      ? `Analyzing ${analysisProgress.done}/${analysisProgress.total}...`
                      : "Analyze Game"}
                  </ShinyBorderButton>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default ReviewPage;
