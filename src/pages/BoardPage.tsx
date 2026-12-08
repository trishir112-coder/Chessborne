import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type PieceSymbol } from "chess.js";
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Copy,
  Cpu,
  Database,
  Download,
  Edit3,
  Eraser,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { ChessBoard, EvalBar } from "@/components/chess-board";
import { BoardEditorModal } from "@/components/board-editor-modal";
import { useChess } from "@/context/chess-context";
import { analyzePosition, playEngineMove } from "@/services/engine";
import { detectOpening } from "@/services/openings";
import { evaluateFast } from "@/services/pst-evaluator";
import {
  countFenPieces,
  fetchOpeningExplorer,
  fetchTablebase,
} from "@/services/tablebase-explorer";
import type {
  BoardArrow,
  ExplorerData,
  PositionAnalysis,
  TablebaseResult,
} from "@/types/chess";
import { cn } from "@/lib/utils";

interface HistoryNode {
  fen: string;
  san: string | null;
  uci: string | null;
  from?: string;
  to?: string;
  comment?: string;
}

export function BoardPage() {
  const {
    boardFen,
    setBoardFen,
    savedGames,
    useStockfish,
    setUseStockfish,
    stockfishReady,
    engineStatus,
    setThreads,
  } = useChess();

  const [history, setHistory] = useState<HistoryNode[]>(() => [
    { fen: boardFen, san: null, uci: null },
  ]);
  const [cursor, setCursor] = useState<number>(0);
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [rightTab, setRightTab] = useState<"engine" | "explorer" | "tablebase">("engine");

  // Annotations
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [highlights, setHighlights] = useState<string[]>([]);

  // Engine analysis state
  const [analysis, setAnalysis] = useState<PositionAnalysis>(() => evaluateFast(boardFen, 3));
  const [searching, setSearching] = useState<boolean>(false);

  // Play vs Computer
  const [vsComputer, setVsComputer] = useState<boolean>(false);
  const [computerColor, setComputerColor] = useState<"w" | "b">("b");
  const [computerSkill, setComputerSkill] = useState<number>(12);
  const [engineThinking, setEngineThinking] = useState<boolean>(false);

  // Opening Explorer state
  const [explorerSource, setExplorerSource] = useState<"masters" | "lichess" | "personal">("masters");
  const [ratingFilter, setRatingFilter] = useState<string>("1600,1800,2000,2200,2500");
  const [speedFilter, setSpeedFilter] = useState<string>("blitz,rapid,classical");
  const [explorerData, setExplorerData] = useState<ExplorerData | null>(null);
  const [explorerError, setExplorerError] = useState<string | null>(null);

  // 7-Piece Tablebase state
  const [tablebaseData, setTablebaseData] = useState<TablebaseResult | null>(null);
  const [tablebaseError, setTablebaseError] = useState<string | null>(null);
  const [tablebaseLoading, setTablebaseLoading] = useState<boolean>(false);

  // FEN / Editor modal
  const [fenInput, setFenInput] = useState<string>(boardFen);
  const [copiedFen, setCopiedFen] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);

  // Sync when boardFen changes externally (e.g. "Send Position to Board")
  useEffect(() => {
    const currentNode = history[cursor];
    if (currentNode && currentNode.fen === boardFen) return;
    setHistory([{ fen: boardFen, san: null, uci: null }]);
    setCursor(0);
    setFenInput(boardFen);
    setArrows([]);
    setHighlights([]);
  }, [boardFen]);

  const activeNode = history[cursor] ?? history[0];
  const currentFen = activeNode.fen;
  const sanHistory = useMemo(
    () => history.slice(1, cursor + 1).map((n) => n.san!).filter(Boolean),
    [history, cursor],
  );
  const localOpening = useMemo(() => detectOpening(sanHistory), [sanHistory]);
  const pieceCount = useMemo(() => countFenPieces(currentFen), [currentFen]);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  // Run Stockfish 19 Lite / PST live evaluation on currentFen
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Immediate zero-latency baseline
    setAnalysis(evaluateFast(currentFen, 3));
    if (!useStockfish) {
      setSearching(false);
      return;
    }

    setSearching(true);
    const debounceId = window.setTimeout(() => {
      analyzePosition(currentFen, {
        preferStockfish: true,
        depth: 12,
        multiPv: 3,
        movetimeMs: 900,
        signal: controller.signal,
        onProgress: (partial) => {
          if (!controller.signal.aborted) setAnalysis(partial);
        },
      })
        .then((res) => {
          if (!controller.signal.aborted) {
            setAnalysis(res);
            setSearching(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 90);

    return () => {
      window.clearTimeout(debounceId);
      controller.abort();
    };
  }, [currentFen, useStockfish]);

  // 7-Piece Tablebase query when <= 7 pieces remain
  useEffect(() => {
    if (pieceCount > 7) {
      setTablebaseData(null);
      setTablebaseError(null);
      return;
    }
    let cancelled = false;
    setTablebaseLoading(true);
    setTablebaseError(null);
    fetchTablebase(currentFen)
      .then((res) => {
        if (!cancelled) {
          setTablebaseData(res);
          setTablebaseLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTablebaseLoading(false);
          setTablebaseError("Unable to reach Lichess 7-piece Syzygy tablebase API (check internet connection).");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentFen, pieceCount]);

  // Opening Explorer query when explorer tab is open
  useEffect(() => {
    if (rightTab !== "explorer") return;
    let cancelled = false;
    setExplorerError(null);
    fetchOpeningExplorer(currentFen, {
      source: explorerSource,
      ratings: ratingFilter,
      speeds: speedFilter,
      savedGames,
      sanHistory,
    })
      .then((res) => {
        if (!cancelled) setExplorerData(res);
      })
      .catch(() => {
        if (!cancelled) {
          setExplorerError("Opening Explorer API unavailable offline. Switch to 'Your Games' for local PGN stats.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rightTab, currentFen, explorerSource, ratingFilter, speedFilter, savedGames, sanHistory]);

  const applyMove = useCallback(
    (from: string, to: string, promotion?: PieceSymbol): boolean => {
      const chess = new Chess(currentFen);
      try {
        const move = chess.move({ from, to, promotion });
        if (!move) return false;
        const nextFen = chess.fen();
        const nextNode: HistoryNode = {
          fen: nextFen,
          san: move.san,
          uci: `${move.from}${move.to}${move.promotion ?? ""}`,
          from: move.from,
          to: move.to,
        };
        const trimmed = history.slice(0, cursor + 1);
        setHistory([...trimmed, nextNode]);
        setCursor(trimmed.length);
        setBoardFen(nextFen);
        setArrows([]);
        setHighlights([]);
        return true;
      } catch {
        return false;
      }
    },
    [currentFen, history, cursor, setBoardFen],
  );

  // Play vs Computer auto-reply
  useEffect(() => {
    if (!vsComputer) return;
    const chess = new Chess(currentFen);
    if (chess.isGameOver() || chess.turn() !== computerColor) return;

    let cancelled = false;
    setEngineThinking(true);
    const timer = window.setTimeout(async () => {
      const reply = await playEngineMove(currentFen, computerSkill, 450);
      if (cancelled) return;
      setEngineThinking(false);
      if (reply) {
        const from = reply.uci.slice(0, 2);
        const to = reply.uci.slice(2, 4);
        const promo = reply.uci.length > 4 ? (reply.uci[4] as PieceSymbol) : undefined;
        applyMove(from, to, promo);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setEngineThinking(false);
    };
  }, [vsComputer, computerColor, computerSkill, currentFen, applyMove]);

  const playUciMove = (uci: string) => {
    if (!uci || uci.length < 4) return;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
    applyMove(from, to, promo);
  };

  const handleLoadFen = () => {
    try {
      const chess = new Chess(fenInput.trim());
      const clean = chess.fen();
      setHistory([{ fen: clean, san: null, uci: null }]);
      setCursor(0);
      setBoardFen(clean);
    } catch {
      // ignore invalid fen
    }
  };

  const handleReset = () => {
    const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    setHistory([{ fen: startFen, san: null, uci: null }]);
    setCursor(0);
    setBoardFen(startFen);
    setArrows([]);
    setHighlights([]);
  };

  const handleUndo = () => {
    if (cursor > 0) {
      const next = cursor - 1;
      setCursor(next);
      setBoardFen(history[next].fen);
    }
  };

  const handleExportPgn = () => {
    const chess = new Chess(history[0].fen);
    for (let i = 1; i <= cursor; i++) {
      const node = history[i];
      if (node.san) chess.move(node.san);
    }
    navigator.clipboard?.writeText(chess.pgn());
  };

  const bestArrow =
    !vsComputer && analysis.bestMoveUci && analysis.bestMoveUci.length >= 4
      ? { from: analysis.bestMoveUci.slice(0, 2), to: analysis.bestMoveUci.slice(2, 4) }
      : null;

  const gameState = useMemo(() => new Chess(currentFen), [currentFen]);

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-24 sm:px-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Analysis Board</h1>
          <p className="font-mono text-xs text-[#9c9c9d]">
            {localOpening.matchedPlies > 0
              ? `${localOpening.eco} · ${localOpening.name}`
              : `${gameState.turn() === "w" ? "White" : "Black"} to move`}
            {gameState.isCheckmate() ? " · Checkmate" : gameState.isDraw() ? " · Draw" : ""}
            {pieceCount <= 7 ? ` · ${pieceCount} pieces (Tablebase active)` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {useStockfish && engineStatus.variant === "full-mt" && engineStatus.maxThreads > 1 && (
            <label className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-[#d4d4d6]">
              <span>Threads</span>
              <select
                value={engineStatus.threads}
                onChange={(e) => setThreads(parseInt(e.target.value, 10))}
                className="bg-transparent text-[#ffb347] outline-none"
                aria-label="Stockfish thread count"
              >
                {Array.from({ length: engineStatus.maxThreads }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n} className="bg-[#0d0e13] text-white">
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => setUseStockfish(!useStockfish)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
              useStockfish
                ? "border-[#ffb347]/45 bg-[#ffb347]/12 text-[#ffb347]"
                : "border-white/10 bg-white/[0.04] text-[#9c9c9d]",
            )}
          >
            <Cpu className="size-3.5" />
            {useStockfish
              ? stockfishReady
                ? engineStatus.variant === "full-mt"
                  ? `Stockfish 19 (${engineStatus.threads}T) · d${analysis.depth}`
                  : `SF19 Lite · d${analysis.depth}`
                : engineStatus.downloadPercent !== null
                  ? `Downloading SF19 (${engineStatus.downloadPercent}%)`
                  : "Loading SF19..."
              : "PST Heuristic"}
          </button>

          <button
            type="button"
            onClick={() => setVsComputer((v) => !v)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
              vsComputer
                ? "border-[#ff2f3a]/60 bg-[#ff2f3a]/20 text-white"
                : "border-white/10 bg-white/[0.04] text-[#9c9c9d] hover:text-white",
            )}
          >
            <Bot className="size-3.5" />
            {vsComputer
              ? engineThinking
                ? "Engine thinking..."
                : `Vs Engine (${computerColor === "w" ? "W" : "B"})`
              : "Play vs Computer"}
          </button>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
        {/* Left: Eval Bar + Board + Controls */}
        <div className="flex flex-col gap-3">
          <div className="flex items-stretch gap-3">
            <div className="hidden self-stretch sm:block">
              <EvalBar
                evalCp={analysis.evalCp}
                mate={analysis.mate}
                orientation={orientation}
                className="h-full"
              />
            </div>

            <div className="w-full">
              <ChessBoard
                fen={currentFen}
                orientation={orientation}
                interactive={!engineThinking}
                onMove={applyMove}
                lastMove={
                  activeNode.from && activeNode.to
                    ? { from: activeNode.from, to: activeNode.to }
                    : null
                }
                bestMoveArrow={bestArrow}
                userArrows={arrows}
                highlightedSquares={highlights}
                onToggleHighlight={(sq) =>
                  setHighlights((prev) =>
                    prev.includes(sq) ? prev.filter((x) => x !== sq) : [...prev, sq],
                  )
                }
                onAddArrow={(arrow) =>
                  setArrows((prev) => {
                    const exists = prev.some(
                      (a) => a.from === arrow.from && a.to === arrow.to,
                    );
                    return exists
                      ? prev.filter((a) => !(a.from === arrow.from && a.to === arrow.to))
                      : [...prev, arrow];
                  })
                }
                onClearAnnotations={() => {
                  setArrows([]);
                  setHighlights([]);
                }}
              />
            </div>
          </div>

          {/* Board controls */}
          <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={cursor === 0}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#d4d4d6] transition hover:text-white disabled:opacity-35"
              >
                <Undo2 className="size-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#d4d4d6] transition hover:text-white"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#d4d4d6] transition hover:text-white"
              >
                <ArrowLeftRight className="size-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#ffb347]/35 bg-[#ffb347]/10 px-2.5 py-1.5 text-xs font-medium text-[#ffb347] transition hover:bg-[#ffb347]/20"
              >
                <Edit3 className="size-3.5" />
                Set Up Position
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {(arrows.length > 0 || highlights.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setArrows([]);
                    setHighlights([]);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#9c9c9d] hover:text-white"
                >
                  <Eraser className="size-3.5" />
                  Clear Arrows
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPgn}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#9c9c9d] hover:text-white"
                title="Copy PGN to clipboard"
              >
                <Download className="size-3.5" />
                Copy PGN
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#9c9c9d]">
            Tip: Right-click squares to highlight, or right-click drag to draw arrows (hold Shift for crimson).
          </p>
        </div>

        {/* Right panel: Engine / Explorer / 7-Piece Tablebase + Move History + FEN + Comments */}
        <div className="flex flex-col gap-4">
          {/* Play vs Computer settings bar */}
          {vsComputer && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#ff2f3a]/30 p-3.5">
              <div className="flex items-center gap-2">
                <Bot className="size-4 text-[#ff2f3a]" />
                <span className="text-xs font-medium text-white">Engine plays as:</span>
                {(["w", "b"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setComputerColor(c)}
                    className={cn(
                      "cursor-pointer rounded-md border px-2.5 py-1 text-xs transition",
                      computerColor === c
                        ? "border-[#ff2f3a] bg-[#ff2f3a]/20 text-white"
                        : "border-white/10 text-[#9c9c9d]",
                    )}
                  >
                    {c === "w" ? "White" : "Black"}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 font-mono text-xs text-[#9c9c9d]">
                Skill {computerSkill}/20
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={computerSkill}
                  onChange={(e) => setComputerSkill(parseInt(e.target.value, 10))}
                  className="accent-[#ff2f3a]"
                />
              </label>
            </div>
          )}

          {/* Tabbed Intelligence Panel */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
              {[
                { id: "engine" as const, label: "Engine Lines", icon: Cpu },
                { id: "explorer" as const, label: "Opening Explorer", icon: BookOpen },
                {
                  id: "tablebase" as const,
                  label: pieceCount <= 7 ? `Tablebase (${pieceCount}p)` : "7-Piece Tablebase",
                  icon: Database,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = rightTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRightTab(tab.id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                      active
                        ? "border-[#ffb347]/50 bg-[#ffb347]/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-[#9c9c9d] hover:text-white",
                    )}
                  >
                    <Icon className="size-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Engine Multi-PV Lines */}
            {rightTab === "engine" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#9c9c9d]">
                  <span>
                    {analysis.source === "stockfish"
                      ? `${engineStatus.variant === "full-mt" ? `Stockfish 19 Full NNUE (${engineStatus.threads} Threads)` : "Stockfish 19 Lite NNUE"} · Depth ${analysis.depth}`
                      : "Instant PST Heuristic"}
                  </span>
                  <span>{searching ? "Calculating..." : "Ready"}</span>
                </div>

                {analysis.lines.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#9c9c9d]">
                    No legal continuations (game over).
                  </p>
                ) : (
                  analysis.lines.map((line) => {
                    const scoreText =
                      line.mate !== null
                        ? `${line.mate > 0 ? "+" : "-"}M${Math.abs(line.mate)}`
                        : line.scoreCp !== null
                          ? `${line.scoreCp >= 0 ? "+" : ""}${(line.scoreCp / 100).toFixed(2)}`
                          : "0.00";
                    return (
                      <button
                        key={line.multipv}
                        type="button"
                        onClick={() => line.pvUci[0] && playUciMove(line.pvUci[0])}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-left transition hover:border-[#ffb347]/40 hover:bg-white/[0.06]"
                      >
                        <span
                          className={cn(
                            "min-w-[54px] rounded-md px-2 py-1 text-center font-mono text-xs font-semibold",
                            (line.mate ?? line.scoreCp ?? 0) >= 0
                              ? "bg-white text-[#07080a]"
                              : "bg-[#191a20] text-white border border-white/15",
                          )}
                        >
                          {scoreText}
                        </span>
                        <span className="truncate font-mono text-xs text-[#d4d4d6]">
                          {line.pvSan.join(" ")}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: Opening Explorer */}
            {rightTab === "explorer" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "masters", label: "Masters" },
                      { id: "lichess", label: "Player Ratings" },
                      { id: "personal", label: "Your Games" },
                    ] as const
                  ).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setExplorerSource(src.id)}
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition",
                        explorerSource === src.id
                          ? "border-[#ff2f3a]/50 bg-[#ff2f3a]/15 text-white"
                          : "border-white/10 text-[#9c9c9d] hover:text-white",
                      )}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>

                {explorerSource === "lichess" && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={ratingFilter}
                      onChange={(e) => setRatingFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 font-mono text-[11px] text-white"
                    >
                      <option value="1200,1400,1600">Rating: 1200–1600</option>
                      <option value="1600,1800,2000,2200,2500">Rating: 1600–2500+</option>
                      <option value="2000,2200,2500">Rating: 2000+</option>
                    </select>
                    <select
                      value={speedFilter}
                      onChange={(e) => setSpeedFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 font-mono text-[11px] text-white"
                    >
                      <option value="bullet,blitz">Bullet & Blitz</option>
                      <option value="blitz,rapid,classical">Blitz / Rapid / Classical</option>
                      <option value="rapid,classical">Rapid & Classical</option>
                    </select>
                  </div>
                )}

                {explorerError && (
                  <p className="rounded-lg border border-[#ff6b4a]/35 bg-[#ff6b4a]/10 px-3 py-2 text-xs text-[#ff6b4a]">
                    {explorerError}
                  </p>
                )}

                {explorerData && (
                  <div className="space-y-1.5">
                    {explorerData.opening && (
                      <p className="font-mono text-[11px] text-[#ffb347]">
                        {explorerData.opening.eco} · {explorerData.opening.name}
                      </p>
                    )}
                    {explorerData.moves.length === 0 ? (
                      <p className="py-3 text-xs text-[#9c9c9d]">
                        {explorerSource === "personal"
                          ? "No matching positions in your reviewed games yet. Analyze a PGN in Review to populate Your Games."
                          : "No explorer games recorded from this position."}
                      </p>
                    ) : (
                      explorerData.moves.slice(0, 7).map((m) => {
                        const total = m.white + m.draws + m.black || 1;
                        const wPct = (m.white / total) * 100;
                        const dPct = (m.draws / total) * 100;
                        const bPct = (m.black / total) * 100;
                        return (
                          <button
                            key={m.uci}
                            type="button"
                            onClick={() => playUciMove(m.uci)}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-white/8 bg-white/[0.02] px-2.5 py-1.5 transition hover:border-white/20"
                          >
                            <span className="w-12 text-left font-mono text-xs font-semibold text-white">
                              {m.san}
                            </span>
                            <span className="w-16 text-right font-mono text-[11px] text-[#9c9c9d]">
                              {total.toLocaleString()}
                            </span>
                            <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <div style={{ width: `${wPct}%` }} className="bg-[#f2f2f3]" />
                              <div style={{ width: `${dPct}%` }} className="bg-[#9c9c9d]/60" />
                              <div style={{ width: `${bPct}%` }} className="bg-[#ff2f3a]/80" />
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: 7-Piece Syzygy Tablebase */}
            {rightTab === "tablebase" && (
              <div className="space-y-2.5">
                {pieceCount > 7 ? (
                  <p className="py-4 text-xs leading-relaxed text-[#9c9c9d]">
                    7-Piece Syzygy Tablebase activates automatically when{" "}
                    <span className="font-mono text-white">7 or fewer pieces</span> remain on the
                    board (currently <span className="font-mono text-[#ffb347]">{pieceCount}</span>).
                    Use <span className="text-white">Set Up Position</span> to test an endgame.
                  </p>
                ) : tablebaseLoading ? (
                  <p className="py-4 font-mono text-xs text-[#9c9c9d]">
                    Querying 7-piece Syzygy tablebase...
                  </p>
                ) : tablebaseError ? (
                  <p className="rounded-lg border border-[#ff6b4a]/35 bg-[#ff6b4a]/10 px-3 py-2 text-xs text-[#ff6b4a]">
                    {tablebaseError}
                  </p>
                ) : tablebaseData ? (
                  <>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <span className="font-mono text-xs uppercase tracking-wider text-[#ffb347]">
                        Outcome: {tablebaseData.category}
                      </span>
                      {tablebaseData.dtz !== null && (
                        <span className="font-mono text-xs text-[#9c9c9d]">
                          DTZ {tablebaseData.dtz}
                        </span>
                      )}
                    </div>
                    <div className="max-h-48 space-y-1 overflow-y-auto">
                      {tablebaseData.moves.slice(0, 8).map((tm) => (
                        <button
                          key={tm.uci}
                          type="button"
                          onClick={() => playUciMove(tm.uci)}
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-3 py-1.5 font-mono text-xs transition hover:border-[#ffb347]/40"
                        >
                          <span className="font-semibold text-white">{tm.san}</span>
                          <span className="text-[#9c9c9d]">
                            {tm.category}
                            {tm.dtz !== null ? ` · DTZ ${tm.dtz}` : ""}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </div>

          {/* Clickable Move History + Per-Ply Comment */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                Move History
              </span>
              <span className="font-mono text-[11px] text-[#9c9c9d]">
                {history.length - 1} plies
              </span>
            </div>

            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setCursor(0);
                  setBoardFen(history[0].fen);
                }}
                className={cn(
                  "cursor-pointer rounded-md border px-2 py-1 font-mono text-xs transition",
                  cursor === 0
                    ? "border-[#ffb347]/60 bg-white/12 text-white"
                    : "border-white/10 text-[#9c9c9d]",
                )}
              >
                Start
              </button>
              {history.slice(1).map((node, i) => {
                const plyIdx = i + 1;
                return (
                  <button
                    key={`${plyIdx}-${node.uci}`}
                    type="button"
                    onClick={() => {
                      setCursor(plyIdx);
                      setBoardFen(node.fen);
                    }}
                    className={cn(
                      "cursor-pointer rounded-md border px-2 py-1 font-mono text-xs transition",
                      cursor === plyIdx
                        ? "border-[#ffb347]/60 bg-white/12 text-white"
                        : "border-white/8 bg-white/[0.02] text-[#d4d4d6] hover:bg-white/[0.06]",
                    )}
                  >
                    {Math.floor(i / 2) + 1}
                    {i % 2 === 0 ? "." : "..."}
                    {node.san}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={activeNode.comment ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                setHistory((prev) =>
                  prev.map((n, idx) => (idx === cursor ? { ...n, comment: val } : n)),
                );
              }}
              placeholder="Add an annotation comment for this ply..."
              className="mt-3 w-full rounded-lg border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white placeholder:text-[#9c9c9d]/60 focus:border-[#ffb347] focus:outline-none"
            />
          </div>

          {/* Load / Copy FEN */}
          <div className="glass-panel rounded-2xl p-4">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
              FEN Position
            </span>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-[#ffb347] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleLoadFen}
                className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/12"
              >
                Load
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentFen);
                  setCopiedFen(true);
                  window.setTimeout(() => setCopiedFen(false), 1400);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs text-[#d4d4d6] hover:text-white"
              >
                <Copy className="size-3.5" />
                {copiedFen ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {editorOpen && (
        <BoardEditorModal
          initialFen={currentFen}
          onApply={(fen) => {
            setHistory([{ fen, san: null, uci: null }]);
            setCursor(0);
            setBoardFen(fen);
          }}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </main>
  );
}

export default BoardPage;
