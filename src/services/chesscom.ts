import { Chess } from "chess.js";
import { detectOpening } from "./openings";

export type ChessComOutcome = "win" | "loss" | "draw";

export interface ChessComGameSummary {
  id: string;
  url: string;
  pgn: string;
  playedAt: number; // unix ms
  userColor: "w" | "b";
  userRating: number;
  opponent: string;
  opponentRating: number;
  outcome: ChessComOutcome;
  resultDetail: string;
  timeClass: string;
  timeControlLabel: string;
  openingName: string;
}

interface RawChessComPlayer {
  username: string;
  rating: number;
  result: string;
}

interface RawChessComGame {
  url: string;
  pgn?: string;
  time_control?: string;
  end_time?: number;
  rated?: boolean;
  time_class?: string;
  rules?: string;
  eco?: string;
  white: RawChessComPlayer;
  black: RawChessComPlayer;
}

function formatTimeControl(raw?: string, timeClass?: string): string {
  if (!raw) return timeClass ?? "standard";
  if (raw.includes("/")) {
    const parts = raw.split("/");
    const sec = parseInt(parts[1] ?? "0", 10);
    const days = Math.max(1, Math.round(sec / 86400));
    return `${days}d/move`;
  }
  const [baseStr, incStr] = raw.split("+");
  const baseSec = parseInt(baseStr ?? "0", 10);
  if (Number.isNaN(baseSec)) return raw;
  const mins = baseSec >= 60 ? `${Math.round(baseSec / 60)}` : `${baseSec}s`;
  const inc = incStr ? `+${incStr}` : "+0";
  return `${mins}${inc}`;
}

function mapOutcome(userResult: string): { outcome: ChessComOutcome; detail: string } {
  if (userResult === "win") {
    return { outcome: "win", detail: "Won" };
  }
  const draws = new Set([
    "agreed",
    "repetition",
    "stalemate",
    "insufficient",
    "50move",
    "timevsinsufficient",
  ]);
  if (draws.has(userResult)) {
    return { outcome: "draw", detail: userResult === "agreed" ? "Draw" : `Draw (${userResult})` };
  }
  const reasonMap: Record<string, string> = {
    checkmated: "Checkmated",
    resigned: "Resigned",
    timeout: "Flagged",
    abandoned: "Abandoned",
  };
  return { outcome: "loss", detail: reasonMap[userResult] ?? "Lost" };
}

function parseOpeningName(ecoUrl?: string, pgn?: string): string {
  const openingHeader = pgn?.match(/\[Opening\s+"([^"]+)"\]/)?.[1];
  if (openingHeader && openingHeader !== "?") return openingHeader;

  const sourceUrl =
    ecoUrl ||
    pgn?.match(/\[ECOUrl\s+"([^"]+)"\]/)?.[1] ||
    "";

  if (sourceUrl) {
    const slug = sourceUrl.split("/openings/")[1] ?? "";
    if (slug) {
      const cleaned = decodeURIComponent(slug)
        .replace(/[-_]+/g, " ")
        .replace(/\b\d+\.\.\.\s*/g, "")
        .trim();
      if (cleaned) return cleaned;
    }
  }

  if (pgn) {
    try {
      const chess = new Chess();
      chess.loadPgn(pgn);
      const detected = detectOpening(chess.history());
      if (detected.matchedPlies > 0) {
        return `${detected.eco} · ${detected.name}`;
      }
    } catch {
      // ignore fallback parse errors
    }
  }

  return "Standard Opening";
}

function normalizeGame(raw: RawChessComGame, normalizedUser: string): ChessComGameSummary | null {
  if (raw.rules && raw.rules !== "chess") return null;
  if (!raw.pgn || !raw.pgn.trim()) return null;

  const isWhite = raw.white.username.toLowerCase() === normalizedUser;
  const userSide = isWhite ? raw.white : raw.black;
  const oppSide = isWhite ? raw.black : raw.white;
  const { outcome, detail } = mapOutcome(userSide.result);

  return {
    id: raw.url || `${raw.end_time ?? Date.now()}-${oppSide.username}`,
    url: raw.url,
    pgn: raw.pgn,
    playedAt: (raw.end_time ?? Math.floor(Date.now() / 1000)) * 1000,
    userColor: isWhite ? "w" : "b",
    userRating: userSide.rating ?? 0,
    opponent: oppSide.username,
    opponentRating: oppSide.rating ?? 0,
    outcome,
    resultDetail: detail,
    timeClass: raw.time_class ?? "rapid",
    timeControlLabel: formatTimeControl(raw.time_control, raw.time_class),
    openingName: parseOpeningName(raw.eco, raw.pgn),
  };
}

/**
 * Fetches up to `limit` (default 20) recent standard chess games for a Chess.com username
 * using `/pub/player/{username}/games/archives` and the latest monthly archive(s).
 */
export async function fetchRecentChessComGames(
  username: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<ChessComGameSummary[]> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) {
    throw new Error("Enter a Chess.com username first.");
  }

  const archivesUrl = `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`;
  const archivesRes = await fetch(archivesUrl, { signal });

  if (archivesRes.status === 404) {
    throw new Error(`Chess.com player "${username.trim()}" was not found.`);
  }
  if (archivesRes.status === 429) {
    throw new Error("Chess.com API rate limit reached. Please try again in a few seconds.");
  }
  if (!archivesRes.ok) {
    throw new Error(`Failed to load archives (HTTP ${archivesRes.status}).`);
  }

  const archivesData = (await archivesRes.json()) as { archives?: string[] };
  const archiveUrls = archivesData.archives ?? [];
  if (archiveUrls.length === 0) {
    return [];
  }

  const collected: ChessComGameSummary[] = [];

  // Load latest month first; step back one extra month if fewer than `limit` games exist
  for (let idx = archiveUrls.length - 1; idx >= Math.max(0, archiveUrls.length - 2); idx--) {
    if (collected.length >= limit) break;
    const monthRes = await fetch(archiveUrls[idx], { signal });
    if (!monthRes.ok) continue;
    const monthData = (await monthRes.json()) as { games?: RawChessComGame[] };
    const games = monthData.games ?? [];

    for (let g = games.length - 1; g >= 0; g--) {
      const normalized = normalizeGame(games[g], cleanUser);
      if (normalized) {
        collected.push(normalized);
        if (collected.length >= limit) break;
      }
    }
  }

  return collected;
}

export function formatRelativeDate(playedAtMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - playedAtMs) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(playedAtMs).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
