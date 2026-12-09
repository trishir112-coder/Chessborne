import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReviewedGame } from "@/types/chess";
import { reviewPgnGame } from "@/services/coach";
import {
  getEngineStatus,
  setEngineModel as applyEngineModel,
  setEngineThreads,
  subscribeEngineStatus,
  warmupStockfish,
  type EngineModelId,
  type EngineStatus,
} from "@/services/engine";
import { SAMPLE_GAMES } from "@/services/openings";

const STORAGE_GAMES_KEY = "chessborne:saved_games:v2";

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
  reviewOrientation: "w" | "b";
  setReviewOrientation: (orientation: "w" | "b") => void;
  boardFen: string;
  setBoardFen: (fen: string) => void;
  useStockfish: boolean;
  stockfishReady: boolean;
  engineStatus: EngineStatus;
  setEngineModel: (model: EngineModelId) => void;
  setThreads: (threads: number) => void;
  isAnalyzing: boolean;
  analysisProgress: { done: number; total: number } | null;
  analysisError: string | null;
  runReview: (
    pgn: string,
    opts?: { fastFallback?: boolean; forceReanalyze?: boolean; orientation?: "w" | "b" },
  ) => Promise<ReviewedGame | null>;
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
  const [reviewOrientation, setReviewOrientation] = useState<"w" | "b">("w");
  const [boardFen, setBoardFen] = useState<string>(
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  );
  const [engineStatus, setEngineStatus] = useState<EngineStatus>(() => getEngineStatus());
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number } | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeEngineStatus(setEngineStatus);
    warmupStockfish();
    return unsub;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(savedGames.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [savedGames]);

  const useStockfish = engineStatus.model !== "pst";

  const runReview = useCallback(
    async (
      pgn: string,
      opts: { fastFallback?: boolean; forceReanalyze?: boolean; orientation?: "w" | "b" } = {},
    ): Promise<ReviewedGame | null> => {
      const { fastFallback = false, forceReanalyze = false, orientation = "w" } = opts;
      const trimmed = pgn.trim();
      setAnalysisError(null);
      setReviewOrientation(orientation);

      if (!forceReanalyze && !fastFallback) {
        const cached = savedGames.find((g) => g.pgn.trim() === trimmed);
        if (cached) {
          setReviewedGame(cached);
          setActivePly(cached.moves.length);
          setPgnInput(pgn);
          return cached;
        }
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
          const filtered = prev.filter((g) => g.pgn.trim() !== trimmed);
          return [result, ...filtered].slice(0, 12);
        });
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
    [savedGames, useStockfish],
  );

  const loadSampleAndReview = useCallback(
    async (sampleId?: string) => {
      const found = SAMPLE_GAMES.find((s) => s.id === sampleId) ?? SAMPLE_GAMES[0];
      setPgnInput(found.pgn);
      return runReview(found.pgn);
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
        reviewOrientation,
        setReviewOrientation,
        boardFen,
        setBoardFen,
        useStockfish,
        stockfishReady: engineStatus.ready,
        engineStatus,
        setEngineModel: applyEngineModel,
        setThreads: setEngineThreads,
        isAnalyzing,
        analysisProgress,
        analysisError,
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
