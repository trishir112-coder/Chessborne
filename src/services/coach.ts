import { Chess, type PieceSymbol } from "chess.js";
import type {
  AnalyzedMove,
  ClassificationCounts,
  GamePhase,
  MoveClassification,
  ReviewedGame,
} from "@/types/chess";
import { analyzePosition } from "./engine";
import { detectOpening } from "./openings";

const PIECE_MAT: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    missed_win: 0,
  };
}

/** Win probability (0..100) from White's perspective given centipawn score */
export function cpToWhiteWinPct(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/** Move accuracy (0..100) from win-probability loss */
export function winLossToAccuracy(winLoss: number): number {
  if (winLoss <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function nonPawnMaterial(fen: string): number {
  const boardPart = fen.split(" ")[0] ?? "";
  let total = 0;
  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    if (lower === "n" || lower === "b") total += 3;
    else if (lower === "r") total += 5;
    else if (lower === "q") total += 9;
  }
  return total;
}

function sideMaterial(fen: string, color: "w" | "b"): number {
  const boardPart = fen.split(" ")[0] ?? "";
  const isWhite = color === "w";
  let total = 0;
  for (const ch of boardPart) {
    if (!/[pnbrqPNBRQ]/.test(ch)) continue;
    const chIsWhite = ch <= "Z";
    if (chIsWhite !== isWhite) continue;
    const lower = ch.toLowerCase() as PieceSymbol;
    total += PIECE_MAT[lower];
  }
  return total;
}

function detectPhase(ply: number, fen: string, bookPlies: number): GamePhase {
  const npm = nonPawnMaterial(fen);
  if (npm <= 24) return "endgame";
  if (ply <= Math.max(14, bookPlies + 4)) return "opening";
  return "middlegame";
}

function findHangingTarget(chessAfter: Chess, moverColor: "w" | "b"): string | null {
  const opponent = moverColor === "w" ? "b" : "w";
  // Check if opponent has a lucrative capture right away
  if (chessAfter.turn() !== opponent) return null;
  const oppMoves = chessAfter.moves({ verbose: true });
  let bestVictimValue = 0;
  let victimName: string | null = null;
  const names: Record<PieceSymbol, string> = {
    p: "pawn",
    n: "knight",
    b: "bishop",
    r: "rook",
    q: "queen",
    k: "king",
  };
  for (const m of oppMoves) {
    if (m.captured && PIECE_MAT[m.captured] > bestVictimValue) {
      bestVictimValue = PIECE_MAT[m.captured];
      victimName = `${names[m.captured]} on ${m.to}`;
    }
  }
  return bestVictimValue >= 3 ? victimName : null;
}

function generateCoachExplanation(params: {
  san: string;
  color: "w" | "b";
  playerName: string;
  classification: MoveClassification;
  bestMoveSan: string | null;
  fenBefore: string;
  fenAfter: string;
  evalAfterWhiteCp: number;
  mateAfter: number | null;
  cpLoss: number;
  openingName: string;
}): string {
  const {
    san,
    color,
    playerName,
    classification,
    bestMoveSan,
    fenAfter,
    evalAfterWhiteCp,
    mateAfter,
    cpLoss,
    openingName,
  } = params;

  const sideLabel = playerName;
  const chessAfter = new Chess(fenAfter);
  const isMate = chessAfter.isCheckmate();
  const isCheck = chessAfter.inCheck();
  const isCapture = san.includes("x");
  const isCastle = san === "O-O" || san === "O-O-O";
  const hanging = findHangingTarget(chessAfter, color);

  if (isMate) {
    return `${san} delivers checkmate and seals the game cleanly for ${sideLabel}.`;
  }

  if (mateAfter !== null && ((color === "w" && mateAfter > 0) || (color === "b" && mateAfter < 0))) {
    return `${san} keeps a forced mate in ${Math.abs(mateAfter)} on the board.`;
  }

  switch (classification) {
    case "book":
      return `${san} follows established ${openingName} theory, contesting key central squares.`;
    case "brilliant":
      return `${san} is a brilliant tactical sacrifice—giving up material to tear open lines and seize a decisive initiative.`;
    case "great":
      return `${san} is the only accurate move in a sharp position, holding the balance under pressure.`;
    case "best":
      if (isCastle) return `${san} tucks the king to safety and brings the rook into active play.`;
      if (isCheck) return `${san} delivers an accurate check that forces the opponent onto the defensive.`;
      if (isCapture) return `${san} wins material cleanly while maintaining full control of the position.`;
      return `${san} is the top engine choice, maximizing piece activity and keeping the initiative.`;
    case "excellent":
    case "good":
      if (isCheck) return `${san} gives check and keeps steady pressure, nearly matching the engine's top choice.`;
      return `${san} is a solid practical move (${(cpLoss / 100).toFixed(2)} pawn swing)${bestMoveSan && bestMoveSan !== san ? `; ${bestMoveSan} was slightly sharper` : ""}.`;
    case "inaccuracy":
      return `${san} slightly loosens ${sideLabel}'s grip.${bestMoveSan ? ` Playing ${bestMoveSan} kept tighter control.` : ""}`;
    case "mistake":
      if (hanging) {
        return `${san} is a mistake that leaves the ${hanging} vulnerable.${bestMoveSan ? ` ${bestMoveSan} would have defended and kept the game balanced.` : ""}`;
      }
      return `${san} concedes significant advantage (${(cpLoss / 100).toFixed(1)} pawns).${bestMoveSan ? ` The engine strongly preferred ${bestMoveSan}.` : ""}`;
    case "missed_win":
      return `${san} lets a decisive winning continuation slip away.${bestMoveSan ? ` ${bestMoveSan} would have converted the advantage immediately.` : ""}`;
    case "blunder": {
      const evalText = (evalAfterWhiteCp / 100).toFixed(1);
      if (hanging) {
        return `${san} is a costly blunder—the ${hanging} can now be exploited.${bestMoveSan ? ` ${bestMoveSan} was needed instead.` : ""}`;
      }
      return `${san} severely damages ${sideLabel}'s position (eval ${evalAfterWhiteCp >= 0 ? `+${evalText}` : evalText}).${bestMoveSan ? ` ${bestMoveSan} prevented the collapse.` : ""}`;
    }
  }
}

export function getPerformanceTier(elo: number): string {
  if (elo >= 2500) return "Grandmaster Level";
  if (elo >= 2200) return "Master Level";
  if (elo >= 1900) return "Expert Level";
  if (elo >= 1600) return "Advanced Club";
  if (elo >= 1200) return "Intermediate";
  return "Developing";
}

export function formatClassificationLabel(c: MoveClassification): string {
  switch (c) {
    case "brilliant":
      return "Brilliant";
    case "great":
      return "Great";
    case "best":
      return "Best";
    case "excellent":
      return "Excellent";
    case "good":
      return "Good";
    case "book":
      return "Book";
    case "inaccuracy":
      return "Inaccuracy";
    case "mistake":
      return "Mistake";
    case "blunder":
      return "Blunder";
    case "missed_win":
      return "Missed Win";
  }
}

export function formatClassificationGlyph(c: MoveClassification): string {
  switch (c) {
    case "brilliant":
      return "!!";
    case "great":
      return "!";
    case "best":
      return "★";
    case "excellent":
      return "✓";
    case "good":
      return "•";
    case "book":
      return "📖";
    case "inaccuracy":
      return "?!";
    case "mistake":
      return "?";
    case "blunder":
      return "??";
    case "missed_win":
      return "✕";
  }
}

export async function reviewPgnGame(
  rawPgn: string,
  options: {
    useStockfish?: boolean;
    depth?: number;
    onProgress?: (completedPlies: number, totalPlies: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<ReviewedGame> {
  const { useStockfish = true, depth = 8, onProgress, signal } = options;

  const loader = new Chess();
  loader.loadPgn(rawPgn.trim());
  const headers = loader.header();
  const verboseMoves = loader.history({ verbose: true });

  if (verboseMoves.length === 0) {
    throw new Error("No valid chess moves found in this PGN.");
  }

  const whiteName = headers.White && headers.White !== "?" ? headers.White : "Player 1";
  const blackName = headers.Black && headers.Black !== "?" ? headers.Black : "Player 2";
  const sanHistory = verboseMoves.map((m) => m.san);
  const detectedOpening = detectOpening(sanHistory);
  const openingName = headers.Opening || detectedOpening.name;
  const eco = headers.ECO || detectedOpening.eco;

  const replay = new Chess();
  const plies: Array<{
    ply: number;
    moveNumber: number;
    color: "w" | "b";
    san: string;
    uci: string;
    from: string;
    to: string;
    fenBefore: string;
    fenAfter: string;
  }> = [];

  for (let i = 0; i < verboseMoves.length; i++) {
    const m = verboseMoves[i];
    const fenBefore = replay.fen();
    replay.move(m);
    const fenAfter = replay.fen();
    plies.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion ?? ""}`,
      from: m.from,
      to: m.to,
      fenBefore,
      fenAfter,
    });
  }

  // Evaluate each position sequentially (startpos + after every ply)
  const positions = [plies[0].fenBefore, ...plies.map((p) => p.fenAfter)];
  const evals = [];

  for (let i = 0; i < positions.length; i++) {
    if (signal?.aborted) throw new Error("Analysis cancelled");
    const res = await analyzePosition(positions[i], {
      preferStockfish: useStockfish,
      depth,
      multiPv: 2,
      movetimeMs: useStockfish ? 75 : undefined,
      signal,
    });
    evals.push(res);
    if (i === positions.length - 1 || i % 3 === 0) {
      onProgress?.(i, positions.length - 1);
    }
  }

  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];
  const phaseAcc: Record<GamePhase, { w: number[]; b: number[] }> = {
    opening: { w: [], b: [] },
    middlegame: { w: [], b: [] },
    endgame: { w: [], b: [] },
  };

  const analyzedMoves: AnalyzedMove[] = [];

  for (let i = 0; i < plies.length; i++) {
    const p = plies[i];
    const beforeEval = evals[i];
    const afterEval = evals[i + 1];

    const evalBeforeWhiteCp = beforeEval.evalCp;
    const evalAfterWhiteCp = afterEval.evalCp;
    const winWhiteBefore = cpToWhiteWinPct(evalBeforeWhiteCp);
    const winWhiteAfter = cpToWhiteWinPct(evalAfterWhiteCp);

    const moverWinBefore = p.color === "w" ? winWhiteBefore : 100 - winWhiteBefore;
    const moverWinAfter = p.color === "w" ? winWhiteAfter : 100 - winWhiteAfter;
    const winLoss = Math.max(0, moverWinBefore - moverWinAfter);

    const moverCpBefore = p.color === "w" ? evalBeforeWhiteCp : -evalBeforeWhiteCp;
    const moverCpAfter = p.color === "w" ? evalAfterWhiteCp : -evalAfterWhiteCp;
    const cpLoss = Math.max(0, moverCpBefore - moverCpAfter);

    const playedBest = beforeEval.bestMoveUci === p.uci || beforeEval.bestMoveSan === p.san;
    const matBefore = sideMaterial(p.fenBefore, p.color);
    const matAfter = sideMaterial(p.fenAfter, p.color);
    const sacrificed = matAfter < matBefore && !p.san.includes("=");

    // Second-best line check for "Great"
    const secondLine = beforeEval.lines[1];
    const secondCp = secondLine
      ? secondLine.mate !== null
        ? secondLine.mate > 0
          ? 10000
          : -10000
        : secondLine.scoreCp ?? evalBeforeWhiteCp
      : null;
    const secondWinPct =
      secondCp !== null
        ? p.color === "w"
          ? cpToWhiteWinPct(secondCp)
          : 100 - cpToWhiteWinPct(secondCp)
        : null;
    const onlyGoodMove =
      playedBest && secondWinPct !== null && moverWinBefore - secondWinPct >= 12;

    let classification: MoveClassification;
    if (p.ply <= Math.min(8, detectedOpening.matchedPlies) && winLoss <= 3.0) {
      classification = "book";
    } else if (sacrificed && winLoss <= 3.5 && moverCpAfter >= -60 && (playedBest || cpLoss <= 45)) {
      classification = "brilliant";
    } else if (onlyGoodMove && winLoss <= 2.0) {
      classification = "great";
    } else if (moverCpBefore >= 260 && moverCpAfter < 95 && !playedBest && winLoss >= 14) {
      classification = "missed_win";
    } else if (playedBest || winLoss <= 1.1) {
      classification = "best";
    } else if (winLoss <= 2.6) {
      classification = "excellent";
    } else if (winLoss <= 5.2) {
      classification = "good";
    } else if (winLoss <= 10.5) {
      classification = "inaccuracy";
    } else if (winLoss <= 20.5) {
      classification = "mistake";
    } else {
      classification = "blunder";
    }

    const phase = detectPhase(p.ply, p.fenAfter, detectedOpening.matchedPlies);
    const acc = winLossToAccuracy(winLoss);

    if (p.color === "w") {
      whiteCounts[classification]++;
      whiteAccs.push(acc);
      phaseAcc[phase].w.push(acc);
    } else {
      blackCounts[classification]++;
      blackAccs.push(acc);
      phaseAcc[phase].b.push(acc);
    }

    const isKeyMoment =
      classification === "brilliant" ||
      classification === "great" ||
      classification === "mistake" ||
      classification === "blunder" ||
      classification === "missed_win" ||
      Math.abs(winWhiteAfter - winWhiteBefore) >= 14;

    const coachNote = generateCoachExplanation({
      san: p.san,
      color: p.color,
      playerName: p.color === "w" ? whiteName : blackName,
      classification,
      bestMoveSan: beforeEval.bestMoveSan,
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      evalAfterWhiteCp,
      mateAfter: afterEval.mate,
      cpLoss,
      openingName,
    });

    analyzedMoves.push({
      ply: p.ply,
      moveNumber: p.moveNumber,
      color: p.color,
      san: p.san,
      uci: p.uci,
      from: p.from,
      to: p.to,
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      evalBeforeWhiteCp,
      evalAfterWhiteCp,
      mateBefore: beforeEval.mate,
      mateAfter: afterEval.mate,
      cpLoss,
      winPctBefore: moverWinBefore,
      winPctAfter: moverWinAfter,
      classification,
      bestMoveUci: beforeEval.bestMoveUci,
      bestMoveSan: beforeEval.bestMoveSan,
      bestEvalWhiteCp: evalBeforeWhiteCp,
      phase,
      coachNote,
      isKeyMoment,
    });
  }

  const avg = (arr: number[], fallback = 100) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : fallback;

  const whiteAccuracy = avg(whiteAccs);
  const blackAccuracy = avg(blackAccs);

  const estElo = (acc: number, baseElo?: number) => {
    const raw = Math.round(700 + Math.pow(acc / 100, 2.2) * 2150);
    if (baseElo && !Number.isNaN(baseElo)) {
      return Math.round(raw * 0.65 + baseElo * 0.35);
    }
    return raw;
  };

  const whiteEloHeader = headers.WhiteElo ? parseInt(headers.WhiteElo, 10) : undefined;
  const blackEloHeader = headers.BlackElo ? parseInt(headers.BlackElo, 10) : undefined;

  return {
    id: `game-${Date.now()}`,
    title: headers.Event && headers.Event !== "?" ? headers.Event : `${whiteName} vs ${blackName}`,
    white: whiteName,
    black: blackName,
    whiteElo: whiteEloHeader && !Number.isNaN(whiteEloHeader) ? whiteEloHeader : undefined,
    blackElo: blackEloHeader && !Number.isNaN(blackEloHeader) ? blackEloHeader : undefined,
    result: headers.Result || "*",
    eco,
    openingName,
    pgn: rawPgn,
    moves: analyzedMoves,
    whiteAccuracy,
    blackAccuracy,
    estimatedWhiteElo: estElo(whiteAccuracy, whiteEloHeader),
    estimatedBlackElo: estElo(blackAccuracy, blackEloHeader),
    whiteCounts,
    blackCounts,
    phaseAccuracy: {
      opening: { white: avg(phaseAcc.opening.w, whiteAccuracy), black: avg(phaseAcc.opening.b, blackAccuracy) },
      middlegame: { white: avg(phaseAcc.middlegame.w, whiteAccuracy), black: avg(phaseAcc.middlegame.b, blackAccuracy) },
      endgame: { white: avg(phaseAcc.endgame.w, whiteAccuracy), black: avg(phaseAcc.endgame.b, blackAccuracy) },
    },
    createdAt: Date.now(),
  };
}
