import { useState, type FormEvent } from "react";
import { ArrowRight, Clock, Loader2, Search, User } from "lucide-react";
import { ShinyBorderButton } from "@/components/ui/shiny-border-button";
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
      return { letter: "W", cls: "border-[#10B981]/45 bg-[#10B981]/15 text-[#10B981]" };
    case "draw":
      return { letter: "D", cls: "border-white/15 bg-white/[0.06] text-neutral-300" };
    case "loss":
      return { letter: "L", cls: "border-rose-500/35 bg-rose-500/12 text-rose-400" };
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
      <form onSubmit={handleFetch} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter Chess.com username (e.g. Hikaru)..."
            aria-label="Chess.com username"
            className="w-full rounded-full border border-white/10 bg-black/60 py-2.5 pl-10 pr-4 font-mono text-xs text-white placeholder:text-neutral-500 focus:border-[#8B5CF6] focus:outline-none sm:text-sm"
          />
        </div>
        <ShinyBorderButton type="submit" disabled={loading} className="px-6 py-2.5">
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
          Fetch Games
        </ShinyBorderButton>
      </form>

      {loading && (
        <div className="mt-3 space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]"
            />
          ))}
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          {error}
        </p>
      )}

      {!loading && !error && hasSearched && games.length === 0 && (
        <p className="mt-3 py-3 text-center text-xs text-neutral-400">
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
                className="group/row flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5 transition duration-200 hover:border-violet-500/40 hover:bg-white/[0.04]"
                style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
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
                        g.userColor === "w" ? "bg-white" : "bg-neutral-900",
                      )}
                      title={g.userColor === "w" ? "Played White" : "Played Black"}
                    />
                    <span className="truncate text-xs font-medium text-white">
                      vs {g.opponent}
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400">
                      ({g.opponentRating})
                    </span>
                    <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase text-neutral-300">
                      {g.timeClass}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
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

                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-1 font-mono text-[11px] font-medium text-[#a78bfa] transition group-hover/row:bg-[#8B5CF6] group-hover/row:text-white">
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
