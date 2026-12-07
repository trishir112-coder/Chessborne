import { memo, useMemo, useRef, useState } from "react";
import { Chess, type PieceSymbol, type Square } from "chess.js";
import type { BoardArrow, MoveClassification } from "@/types/chess";
import { formatClassificationGlyph } from "@/services/coach";
import { ChessPieceSvg } from "./chess-pieces";
import { cn } from "@/lib/utils";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

interface ChessBoardProps {
  fen: string;
  orientation?: "w" | "b";
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: PieceSymbol) => boolean | void;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  bestMoveArrow?: { from: string; to: string } | null;
  userArrows?: BoardArrow[];
  highlightedSquares?: string[];
  onToggleHighlight?: (sq: string) => void;
  onAddArrow?: (arrow: BoardArrow) => void;
  onClearAnnotations?: () => void;
  className?: string;
}

function badgeTone(c: MoveClassification): { bg: string; fg: string; ring: string } {
  switch (c) {
    case "brilliant":
      return { bg: "#ffb347", fg: "#07080a", ring: "rgba(255,179,71,0.7)" };
    case "great":
    case "best":
      return { bg: "#ffffff", fg: "#07080a", ring: "rgba(255,255,255,0.6)" };
    case "excellent":
    case "good":
    case "book":
      return { bg: "#272830", fg: "#e6e6e6", ring: "rgba(255,255,255,0.25)" };
    case "inaccuracy":
      return { bg: "#ffb347", fg: "#07080a", ring: "rgba(255,179,71,0.5)" };
    case "mistake":
      return { bg: "#ff6b4a", fg: "#07080a", ring: "rgba(255,107,74,0.6)" };
    case "blunder":
    case "missed_win":
      return { bg: "#ff2f3a", fg: "#ffffff", ring: "rgba(255,47,58,0.7)" };
  }
}

function squareToPercent(sq: string, orientation: "w" | "b"): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = orientation === "w" ? fileIdx : 7 - fileIdx;
  const row = orientation === "w" ? rankIdx : 7 - rankIdx;
  return {
    x: (col + 0.5) * 12.5,
    y: (row + 0.5) * 12.5,
  };
}

export const ChessBoard = memo(function ChessBoard({
  fen,
  orientation = "w",
  interactive = true,
  onMove,
  lastMove,
  classification,
  bestMoveArrow,
  userArrows = [],
  highlightedSquares = [],
  onToggleHighlight,
  onAddArrow,
  onClearAnnotations,
  className,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string; color: "w" | "b" } | null>(null);
  const rightDragStart = useRef<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    const map = new Map<string, { capture: boolean; promotion: boolean }>();
    if (!selectedSquare || !interactive) return map;
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    for (const m of moves) {
      map.set(m.to, { capture: Boolean(m.captured), promotion: Boolean(m.promotion) });
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const b = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.type === "k" && p.color === turn) {
          return `${FILES[c]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess]);

  const tryExecuteMove = (from: string, to: string) => {
    if (!interactive || !onMove) return false;
    const moves = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) return false;

    if (moves.some((m) => m.promotion)) {
      setPendingPromo({ from, to, color: chess.turn() });
      setSelectedSquare(null);
      return true;
    }

    const ok = onMove(from, to);
    setSelectedSquare(null);
    return ok !== false;
  };

  const handleSquareClick = (sq: string) => {
    if (onClearAnnotations && !selectedSquare) {
      // left click clears user annotations gently if any exist
    }
    if (!interactive) return;

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && legalTargets.has(sq)) {
      tryExecuteMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq as Square);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
      onClearAnnotations?.();
    }
  };

  const board = chess.board();
  const displayRows = orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const displayCols = orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const allArrows: Array<{ from: string; to: string; color: string; dashed?: boolean }> = [
    ...(bestMoveArrow ? [{ ...bestMoveArrow, color: "#ffb347", dashed: false }] : []),
    ...userArrows.map((a) => ({
      from: a.from,
      to: a.to,
      color: a.color === "crimson" ? "#ff2f3a" : a.color === "coral" ? "#ff6b4a" : "#ffb347",
      dashed: false,
    })),
  ];

  return (
    <div
      className={cn(
        "relative aspect-square w-full select-none overflow-hidden rounded-2xl border border-white/12 bg-[#121318] shadow-[0_24px_60px_rgba(0,0,0,0.6)]",
        className,
      )}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRows.map((r, visualRow) =>
          displayCols.map((c, visualCol) => {
            const sq = `${FILES[c]}${RANKS[r]}`;
            const isLight = (r + c) % 2 === 0;
            const piece = board[r][c];
            const isSelected = selectedSquare === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isHighlighted = highlightedSquares.includes(sq);
            const isCheck = checkedKingSquare === sq;
            const legal = legalTargets.get(sq);
            const showClassBadge = classification && lastMove?.to === sq;

            return (
              <div
                key={sq}
                data-square={sq}
                onClick={() => handleSquareClick(sq)}
                onMouseDown={(e) => {
                  if (e.button === 2) {
                    rightDragStart.current = sq;
                  }
                }}
                onMouseUp={(e) => {
                  if (e.button === 2 && rightDragStart.current) {
                    const startSq = rightDragStart.current;
                    rightDragStart.current = null;
                    if (startSq === sq) {
                      onToggleHighlight?.(sq);
                    } else {
                      onAddArrow?.({ from: startSq, to: sq, color: e.shiftKey ? "crimson" : "amber" });
                    }
                  }
                }}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!interactive || !dragFrom) return;
                  if (dragFrom !== sq) {
                    tryExecuteMove(dragFrom, sq);
                  }
                  setDragFrom(null);
                }}
                className={cn(
                  "relative flex items-center justify-center transition-colors duration-100",
                  isLight ? "bg-[#2a2c36]" : "bg-[#16171d]",
                  interactive && "cursor-pointer",
                )}
              >
                {/* Last move warm tint */}
                {isLast && (
                  <div className="pointer-events-none absolute inset-0 bg-[#ffb347]/18" />
                )}

                {/* User right-click square highlight */}
                {isHighlighted && (
                  <div className="pointer-events-none absolute inset-0 bg-[#ff2f3a]/32 ring-1 ring-inset ring-[#ff2f3a]/60" />
                )}

                {/* Selected square */}
                {isSelected && (
                  <div className="pointer-events-none absolute inset-0 bg-[#ffb347]/28 ring-2 ring-inset ring-[#ffb347]/80" />
                )}

                {/* King in check crimson radial */}
                {isCheck && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(255,47,58,0.75) 0%, rgba(255,47,58,0.18) 68%, transparent 100%)",
                    }}
                  />
                )}

                {/* Coordinates */}
                {visualCol === 0 && (
                  <span className="pointer-events-none absolute left-1 top-0.5 font-mono text-[9px] font-medium text-white/35">
                    {RANKS[r]}
                  </span>
                )}
                {visualRow === 7 && (
                  <span className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[9px] font-medium text-white/35">
                    {FILES[c]}
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    draggable={interactive && piece.color === chess.turn()}
                    onDragStart={() => {
                      setDragFrom(sq);
                      setSelectedSquare(sq);
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    className="relative z-10 flex h-full w-full items-center justify-center"
                  >
                    <ChessPieceSvg type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal move dot / capture ring */}
                {legal && !legal.capture && (
                  <span className="pointer-events-none relative z-20 h-[26%] w-[26%] rounded-full bg-white/35" />
                )}
                {legal && legal.capture && (
                  <span className="pointer-events-none absolute inset-[8%] z-20 rounded-full border-[3px] border-[#ffb347]/70" />
                )}

                {/* Review Classification Badge */}
                {showClassBadge && classification && (
                  <span
                    className="pointer-events-none absolute right-0.5 top-0.5 z-30 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold shadow-md"
                    style={{
                      backgroundColor: badgeTone(classification).bg,
                      color: badgeTone(classification).fg,
                      boxShadow: `0 0 0 1.5px ${badgeTone(classification).ring}`,
                    }}
                  >
                    {formatClassificationGlyph(classification)}
                  </span>
                )}
              </div>
            );
          }),
        )}
      </div>

      {/* SVG Arrow Layer */}
      {allArrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <defs>
            <marker id="arrow-amber" markerWidth="4" markerHeight="4" refX="2.3" refY="2" orient="auto">
              <path d="M0,0.4 L3.4,2 L0,3.6 Z" fill="#ffb347" />
            </marker>
            <marker id="arrow-crimson" markerWidth="4" markerHeight="4" refX="2.3" refY="2" orient="auto">
              <path d="M0,0.4 L3.4,2 L0,3.6 Z" fill="#ff2f3a" />
            </marker>
            <marker id="arrow-coral" markerWidth="4" markerHeight="4" refX="2.3" refY="2" orient="auto">
              <path d="M0,0.4 L3.4,2 L0,3.6 Z" fill="#ff6b4a" />
            </marker>
          </defs>
          {allArrows.map((arrow, idx) => {
            const p1 = squareToPercent(arrow.from, orientation);
            const p2 = squareToPercent(arrow.to, orientation);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const endX = p2.x - (dx / len) * 2.2;
            const endY = p2.y - (dy / len) * 2.2;
            const markerId =
              arrow.color === "#ff2f3a"
                ? "url(#arrow-crimson)"
                : arrow.color === "#ff6b4a"
                  ? "url(#arrow-coral)"
                  : "url(#arrow-amber)";
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={endX}
                y2={endY}
                stroke={arrow.color}
                strokeOpacity="0.82"
                strokeWidth="1.9"
                strokeLinecap="round"
                markerEnd={markerId}
              />
            );
          })}
        </svg>
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromo && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="glass-panel flex items-center gap-2 rounded-2xl p-3">
            {(["q", "r", "b", "n"] as PieceSymbol[]).map((promo) => (
              <button
                key={promo}
                type="button"
                onClick={() => {
                  onMove?.(pendingPromo.from, pendingPromo.to, promo);
                  setPendingPromo(null);
                }}
                className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 transition hover:border-[#ffb347]/60 hover:bg-white/10"
              >
                <ChessPieceSvg type={promo} color={pendingPromo.color} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

export const EvalBar = memo(function EvalBar({
  evalCp,
  mate,
  orientation = "w",
  className,
}: {
  evalCp: number;
  mate: number | null;
  orientation?: "w" | "b";
  className?: string;
}) {
  // White advantage 0..100%
  let whitePct: number;
  if (mate !== null) {
    whitePct = mate > 0 ? 98 : 2;
  } else {
    const clamped = Math.max(-1000, Math.min(1000, evalCp));
    whitePct = 50 + (clamped / 1000) * 45;
  }

  const label =
    mate !== null
      ? `M${Math.abs(mate)}`
      : `${evalCp >= 0 ? "+" : ""}${(evalCp / 100).toFixed(1)}`;

  const topIsWhite = orientation === "b";
  const topHeight = topIsWhite ? whitePct : 100 - whitePct;

  return (
    <div
      className={cn(
        "relative flex h-full w-7 shrink-0 flex-col overflow-hidden rounded-xl border border-white/12 bg-[#f2f2f3]",
        className,
      )}
      title={`Evaluation: ${label}`}
    >
      {/* Top half */}
      <div
        className={cn(
          "w-full transition-all duration-300 ease-out",
          topIsWhite ? "bg-[#f2f2f3]" : "bg-[#15161c]",
        )}
        style={{ height: `${topHeight}%` }}
      />
      {/* Bottom half */}
      <div
        className={cn(
          "w-full flex-1 transition-all duration-300 ease-out",
          topIsWhite ? "bg-[#15161c]" : "bg-[#f2f2f3]",
        )}
      />
      <span
        className={cn(
          "pointer-events-none absolute inset-x-0 text-center font-mono text-[9px] font-bold tracking-tight",
          whitePct >= 50 ? "bottom-1.5 text-[#07080a]" : "top-1.5 text-white",
        )}
      >
        {label}
      </span>
    </div>
  );
});
