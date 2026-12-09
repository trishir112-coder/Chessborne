import { Chess } from "chess.js";
import type { ExplorerData, ExplorerMoveStat, ReviewedGame, TablebaseResult } from "@/types/chess";
import { detectOpening } from "./openings";

export interface IndexedExplorerGame {
  id: string;
  result: string;
  moves: Array<{ fenBefore: string; uci: string; san: string }>;
}

const tablebaseCache = new Map<string, TablebaseResult>();
const explorerCache = new Map<string, ExplorerData>();

export function countFenPieces(fen: string): number {
  const boardPart = fen.split(" ")[0] ?? "";
  let count = 0;
  for (const ch of boardPart) {
    if (/[pnbrqkPNBRQK]/.test(ch)) count++;
  }
  return count;
}

export async function fetchTablebase(fen: string): Promise<TablebaseResult | null> {
  if (countFenPieces(fen) > 7) return null;
  if (tablebaseCache.has(fen)) return tablebaseCache.get(fen)!;

  const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Tablebase HTTP ${res.status}`);
  }
  const data = (await res.json()) as TablebaseResult;
  tablebaseCache.set(fen, data);
  return data;
}

export interface ExplorerQuery {
  source: "masters" | "lichess" | "personal";
  ratings?: string;
  speeds?: string;
  savedGames?: ReviewedGame[];
  indexedGames?: IndexedExplorerGame[];
  sanHistory?: string[];
}

function normalizeFenKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

function queryPersonalGames(
  fen: string,
  savedGames: ReviewedGame[],
  indexedGames: IndexedExplorerGame[],
  sanHistory: string[],
): ExplorerData {
  const targetKey = normalizeFenKey(fen);
  const startKey = normalizeFenKey(new Chess().fen());
  const moveMap = new Map<string, ExplorerMoveStat>();
  let totalW = 0;
  let totalD = 0;
  let totalB = 0;

  // Deduplicate reviewed + bulk-indexed games by id/pgn key
  const merged: IndexedExplorerGame[] = [];
  const seenIds = new Set<string>();
  for (const g of indexedGames) {
    if (seenIds.has(g.id)) continue;
    seenIds.add(g.id);
    merged.push(g);
  }
  for (const g of savedGames) {
    const key = g.id;
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    merged.push({
      id: key,
      result: g.result,
      moves: g.moves.map((m) => ({ fenBefore: m.fenBefore, uci: m.uci, san: m.san })),
    });
  }

  for (const game of merged) {
    const outcomeW = game.result === "1-0" ? 1 : 0;
    const outcomeD = game.result === "1/2-1/2" ? 1 : 0;
    const outcomeB = game.result === "0-1" ? 1 : 0;

    if (targetKey === startKey && game.moves.length > 0) {
      const m0 = game.moves[0];
      totalW += outcomeW;
      totalD += outcomeD;
      totalB += outcomeB;
      const cur = moveMap.get(m0.uci) ?? {
        uci: m0.uci,
        san: m0.san,
        white: 0,
        draws: 0,
        black: 0,
      };
      cur.white += outcomeW;
      cur.draws += outcomeD;
      cur.black += outcomeB;
      moveMap.set(m0.uci, cur);
      continue;
    }

    for (const m of game.moves) {
      if (normalizeFenKey(m.fenBefore) === targetKey) {
        totalW += outcomeW;
        totalD += outcomeD;
        totalB += outcomeB;
        const cur = moveMap.get(m.uci) ?? {
          uci: m.uci,
          san: m.san,
          white: 0,
          draws: 0,
          black: 0,
        };
        cur.white += outcomeW;
        cur.draws += outcomeD;
        cur.black += outcomeB;
        moveMap.set(m.uci, cur);
      }
    }
  }

  const moves = Array.from(moveMap.values()).sort(
    (a, b) => b.white + b.draws + b.black - (a.white + a.draws + a.black),
  );
  const opening = detectOpening(sanHistory);

  return {
    opening: opening.matchedPlies > 0 ? { eco: opening.eco, name: opening.name } : null,
    white: totalW,
    draws: totalD,
    black: totalB,
    moves,
    source: "personal",
  };
}

export async function fetchOpeningExplorer(fen: string, query: ExplorerQuery): Promise<ExplorerData> {
  if (query.source === "personal") {
    return queryPersonalGames(
      fen,
      query.savedGames ?? [],
      query.indexedGames ?? [],
      query.sanHistory ?? [],
    );
  }

  const cacheKey = `${query.source}:${query.ratings ?? ""}:${query.speeds ?? ""}:${fen}`;
  if (explorerCache.has(cacheKey)) {
    return explorerCache.get(cacheKey)!;
  }

  const params = new URLSearchParams({ fen });
  if (query.source === "lichess") {
    if (query.ratings) params.set("ratings", query.ratings);
    if (query.speeds) params.set("speeds", query.speeds);
  }

  const base =
    query.source === "masters"
      ? "https://explorer.lichess.ovh/masters"
      : "https://explorer.lichess.ovh/lichess";

  const res = await fetch(`${base}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Explorer HTTP ${res.status}`);
  }
  const raw = (await res.json()) as {
    opening?: { eco: string; name: string } | null;
    white: number;
    draws: number;
    black: number;
    moves: ExplorerMoveStat[];
  };

  const data: ExplorerData = {
    opening: raw.opening ?? null,
    white: raw.white ?? 0,
    draws: raw.draws ?? 0,
    black: raw.black ?? 0,
    moves: (raw.moves ?? []).slice(0, 12),
    source: query.source,
  };
  explorerCache.set(cacheKey, data);
  return data;
}
