import { useState, type FormEvent } from "react";
import { Clock, Loader2, Search, User } from "lucide-react";
import { useChess } from "@/context/chess-context";
import {
  fetchRecentChessComGames,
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

function outcomeClasses(outcome: ChessComOutcome): string {
  switch (outcome) {
    case "win":
      return "border-[#ffb347]/45 bg-[#ffb347]/15 text-[#ffb347]";
    case "draw":
      return "border-white/20 bg-white/[0.06] text-[#d4d4d6]";
    case "loss":
      return "border-[#ff2f3a]/45 bg-[#ff2f3a]/15 text-[#ff6b4a]";
  }
}

interface ChesscomImporterProps {
  onAnalyzeGame?: (pgn: string) => void | Promise<unknown>;
  className?: string;
}

export function ChesscomImporter({ onAnalyzeGame, className }: ChesscomImporterProps) {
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
      const list = await fetchRecentChessComGames(trimmed, 20);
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
      if (onAnalyzeGame) {
        await onAnalyzeGame(game.pgn);
      } else {
        await runReview(game.pgn, { forceReanalyze: true });
      }
    } finally {
      setAnalyzingId(null);
    }
  };

  return (
    <div className={cn("glass-panel rounded-2xl p-4", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#9c9c9d]">
          Chess.com 1-Click Importer
        </span>
        <span className="font-mono text-[10px] text-[#9c9c9d]">Last 20 Games</span>
      </div>

      <form onSubmit={handleFetch} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <User className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#9c9c9d]" />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Chess.com username (e.g. Hikaru)"
            aria-label="Chess.com username"
            className="w-full rounded-xl border border-white/10 bg-black/50 py-2 pl-8 pr-3 font-mono text-xs text-white placeholder:text-[#9c9c9d]/60 focus:border-[#ffb347] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="keycap-cta inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-60"
        >
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
          Fetch
        </button>
      </form>

      {error && (
        <p className="mt-3 rounded-lg border border-[#ff2f3a]/40 bg-[#ff2f3a]/15 px-3 py-2 text-xs text-[#ff6b4a]">
          {error}
        </p>
      )}

      {!loading && !error && hasSearched && games.length === 0 && (
        <p className="mt-3 py-3 text-center text-xs text-[#9c9c9d]">
          No recent standard chess games found for this player.
        </p>
      )}

      {games.length > 0 && (
        <div className="mt-3 max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
          {games.map((g) => {
            const isBusy = analyzingId === g.id || isAnalyzing;
            const dateStr = new Date(g.playedAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            });
            return (
              <div
                key={g.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.025] px-3 py-2 transition hover:border-white/20"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                        outcomeClasses(g.outcome),
                      )}
                    >
                      {g.resultDetail}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#9c9c9d]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="size-3" />
                      {g.timeClass} {g.timeControlLabel}
                    </span>
                    <span>·</span>
                    <span className="truncate">{g.openingName}</span>
                    <span>·</span>
                    <span className="font-mono">{dateStr}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAnalyzeClick(g)}
                  className="shrink-0 cursor-pointer rounded-lg border border-[#ffb347]/40 bg-[#ffb347]/12 px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#ffb347] transition hover:bg-[#ffb347]/22 disabled:opacity-50"
                >
                  {analyzingId === g.id ? "Loading..." : "Analyze"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ChesscomImporter;
