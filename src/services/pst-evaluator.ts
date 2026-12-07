import { Chess, type Move, type PieceSymbol } from "chess.js";
import type { EngineLine, PositionAnalysis } from "@/types/chess";

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 .. rank 1 at index 7)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -22, -22, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_MAP: Record<PieceSymbol, number[]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_MID_PST,
};

/** Static evaluation from White's perspective in centipawns. */
export function evaluateStaticWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -100000 : 100000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const idx = piece.color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      const val = PIECE_VALUE[piece.type] + PST_MAP[piece.type][idx];
      score += piece.color === "w" ? val : -val;
    }
  }

  return score;
}

function moveToUci(m: Move): string {
  return `${m.from}${m.to}${m.promotion ?? ""}`;
}

function scoreOrderHint(m: Move): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece];
  }
  if (m.promotion) s += PIECE_VALUE[m.promotion];
  if (m.san.includes("+")) s += 45;
  return s;
}

function alphaBetaWhite(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateStaticWhiteCp(chess);
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => scoreOrderHint(b) - scoreOrderHint(a));

  if (maximizingWhite) {
    let value = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const child = alphaBetaWhite(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (child > value) value = child;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return value;
  } else {
    let value = Infinity;
    for (const move of moves) {
      chess.move(move);
      const child = alphaBetaWhite(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (child < value) value = child;
      if (value < beta) beta = value;
      if (alpha >= beta) break;
    }
    return value;
  }
}

export function evaluateFast(fen: string, multiPv = 3): PositionAnalysis {
  const chess = new Chess(fen);
  const turn = chess.turn();

  if (chess.isCheckmate()) {
    const mateVal = turn === "w" ? -1 : 1;
    return {
      fen,
      evalCp: mateVal * 10000,
      mate: mateVal,
      bestMoveUci: null,
      bestMoveSan: null,
      lines: [],
      source: "pst",
      depth: 1,
    };
  }

  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) {
    return {
      fen,
      evalCp: 0,
      mate: null,
      bestMoveUci: null,
      bestMoveSan: null,
      lines: [],
      source: "pst",
      depth: 1,
    };
  }

  const legal = chess.moves({ verbose: true });
  legal.sort((a, b) => scoreOrderHint(b) - scoreOrderHint(a));

  const scored: Array<{ move: Move; scoreCp: number; mate: number | null }> = [];
  for (const m of legal) {
    chess.move(m);
    if (chess.isCheckmate()) {
      scored.push({ move: m, scoreCp: turn === "w" ? 10000 : -10000, mate: turn === "w" ? 1 : -1 });
      chess.undo();
      continue;
    }
    // Depth-1 tactical reply search keeps review instantaneous (< 4ms per position)
    const cp = alphaBetaWhite(chess, 1, -Infinity, Infinity, turn === "b");
    chess.undo();
    scored.push({ move: m, scoreCp: cp, mate: null });
  }

  scored.sort((a, b) => (turn === "w" ? b.scoreCp - a.scoreCp : a.scoreCp - b.scoreCp));

  const lines: EngineLine[] = scored.slice(0, Math.max(1, multiPv)).map((item, idx) => ({
    multipv: idx + 1,
    depth: 2,
    scoreCp: item.mate !== null ? null : item.scoreCp,
    mate: item.mate,
    pvUci: [moveToUci(item.move)],
    pvSan: [item.move.san],
  }));

  const top = scored[0];
  return {
    fen,
    evalCp: top ? top.scoreCp : 0,
    mate: top ? top.mate : null,
    bestMoveUci: top ? moveToUci(top.move) : null,
    bestMoveSan: top ? top.move.san : null,
    lines,
    source: "pst",
    depth: 2,
  };
}
