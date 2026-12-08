import { useState, type FormEvent } from "react";
import { ArrowRight, Clock, Loader2, Search, User } from "lucide-react";
import { useChess } from "@/context/chess-context";
import {
  fetchRecentChessComGames,
  formatRelativeDate,
  type ChessComGameSummary,
  type ChessComOutcome,
} from "@/services/chesscom";
import { cn } from "@/lib/utils";

const STORAGE_USERNAME_KEY = "chessborne:chesscom_username:v1";

function loadSavedUsername(): string {
  try {
    return localStorage.getItem(STORAGE_USERNAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function outcomeChip(outcome: ChessComOutcome): { letter: string; cls: string } {
  switch (outcome) {
    case "win":
      return { letter: "W", cls: "border-[#ffb347]/50 bg-[#ffb347]/18 text-[#ffb347]" };
    case "draw":
      return { letter: "D", cls: "border-white/20 bg-white/[0.07] text-[#d4d4d6]" };
    case "loss":
      return { letter: "L", cls: "border-[#ff2f3a]/50 bg-[#ff2f3a]/18 text-[#ff6b4a]" };
  }
}

interface ChesscomImporterProps {
  onSelectGame?: (game: ChessComGameSummary) => void | Promise<unknown>;
  compact?: boolean;
  className?: string;
}

export function ChesscomImporter({
  onSelectGame,
  compact = false,
  className,
}: ChesscomImporterProps) {
  const { runReview, isAnalyzing } = useChess();

  const [username, setUsername] = useState<string>(loadSavedUsername);
  const [games, setGames] = useState<ChessComGameSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const handleFetch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      setError("Enter a Chess.com username.");
      return;
    }

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      localStorage.setItem(STORAGE_USERNAME_KEY, trimmed);
    } catch {
      // ignore
    }

    try {
      const list = await fetchRecentChessComGames(trimmed, 15);
      setGames(list);
    } catch (err) {
      setGames([]);
      setError(err instanceof Error ? err.message : "Unable to fetch Chess.com games.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeClick = async (game: ChessComGameSummary) => {
    setAnalyzingId(game.id);
    try {
      if (onSelectGame) {
        await onSelectGame(game);
      } else {
        await runReview(game.pgn, {
          forceReanalyze: true,
          orientation: game.userColor,
        });
      }
    } finally {
      setAnalyzingId(null);
    }
  };

  return (
    <div className={cn("w-full", className)}>
      <form onSubmit={handleFetch} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9c9c9d]" />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter Chess.com username (e.g. Hikaru)..."
            aria-label="Chess.com username"
            className="w-full rounded-xl border border-white/12 bg-black/55 py-2.5 pl-9 pr-3 font-mono text-xs text-white placeholder:text-[#9c9c9d]/60 focus:border-[#ff781e] focus:outline-none sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="keycap-cta inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 px-4 py-2.5 text-sm disabled:opacity-60"
        >
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
          Fetch Games
        </button>
      </form>

      {/* Loading skeleton */}
      {loading && (
        <div className="mt-3 space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl border border-white/8 bg-white/[0.04]"
            />
          ))}
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-xl border border-[#ff2f3a]/40 bg-[#ff2f3a]/12 px-3 py-2 text-xs text-[#ff6b4a]">
          {error}
        </p>
      )}

      {!loading && !error && hasSearched && games.length === 0 && (
        <p className="mt-3 py-3 text-center text-xs text-[#9c9c9d]">
          No recent standard chess games found for this player.
        </p>
      )}

      {!loading && games.length > 0 && (
        <div
          className={cn(
            "mt-3 space-y-1.5 overflow-y-auto pr-1",
            compact ? "max-h-[250px]" : "max-h-[290px]",
          )}
        >
          {games.map((g) => {
            const isBusy = analyzingId === g.id || isAnalyzing;
            const chip = outcomeChip(g.outcome);
            return (
              <div
                key={g.id}
                role="button"
                tabIndex={0}
                onClick={() => !isBusy && handleAnalyzeClick(g)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isBusy) {
                    e.preventDefault();
                    handleAnalyzeClick(g);
                  }
                }}
                className="group/row flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111216]/90 px-3 py-2 transition hover:border-[#ff781e]/50 hover:bg-[#17181f]"
              >
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono text-[10px] font-bold",
                        chip.cls,
                      )}
                      title={g.resultDetail}
                    >
                      {chip.letter}
                    </span>
                    <span
                      className={cn(
                        "inline-block h-2 w-2 shrink-0 rounded-full border border-white/30",
                        g.userColor === "w" ? "bg-[#f5f5f4]" : "bg-[#18191f]",
                      )}
                      title={g.userColor === "w" ? "Played White" : "Played Black"}
                    />
                    <span className="truncate text-xs font-medium text-white">
                      vs {g.opponent}
                    </span>
                    <span className="font-mono text-[11px] text-[#9c9c9d]">
                      ({g.opponentRating})
                    </span>
                    <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#d4d4d6]">
                      {g.timeClass}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#9c9c9d]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="size-3" />
                      {g.timeControlLabel}
                    </span>
                    <span>·</span>
                    <span className="truncate">{g.openingName}</span>
                    <span>·</span>
                    <span className="font-mono">{formatRelativeDate(g.playedAt)}</span>
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#ff781e]/40 bg-[#ff781e]/12 px-2.5 py-1 font-mono text-[11px] font-medium text-[#ffb347] transition group-hover/row:bg-[#ff781e] group-hover/row:text-white">
                  {analyzingId === g.id ? "Loading..." : "Analyze"}
                  <ArrowRight className="size-3" />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ChesscomImporter;
