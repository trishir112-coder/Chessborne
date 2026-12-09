import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type PieceSymbol } from "chess.js";
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Check,
  Copy,
  Cpu,
  Database,
  Download,
  Edit3,
  Eraser,
  GitBranch,
  Loader2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ChessBoard, EvalBar } from "@/components/chess-board";
import { EngineControls } from "@/components/engine-controls";
import { useChess } from "@/context/chess-context";
import {
  analyzePosition,
  getCachedPositionAnalysis,
  playEngineMove,
} from "@/services/engine";
import { detectOpening } from "@/services/openings";
import { evaluateFast } from "@/services/pst-evaluator";
import { isSoundEnabled, playMoveSound, setSoundEnabled } from "@/services/sounds";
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

const BoardEditorModal = lazy(() =>
  import("@/components/board-editor-modal").then((m) => ({ default: m.BoardEditorModal })),
);

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

interface TreeNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  fen: string;
  san: string | null;
  uci: string | null;
  from?: string;
  to?: string;
  ply: number;
  color: "w" | "b";
  comment?: string;
}

interface TreeState {
  rootId: string;
  activeId: string;
  nodes: Record<string, TreeNode>;
}

function createInitialTree(startFen: string): TreeState {
  const turn = startFen.split(" ")[1] === "b" ? "b" : "w";
  return {
    rootId: "root",
    activeId: "root",
    nodes: {
      root: {
        id: "root",
        parentId: null,
        childrenIds: [],
        fen: startFen,
        san: null,
        uci: null,
        ply: 0,
        color: turn === "w" ? "b" : "w",
      },
    },
  };
}

function getPathToNode(nodes: Record<string, TreeNode>, targetId: string): TreeNode[] {
  const path: TreeNode[] = [];
  let cur: TreeNode | undefined = nodes[targetId];
  while (cur) {
    path.push(cur);
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
  }
  return path.reverse();
}

function serializeTreeToPgn(nodes: Record<string, TreeNode>, rootId: string): string {
  const root = nodes[rootId];
  if (!root) return "";

  const headers: string[] = [];
  if (root.fen !== START_FEN) {
    headers.push(`[SetUp "1"]`);
    headers.push(`[FEN "${root.fen}"]`);
  }

  function renderBranch(nodeId: string, forceMoveNum: boolean): string {
    const node = nodes[nodeId];
    if (!node) return "";
    const tokens: string[] = [];

    if (node.san) {
      const moveNum = Math.ceil(node.ply / 2);
      if (node.color === "w") {
        tokens.push(`${moveNum}. ${node.san}`);
      } else if (forceMoveNum) {
        tokens.push(`${moveNum}... ${node.san}`);
      } else {
        tokens.push(node.san);
      }
      if (node.comment?.trim()) {
        tokens.push(`{${node.comment.trim().replace(/[{}]/g, "")}}`);
      }
    } else if (node.comment?.trim()) {
      tokens.push(`{${node.comment.trim().replace(/[{}]/g, "")}}`);
    }

    if (node.childrenIds.length > 0) {
      const mainChildId = node.childrenIds[0];
      const mainChild = nodes[mainChildId];
      if (mainChild?.san) {
        const moveNum = Math.ceil(mainChild.ply / 2);
        const prefix =
          mainChild.color === "w"
            ? `${moveNum}. ${mainChild.san}`
            : !node.san || Boolean(node.comment?.trim())
              ? `${moveNum}... ${mainChild.san}`
              : mainChild.san;
        tokens.push(prefix);
        if (mainChild.comment?.trim()) {
          tokens.push(`{${mainChild.comment.trim().replace(/[{}]/g, "")}}`);
        }

        // Render sibling variations right after the main move
        for (let i = 1; i < node.childrenIds.length; i++) {
          const varStr = renderBranch(node.childrenIds[i], true);
          if (varStr) tokens.push(`(${varStr})`);
        }

        // Continue down mainChild's subtree
        const tail = renderContinuation(mainChildId);
        if (tail) tokens.push(tail);
      }
    }

    return tokens.join(" ");
  }

  function renderContinuation(nodeId: string): string {
    const node = nodes[nodeId];
    if (!node || node.childrenIds.length === 0) return "";
    const mainChildId = node.childrenIds[0];
    const mainChild = nodes[mainChildId];
    if (!mainChild?.san) return "";

    const parts: string[] = [];
    const moveNum = Math.ceil(mainChild.ply / 2);
    const needNum = mainChild.color === "w" || Boolean(node.comment?.trim()) || node.childrenIds.length > 1;
    parts.push(
      mainChild.color === "w"
        ? `${moveNum}. ${mainChild.san}`
        : needNum
          ? `${moveNum}... ${mainChild.san}`
          : mainChild.san,
    );
    if (mainChild.comment?.trim()) {
      parts.push(`{${mainChild.comment.trim().replace(/[{}]/g, "")}}`);
    }

    for (let i = 1; i < node.childrenIds.length; i++) {
      const varStr = renderBranch(node.childrenIds[i], true);
      if (varStr) parts.push(`(${varStr})`);
    }

    const rest = renderContinuation(mainChildId);
    if (rest) parts.push(rest);
    return parts.join(" ");
  }

  const body = renderBranch(rootId, true).trim();
  return [...headers, "", body || "*"].join("\n").trim();
}

export function BoardPage() {
  const {
    boardFen,
    setBoardFen,
    savedGames,
    indexedGames,
    indexChessComGames,
    useStockfish,
    engineStatus,
  } = useChess();

  const [tree, setTree] = useState<TreeState>(() => createInitialTree(boardFen));
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [rightTab, setRightTab] = useState<"engine" | "explorer" | "tablebase">("engine");
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);

  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [highlights, setHighlights] = useState<string[]>([]);

  const [analysis, setAnalysis] = useState<PositionAnalysis>(() => evaluateFast(boardFen, 3));
  const [searching, setSearching] = useState<boolean>(false);

  const [vsComputer, setVsComputer] = useState<boolean>(false);
  const [computerColor, setComputerColor] = useState<"w" | "b">("b");
  const [computerSkill, setComputerSkill] = useState<number>(12);
  const [engineThinking, setEngineThinking] = useState<boolean>(false);

  const [explorerSource, setExplorerSource] = useState<"masters" | "lichess" | "personal">("masters");
  const [ratingFilter, setRatingFilter] = useState<string>("1600,1800,2000,2200,2500");
  const [speedFilter, setSpeedFilter] = useState<string>("blitz,rapid,classical");
  const [explorerData, setExplorerData] = useState<ExplorerData | null>(null);
  const [explorerError, setExplorerError] = useState<string | null>(null);
  const [indexUser, setIndexUser] = useState<string>(() => {
    try {
      return localStorage.getItem("chessborne:chesscom_username:v1") ?? "";
    } catch {
      return "";
    }
  });
  const [indexing, setIndexing] = useState<boolean>(false);
  const [indexNotice, setIndexNotice] = useState<string | null>(null);

  const [tablebaseData, setTablebaseData] = useState<TablebaseResult | null>(null);
  const [tablebaseError, setTablebaseError] = useState<string | null>(null);
  const [tablebaseLoading, setTablebaseLoading] = useState<boolean>(false);

  const [fenInput, setFenInput] = useState<string>(boardFen);
  const [copiedFen, setCopiedFen] = useState<boolean>(false);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const nodeCounter = useRef<number>(1);

  const activeNode = tree.nodes[tree.activeId] ?? tree.nodes[tree.rootId];
  const currentFen = activeNode.fen;

  // Sync external boardFen updates (e.g. "Send Position to Board")
  useEffect(() => {
    const cur = tree.nodes[tree.activeId];
    if (cur && cur.fen === boardFen) return;
    setTree(createInitialTree(boardFen));
    setFenInput(boardFen);
    setArrows([]);
    setHighlights([]);
  }, [boardFen]);

  const activePath = useMemo(
    () => getPathToNode(tree.nodes, tree.activeId),
    [tree.nodes, tree.activeId],
  );

  // Full line visible in the primary move strip: active path + primary continuation ahead
  const displayLine = useMemo(() => {
    const line = [...activePath];
    let tail = line[line.length - 1];
    while (tail && tail.childrenIds.length > 0) {
      const next = tree.nodes[tail.childrenIds[0]];
      if (!next) break;
      line.push(next);
      tail = next;
    }
    return line;
  }, [activePath, tree.nodes]);

  // Collect all sibling variation branches along displayLine (excluding the child already shown on displayLine)
  const variationBranches = useMemo(() => {
    const branches: Array<{ parentPly: number; nodes: TreeNode[] }> = [];
    for (let idx = 0; idx < displayLine.length; idx += 1) {
      const pathNode = displayLine[idx];
      const nextOnLineId = displayLine[idx + 1]?.id;
      if (pathNode.childrenIds.length > 1) {
        for (const childId of pathNode.childrenIds) {
          if (childId === nextOnLineId) continue;
          const line: TreeNode[] = [];
          let cur: TreeNode | undefined = tree.nodes[childId];
          while (cur) {
            line.push(cur);
            cur = cur.childrenIds[0] ? tree.nodes[cur.childrenIds[0]] : undefined;
          }
          if (line.length > 0) {
            branches.push({ parentPly: pathNode.ply, nodes: line });
          }
        }
      }
    }
    return branches;
  }, [displayLine, tree.nodes]);

  const sanHistory = useMemo(
    () => activePath.slice(1).map((n) => n.san!).filter(Boolean),
    [activePath],
  );
  const localOpening = useMemo(() => detectOpening(sanHistory), [sanHistory]);
  const pieceCount = useMemo(() => countFenPieces(currentFen), [currentFen]);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  // Run Stockfish / cached / PST live evaluation on currentFen
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const cached = getCachedPositionAnalysis(currentFen, {
      depth: 12,
      multiPv: 3,
      movetimeMs: 900,
    });
    if (cached) {
      setAnalysis(cached);
      setSearching(false);
      return;
    }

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
  }, [currentFen, useStockfish, engineStatus.model, engineStatus.threads]);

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
      indexedGames,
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
  }, [
    rightTab,
    currentFen,
    explorerSource,
    ratingFilter,
    speedFilter,
    savedGames,
    indexedGames,
    sanHistory,
  ]);

  const applyMove = useCallback(
    (from: string, to: string, promotion?: PieceSymbol): boolean => {
      const chess = new Chess(currentFen);
      try {
        const move = chess.move({ from, to, promotion });
        if (!move) return false;
        const nextFen = chess.fen();
        const uci = `${move.from}${move.to}${move.promotion ?? ""}`;

        playMoveSound({ san: move.san, isGameOver: chess.isGameOver() });

        setTree((prev) => {
          const parent = prev.nodes[prev.activeId];
          if (!parent) return prev;

          // Reuse existing child branch if the same move was already explored
          const existingChildId = parent.childrenIds.find((cid) => prev.nodes[cid]?.uci === uci);
          if (existingChildId) {
            return { ...prev, activeId: existingChildId };
          }

          const newId = `n-${nodeCounter.current++}`;
          const newNode: TreeNode = {
            id: newId,
            parentId: parent.id,
            childrenIds: [],
            fen: nextFen,
            san: move.san,
            uci,
            from: move.from,
            to: move.to,
            ply: parent.ply + 1,
            color: move.color,
          };

          return {
            ...prev,
            activeId: newId,
            nodes: {
              ...prev.nodes,
              [parent.id]: {
                ...parent,
                childrenIds: [...parent.childrenIds, newId],
              },
              [newId]: newNode,
            },
          };
        });

        setBoardFen(nextFen);
        setArrows([]);
        setHighlights([]);
        return true;
      } catch {
        return false;
      }
    },
    [currentFen, setBoardFen],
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
      setTree(createInitialTree(clean));
      setBoardFen(clean);
    } catch {
      // ignore invalid fen
    }
  };

  const handleReset = () => {
    setTree(createInitialTree(START_FEN));
    setBoardFen(START_FEN);
    setArrows([]);
    setHighlights([]);
  };

  const handleUndo = () => {
    if (activeNode.parentId && tree.nodes[activeNode.parentId]) {
      const parent = tree.nodes[activeNode.parentId];
      setTree((prev) => ({ ...prev, activeId: parent.id }));
      setBoardFen(parent.fen);
    }
  };

  const handleExportPgn = () => {
    const pgn = serializeTreeToPgn(tree.nodes, tree.rootId);
    navigator.clipboard?.writeText(pgn);
    setCopiedPgn(true);
    window.setTimeout(() => setCopiedPgn(false), 1500);
  };

  const handleBulkIndex = async () => {
    const clean = indexUser.trim();
    if (!clean) return;
    setIndexing(true);
    setIndexNotice(null);
    try {
      const count = await indexChessComGames(clean);
      setIndexNotice(`Indexed ${count} games for ${clean}.`);
    } catch (err) {
      setIndexNotice(err instanceof Error ? err.message : "Failed to index games.");
    } finally {
      setIndexing(false);
    }
  };

  const bestArrow =
    !vsComputer && analysis.bestMoveUci && analysis.bestMoveUci.length >= 4
      ? { from: analysis.bestMoveUci.slice(0, 2), to: analysis.bestMoveUci.slice(2, 4) }
      : null;

  const gameState = useMemo(() => new Chess(currentFen), [currentFen]);
  const totalPersonalGames = savedGames.length + indexedGames.length;

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-28 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[34px] font-normal leading-tight tracking-[-0.02em] text-white">
            Analysis Board
          </h1>
          <p className="font-mono text-xs text-neutral-400">
            {localOpening.matchedPlies > 0
              ? `${localOpening.eco} · ${localOpening.name}`
              : `${gameState.turn() === "w" ? "White" : "Black"} to move`}
            {gameState.isCheckmate() ? " · Checkmate" : gameState.isDraw() ? " · Draw" : ""}
            {pieceCount <= 7 ? ` · ${pieceCount} pieces (Tablebase active)` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <EngineControls depth={analysis.depth} />

          <button
            type="button"
            onClick={() => setVsComputer((v) => !v)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition",
              vsComputer
                ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/20 text-white"
                : "border-white/10 bg-white/[0.04] text-neutral-400 hover:text-white",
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
                disabled={!activeNode.parentId}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 transition hover:text-white disabled:opacity-35"
              >
                <Undo2 className="size-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 transition hover:text-white"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 transition hover:text-white"
              >
                <ArrowLeftRight className="size-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/12 px-2.5 py-1.5 text-xs font-medium text-[#a78bfa] transition hover:bg-[#8B5CF6]/22"
              >
                <Edit3 className="size-3.5" />
                Set Up Position
              </button>
            </div>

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
              {(arrows.length > 0 || highlights.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setArrows([]);
                    setHighlights([]);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 hover:text-white"
                >
                  <Eraser className="size-3.5" />
                  Clear Arrows
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPgn}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-neutral-300 hover:text-white"
                title="Copy PGN with comments and variations"
              >
                {copiedPgn ? <Check className="size-3.5 text-[#10B981]" /> : <Download className="size-3.5" />}
                {copiedPgn ? "Copied PGN" : "Copy PGN"}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-neutral-400">
            Tip: Right-click squares to highlight, or right-click drag to draw arrows (hold Shift for violet).
          </p>
        </div>

        {/* Right panel: Engine / Explorer / 7-Piece Tablebase + Variation Tree + FEN */}
        <div className="flex flex-col gap-4">
          {vsComputer && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#8B5CF6]/35 p-3.5">
              <div className="flex items-center gap-2">
                <Bot className="size-4 text-[#a78bfa]" />
                <span className="text-xs font-medium text-white">Engine plays as:</span>
                {(["w", "b"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setComputerColor(c)}
                    className={cn(
                      "cursor-pointer rounded-md border px-2.5 py-1 text-xs transition",
                      computerColor === c
                        ? "border-[#8B5CF6] bg-[#8B5CF6]/20 text-white"
                        : "border-white/10 text-neutral-400",
                    )}
                  >
                    {c === "w" ? "White" : "Black"}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 font-mono text-xs text-neutral-400">
                Skill {computerSkill}/20
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={computerSkill}
                  onChange={(e) => setComputerSkill(parseInt(e.target.value, 10))}
                  className="accent-[#8B5CF6]"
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
                        ? "border-[#8B5CF6]/55 bg-[#8B5CF6]/18 text-white"
                        : "border-white/10 bg-white/[0.03] text-neutral-400 hover:text-white",
                    )}
                  >
                    <Icon className="size-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {rightTab === "engine" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-neutral-400">
                  <span>
                    {analysis.source === "stockfish"
                      ? `${
                          engineStatus.activeVariant === "full-mt"
                            ? `Stockfish 19 Full NNUE (${engineStatus.threads}T)`
                            : engineStatus.activeVariant === "lite-mt"
                              ? `Stockfish 19 Lite NNUE (${engineStatus.threads}T)`
                              : "Stockfish 19 Lite (1T)"
                        } · Depth ${analysis.depth}`
                      : "Instant PST Heuristic"}
                  </span>
                  <span>{searching ? "Calculating..." : "Ready"}</span>
                </div>

                {analysis.lines.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-400">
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
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-left transition hover:border-[#8B5CF6]/50 hover:bg-white/[0.05]"
                      >
                        <span
                          className={cn(
                            "min-w-[54px] rounded-md px-2 py-1 text-center font-mono text-xs font-semibold",
                            (line.mate ?? line.scoreCp ?? 0) >= 0
                              ? "bg-white text-[#030303]"
                              : "border border-white/15 bg-[#121216] text-white",
                          )}
                        >
                          {scoreText}
                        </span>
                        <span className="truncate font-mono text-xs text-neutral-300">
                          {line.pvSan.join(" ")}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {rightTab === "explorer" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "masters", label: "Masters" },
                        { id: "lichess", label: "Player Ratings" },
                        { id: "personal", label: `Your Games (${totalPersonalGames})` },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setExplorerSource(src.id)}
                        className={cn(
                          "cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition",
                          explorerSource === src.id
                            ? "border-[#8B5CF6]/55 bg-[#8B5CF6]/18 text-white"
                            : "border-white/10 text-neutral-400 hover:text-white",
                        )}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>
                </div>

                {explorerSource === "personal" && (
                  <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/40 p-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={indexUser}
                        onChange={(e) => setIndexUser(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleBulkIndex();
                          }
                        }}
                        placeholder="Index Chess.com user's last 50 games..."
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-neutral-500 focus:border-[#8B5CF6] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={indexing}
                        onClick={handleBulkIndex}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#a78bfa] transition hover:bg-[#8B5CF6]/25 disabled:opacity-50"
                      >
                        {indexing ? <Loader2 className="size-3 animate-spin" /> : null}
                        Index
                      </button>
                    </div>
                    {indexNotice && (
                      <p className="font-mono text-[10px] text-[#22d3ee]">{indexNotice}</p>
                    )}
                  </div>
                )}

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
                  <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                    {explorerError}
                  </p>
                )}

                {explorerData && (
                  <div className="space-y-1.5">
                    {explorerData.opening && (
                      <p className="font-mono text-[11px] text-[#22d3ee]">
                        {explorerData.opening.eco} · {explorerData.opening.name}
                      </p>
                    )}
                    {explorerData.moves.length === 0 ? (
                      <p className="py-3 text-xs text-neutral-400">
                        {explorerSource === "personal"
                          ? "No matching positions in your indexed games yet. Enter your Chess.com username above or review a game."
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
                            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 transition hover:border-[#8B5CF6]/40"
                          >
                            <span className="w-12 text-left font-mono text-xs font-semibold text-white">
                              {m.san}
                            </span>
                            <span className="w-16 text-right font-mono text-[11px] text-neutral-400">
                              {total.toLocaleString()}
                            </span>
                            <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <div style={{ width: `${wPct}%` }} className="bg-[#f4f4f5]" />
                              <div style={{ width: `${dPct}%` }} className="bg-neutral-500/60" />
                              <div style={{ width: `${bPct}%` }} className="bg-[#8B5CF6]/80" />
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {rightTab === "tablebase" && (
              <div className="space-y-2.5">
                {pieceCount > 7 ? (
                  <p className="py-4 text-xs leading-relaxed text-neutral-400">
                    7-Piece Syzygy Tablebase activates automatically when{" "}
                    <span className="font-mono text-white">7 or fewer pieces</span> remain on the
                    board (currently <span className="font-mono text-[#22d3ee]">{pieceCount}</span>).
                    Use <span className="text-white">Set Up Position</span> to test an endgame.
                  </p>
                ) : tablebaseLoading ? (
                  <p className="py-4 font-mono text-xs text-neutral-400">
                    Querying 7-piece Syzygy tablebase...
                  </p>
                ) : tablebaseError ? (
                  <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                    {tablebaseError}
                  </p>
                ) : tablebaseData ? (
                  <>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <span className="font-mono text-xs uppercase tracking-wider text-[#22d3ee]">
                        Outcome: {tablebaseData.category}
                      </span>
                      {tablebaseData.dtz !== null && (
                        <span className="font-mono text-xs text-neutral-400">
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
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-1.5 font-mono text-xs transition hover:border-[#8B5CF6]/50"
                        >
                          <span className="font-semibold text-white">{tm.san}</span>
                          <span className="text-neutral-400">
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

          {/* Clickable Variation Tree + Per-Ply Comment */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                <GitBranch className="size-3 text-[#a78bfa]" />
                Move Tree & Variations
              </span>
              <span className="font-mono text-[11px] text-neutral-400">
                {activePath.length - 1} plies
              </span>
            </div>

            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setTree((prev) => ({ ...prev, activeId: prev.rootId }));
                  setBoardFen(tree.nodes[tree.rootId].fen);
                }}
                className={cn(
                  "cursor-pointer rounded-md border px-2 py-1 font-mono text-xs transition",
                  tree.activeId === tree.rootId
                    ? "border-[#8B5CF6]/65 bg-[#8B5CF6]/15 text-white"
                    : "border-white/10 text-neutral-400",
                )}
              >
                Start
              </button>
              {displayLine.slice(1).map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    setTree((prev) => ({ ...prev, activeId: node.id }));
                    setBoardFen(node.fen);
                  }}
                  className={cn(
                    "cursor-pointer rounded-md border px-2 py-1 font-mono text-xs transition",
                    tree.activeId === node.id
                      ? "border-[#8B5CF6]/65 bg-[#8B5CF6]/15 text-white"
                      : "border-white/10 bg-white/[0.02] text-neutral-300 hover:bg-white/[0.06]",
                  )}
                >
                  {Math.ceil(node.ply / 2)}
                  {node.color === "w" ? "." : "..."}
                  {node.san}
                  {node.comment?.trim() ? " *" : ""}
                </button>
              ))}
            </div>

            {variationBranches.length > 0 && (
              <div className="mt-2.5 space-y-1 border-t border-white/5 pt-2.5">
                {variationBranches.map((branch, bi) => (
                  <div key={`${branch.parentPly}-${bi}`} className="flex flex-wrap items-center gap-1">
                    <span className="font-mono text-[10px] text-[#22d3ee]">alt:</span>
                    {branch.nodes.map((vn) => (
                      <button
                        key={vn.id}
                        type="button"
                        onClick={() => {
                          setTree((prev) => ({ ...prev, activeId: vn.id }));
                          setBoardFen(vn.fen);
                        }}
                        className={cn(
                          "cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[11px] transition",
                          tree.activeId === vn.id
                            ? "border-[#06B6D4]/70 bg-[#06B6D4]/20 text-white"
                            : "border-white/10 bg-white/[0.02] text-neutral-400 hover:text-white",
                        )}
                      >
                        {Math.ceil(vn.ply / 2)}
                        {vn.color === "w" ? "." : "..."}
                        {vn.san}
                        {vn.comment?.trim() ? " *" : ""}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={activeNode.comment ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                setTree((prev) => ({
                  ...prev,
                  nodes: {
                    ...prev.nodes,
                    [prev.activeId]: { ...prev.nodes[prev.activeId], comment: val },
                  },
                }));
              }}
              placeholder="Add a comment for this move (included in Copy PGN)..."
              className="mt-3 w-full rounded-lg border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          {/* Load / Copy FEN */}
          <div className="glass-panel rounded-2xl p-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
              FEN Position
            </span>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-[#8B5CF6] focus:outline-none"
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
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs text-neutral-300 hover:text-white"
              >
                <Copy className="size-3.5" />
                {copiedFen ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {editorOpen && (
        <Suspense fallback={null}>
          <BoardEditorModal
            initialFen={currentFen}
            onApply={(fen) => {
              setTree(createInitialTree(fen));
              setBoardFen(fen);
            }}
            onClose={() => setEditorOpen(false)}
          />
        </Suspense>
      )}
    </main>
  );
}

export default BoardPage;
