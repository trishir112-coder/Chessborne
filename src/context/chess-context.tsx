import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReviewedGame } from "@/types/chess";
import { reviewPgnGame } from "@/services/coach";
import { warmupStockfish } from "@/services/engine";
import { SAMPLE_GAMES } from "@/services/openings";

const STORAGE_GAMES_KEY = "chessborne:saved_games:v1";
const STORAGE_QUOTA_KEY = "chessborne:review_quota:v1";
const MAX_FREE_DAILY_REVIEWS = 3;

interface QuotaState {
  date: string;
  used: number;
  tier: "free" | "pro";
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadQuota(): QuotaState {
  try {
    const raw = localStorage.getItem(STORAGE_QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QuotaState;
      if (parsed.date === todayKey()) return parsed;
      return { date: todayKey(), used: 0, tier: parsed.tier ?? "free" };
    }
  } catch {
    // ignore
  }
  return { date: todayKey(), used: 0, tier: "free" };
}

function loadSavedGames(): ReviewedGame[] {
  try {
    const raw = localStorage.getItem(STORAGE_GAMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReviewedGame[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

interface ChessContextValue {
  pgnInput: string;
  setPgnInput: (pgn: string) => void;
  reviewedGame: ReviewedGame | null;
  savedGames: ReviewedGame[];
  activePly: number;
  setActivePly: (ply: number) => void;
  boardFen: string;
  setBoardFen: (fen: string) => void;
  useStockfish: boolean;
  setUseStockfish: (val: boolean) => void;
  stockfishReady: boolean;
  isAnalyzing: boolean;
  analysisProgress: { done: number; total: number } | null;
  analysisError: string | null;
  quota: QuotaState;
  remainingFreeReviews: number;
  setTier: (tier: "free" | "pro") => void;
  runReview: (pgn: string, opts?: { countAgainstQuota?: boolean; fastFallback?: boolean }) => Promise<ReviewedGame | null>;
  loadSampleAndReview: (sampleId?: string) => Promise<ReviewedGame | null>;
  sendPositionToBoard: (fen: string) => void;
  jumpToReviewPly: (ply: number) => void;
}

const ChessContext = createContext<ChessContextValue | null>(null);

export function ChessProvider({ children }: { children: React.ReactNode }) {
  const [pgnInput, setPgnInput] = useState<string>(SAMPLE_GAMES[0].pgn);
  const [reviewedGame, setReviewedGame] = useState<ReviewedGame | null>(null);
  const [savedGames, setSavedGames] = useState<ReviewedGame[]>(loadSavedGames);
  const [activePly, setActivePly] = useState<number>(0);
  const [boardFen, setBoardFen] = useState<string>(
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  );
  const [useStockfish, setUseStockfish] = useState<boolean>(true);
  const [stockfishReady, setStockfishReady] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number } | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaState>(loadQuota);

  useEffect(() => {
    warmupStockfish().then((ok) => setStockfishReady(ok));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_QUOTA_KEY, JSON.stringify(quota));
    } catch {
      // ignore
    }
  }, [quota]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(savedGames.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [savedGames]);

  const setTier = useCallback((tier: "free" | "pro") => {
    setQuota((prev) => ({ ...prev, date: todayKey(), tier }));
  }, []);

  const remainingFreeReviews =
    quota.tier === "pro" ? Infinity : Math.max(0, MAX_FREE_DAILY_REVIEWS - quota.used);

  const runReview = useCallback(
    async (
      pgn: string,
      opts: { countAgainstQuota?: boolean; fastFallback?: boolean } = {},
    ): Promise<ReviewedGame | null> => {
      const { countAgainstQuota = true, fastFallback = false } = opts;
      setAnalysisError(null);

      if (countAgainstQuota && quota.tier === "free" && quota.used >= MAX_FREE_DAILY_REVIEWS) {
        setAnalysisError(
          `Daily free review limit (${MAX_FREE_DAILY_REVIEWS}/day) reached. Switch to Pro tier for unlimited reviews.`,
        );
        return null;
      }

      setIsAnalyzing(true);
      setAnalysisProgress({ done: 0, total: 1 });
      try {
        const result = await reviewPgnGame(pgn, {
          useStockfish: fastFallback ? false : useStockfish,
          depth: 8,
          onProgress: (done, total) => setAnalysisProgress({ done, total }),
        });

        setReviewedGame(result);
        setActivePly(result.moves.length);
        setPgnInput(pgn);
        setSavedGames((prev) => {
          const filtered = prev.filter((g) => g.pgn.trim() !== pgn.trim());
          return [result, ...filtered].slice(0, 12);
        });
        if (countAgainstQuota && quota.tier === "free") {
          setQuota((prev) => ({
            ...prev,
            date: todayKey(),
            used: prev.date === todayKey() ? prev.used + 1 : 1,
          }));
        }
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to parse or analyze PGN.";
        setAnalysisError(message);
        return null;
      } finally {
        setIsAnalyzing(false);
        setAnalysisProgress(null);
      }
    },
    [quota.tier, quota.used, useStockfish],
  );

  const loadSampleAndReview = useCallback(
    async (sampleId?: string) => {
      const found = SAMPLE_GAMES.find((s) => s.id === sampleId) ?? SAMPLE_GAMES[0];
      setPgnInput(found.pgn);
      return runReview(found.pgn, { countAgainstQuota: false });
    },
    [runReview],
  );

  const sendPositionToBoard = useCallback((fen: string) => {
    setBoardFen(fen);
  }, []);

  const jumpToReviewPly = useCallback((ply: number) => {
    setActivePly(ply);
  }, []);

  return (
    <ChessContext.Provider
      value={{
        pgnInput,
        setPgnInput,
        reviewedGame,
        savedGames,
        activePly,
        setActivePly,
        boardFen,
        setBoardFen,
        useStockfish,
        setUseStockfish,
        stockfishReady,
        isAnalyzing,
        analysisProgress,
        analysisError,
        quota,
        remainingFreeReviews,
        setTier,
        runReview,
        loadSampleAndReview,
        sendPositionToBoard,
        jumpToReviewPly,
      }}
    >
      {children}
    </ChessContext.Provider>
  );
}

export function useChess(): ChessContextValue {
  const ctx = useContext(ChessContext);
  if (!ctx) {
    throw new Error("useChess must be used inside <ChessProvider>");
  }
  return ctx;
}
