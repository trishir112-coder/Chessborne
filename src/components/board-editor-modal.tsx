import { useMemo, useState } from "react";
import { Chess, type Color, type PieceSymbol } from "chess.js";
import { Eraser, RotateCcw, Trash2, X } from "lucide-react";
import { ChessPieceSvg } from "./chess-pieces";
import { cn } from "@/lib/utils";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

type BoardPiece = { type: PieceSymbol; color: Color } | null;

function fenToGrid(fen: string): BoardPiece[][] {
  const grid: BoardPiece[][] = Array.from({ length: 8 }, () => Array<BoardPiece>(8).fill(null));
  const boardPart = fen.split(" ")[0] ?? "8/8/8/8/8/8/8/8";
  const rows = boardPart.split("/");
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let col = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) {
        col += parseInt(ch, 10);
      } else if (col < 8) {
        const isUpper = ch === ch.toUpperCase();
        grid[r][col] = {
          color: isUpper ? "w" : "b",
          type: ch.toLowerCase() as PieceSymbol,
        };
        col++;
      }
    }
  }
  return grid;
}

function gridToPlacement(grid: BoardPiece[][]): string {
  return grid
    .map((row) => {
      let empty = 0;
      let out = "";
      for (const cell of row) {
        if (!cell) {
          empty++;
        } else {
          if (empty > 0) {
            out += String(empty);
            empty = 0;
          }
          const ch = cell.color === "w" ? cell.type.toUpperCase() : cell.type.toLowerCase();
          out += ch;
        }
      }
      if (empty > 0) out += String(empty);
      return out;
    })
    .join("/");
}

const PALETTE: Array<{ type: PieceSymbol; color: Color; label: string }> = [
  { color: "w", type: "k", label: "White King" },
  { color: "w", type: "q", label: "White Queen" },
  { color: "w", type: "r", label: "White Rook" },
  { color: "w", type: "b", label: "White Bishop" },
  { color: "w", type: "n", label: "White Knight" },
  { color: "w", type: "p", label: "White Pawn" },
  { color: "b", type: "k", label: "Black King" },
  { color: "b", type: "q", label: "Black Queen" },
  { color: "b", type: "r", label: "Black Rook" },
  { color: "b", type: "b", label: "Black Bishop" },
  { color: "b", type: "n", label: "Black Knight" },
  { color: "b", type: "p", label: "Black Pawn" },
];

interface BoardEditorModalProps {
  initialFen: string;
  onApply: (fen: string) => void;
  onClose: () => void;
}

export function BoardEditorModal({ initialFen, onApply, onClose }: BoardEditorModalProps) {
  const parts = initialFen.split(" ");
  const [grid, setGrid] = useState<BoardPiece[][]>(() => fenToGrid(initialFen));
  const [turn, setTurn] = useState<Color>(parts[1] === "b" ? "b" : "w");
  const [castling, setCastling] = useState<{ K: boolean; Q: boolean; k: boolean; q: boolean }>({
    K: (parts[2] ?? "KQkq").includes("K"),
    Q: (parts[2] ?? "KQkq").includes("Q"),
    k: (parts[2] ?? "KQkq").includes("k"),
    q: (parts[2] ?? "KQkq").includes("q"),
  });
  const [selectedBrush, setSelectedBrush] = useState<NonNullable<BoardPiece> | "erase">({
    color: "w",
    type: "q",
  });
  const [fenDraft, setFenDraft] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const builtFen = useMemo(() => {
    const placement = gridToPlacement(grid);
    const castleStr =
      `${castling.K ? "K" : ""}${castling.Q ? "Q" : ""}${castling.k ? "k" : ""}${castling.q ? "q" : ""}` ||
      "-";
    return `${placement} ${turn} ${castleStr} - 0 1`;
  }, [grid, turn, castling]);

  const handleSquareClick = (r: number, c: number) => {
    setError(null);
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      if (selectedBrush === "erase") {
        next[r][c] = null;
      } else {
        const cur = next[r][c];
        if (cur && cur.type === selectedBrush.type && cur.color === selectedBrush.color) {
          next[r][c] = null;
        } else {
          next[r][c] = { ...selectedBrush };
        }
      }
      return next;
    });
  };

  const handleApply = () => {
    try {
      const candidate = fenDraft.trim() || builtFen;
      const validator = new Chess(candidate);
      onApply(validator.fen());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid chess position (ensure both kings exist and aren't in illegal check).");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Set Up Position & New Analysis"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="glass-panel max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Set Up Position & New Analysis</h2>
            <p className="text-xs text-[#9c9c9d]">
              Select a piece from the palette and click squares to place or remove.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-white/10 p-2 text-[#9c9c9d] transition hover:text-white"
            aria-label="Close position editor"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[1fr_280px]">
          {/* Mini editable board */}
          <div className="aspect-square w-full max-w-[380px] justify-self-center overflow-hidden rounded-2xl border border-white/12">
            <div className="grid h-full w-full grid-cols-8 grid-rows-8">
              {grid.map((row, r) =>
                row.map((cell, c) => {
                  const isLight = (r + c) % 2 === 0;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      className={cn(
                        "relative flex cursor-pointer items-center justify-center transition hover:ring-1 hover:ring-inset hover:ring-[#ffb347]/70",
                        isLight ? "bg-[#2a2c36]" : "bg-[#16171d]",
                      )}
                      title={`${FILES[c]}${RANKS[r]}`}
                    >
                      {cell && <ChessPieceSvg type={cell.type} color={cell.color} />}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {/* Palette & options */}
          <div className="flex flex-col gap-4">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                Piece Palette
              </span>
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {PALETTE.map((item) => {
                  const active =
                    selectedBrush !== "erase" &&
                    selectedBrush.color === item.color &&
                    selectedBrush.type === item.type;
                  return (
                    <button
                      key={`${item.color}-${item.type}`}
                      type="button"
                      onClick={() => setSelectedBrush({ color: item.color, type: item.type })}
                      className={cn(
                        "flex aspect-square cursor-pointer items-center justify-center rounded-lg border transition",
                        active
                          ? "border-[#ffb347] bg-[#ffb347]/20"
                          : "border-white/10 bg-white/[0.04] hover:border-white/25",
                      )}
                      title={item.label}
                    >
                      <ChessPieceSvg type={item.type} color={item.color} className="h-7 w-7" />
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedBrush("erase")}
                  className={cn(
                    "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                    selectedBrush === "erase"
                      ? "border-[#ff2f3a] bg-[#ff2f3a]/20 text-white"
                      : "border-white/10 bg-white/[0.04] text-[#9c9c9d] hover:text-white",
                  )}
                >
                  <Eraser className="size-3.5" />
                  Eraser
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGrid(fenToGrid("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"))
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#9c9c9d] hover:text-white"
                  title="Starting position"
                >
                  <RotateCcw className="size-3.5" />
                  Start
                </button>
                <button
                  type="button"
                  onClick={() => setGrid(fenToGrid("4k3/8/8/8/8/8/8/4K3 w - - 0 1"))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#9c9c9d] hover:text-white"
                  title="Clear to kings only"
                >
                  <Trash2 className="size-3.5" />
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                  Side to Move
                </span>
                <div className="mt-1.5 flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
                  {(["w", "b"] as Color[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTurn(c)}
                      className={cn(
                        "flex-1 cursor-pointer rounded-md py-1 text-xs font-medium transition",
                        turn === c ? "bg-white/15 text-white" : "text-[#9c9c9d]",
                      )}
                    >
                      {c === "w" ? "White" : "Black"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                  Castling
                </span>
                <div className="mt-1.5 flex gap-1">
                  {(["K", "Q", "k", "q"] as const).map((flag) => (
                    <button
                      key={flag}
                      type="button"
                      onClick={() => setCastling((prev) => ({ ...prev, [flag]: !prev[flag] }))}
                      className={cn(
                        "flex-1 cursor-pointer rounded-md border py-1 font-mono text-xs transition",
                        castling[flag]
                          ? "border-[#ffb347]/60 bg-[#ffb347]/15 text-white"
                          : "border-white/10 bg-white/[0.03] text-[#9c9c9d]",
                      )}
                    >
                      {flag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
                FEN (editable)
              </label>
              <input
                type="text"
                value={fenDraft || builtFen}
                onChange={(e) => {
                  const v = e.target.value;
                  setFenDraft(v);
                  try {
                    new Chess(v);
                    setGrid(fenToGrid(v));
                    setError(null);
                  } catch {
                    // allow typing incomplete FEN
                  }
                }}
                className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-2 font-mono text-[11px] text-white outline-none focus:border-[#ffb347]"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-[#ff2f3a]/40 bg-[#ff2f3a]/15 px-3 py-2 text-xs text-[#ff6b4a]">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleApply}
              className="keycap-cta mt-auto cursor-pointer px-4 py-2.5 text-center"
            >
              Load Position on Board
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
