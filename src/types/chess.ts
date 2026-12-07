export type MoveClassification =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "blunder"
  | "missed_win";

export type GamePhase = "opening" | "middlegame" | "endgame";

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number | null; // White's perspective in centipawns
  mate: number | null; // White's perspective (+mate = White mates, -mate = Black mates)
  pvUci: string[];
  pvSan: string[];
  nodes?: number;
  nps?: number;
  wdl?: [number, number, number];
}

export interface PositionAnalysis {
  fen: string;
  evalCp: number;
  mate: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  lines: EngineLine[];
  source: "stockfish" | "pst";
  depth: number;
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
  mateBefore: number | null;
  mateAfter: number | null;
  cpLoss: number;
  winPctBefore: number;
  winPctAfter: number;
  classification: MoveClassification;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  bestEvalWhiteCp: number;
  phase: GamePhase;
  coachNote: string;
  comment?: string;
  isKeyMoment: boolean;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface ReviewedGame {
  id: string;
  title: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  result: string;
  eco: string;
  openingName: string;
  pgn: string;
  moves: AnalyzedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  estimatedWhiteElo: number;
  estimatedBlackElo: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  phaseAccuracy: Record<GamePhase, { white: number; black: number }>;
  createdAt: number;
}

export interface BoardArrow {
  from: string;
  to: string;
  color: "amber" | "crimson" | "coral";
}

export interface TablebaseMove {
  uci: string;
  san: string;
  category: string;
  dtz: number | null;
  dtm: number | null;
  zeroing: boolean;
}

export interface TablebaseResult {
  category: string;
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  moves: TablebaseMove[];
}

export interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
}

export interface ExplorerData {
  opening?: { eco: string; name: string } | null;
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMoveStat[];
  source: "masters" | "lichess" | "personal";
}
