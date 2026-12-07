import { Chess } from "chess.js";
import type { EngineLine, PositionAnalysis } from "@/types/chess";
import { evaluateFast } from "./pst-evaluator";

export interface AnalyzeOptions {
  depth?: number;
  multiPv?: number;
  movetimeMs?: number;
  preferStockfish?: boolean;
  onProgress?: (partial: PositionAnalysis) => void;
  signal?: AbortSignal;
}

function uciLineToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (const uci of pvUci.slice(0, 8)) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      if (!m) break;
      sans.push(m.san);
    } catch {
      break;
    }
  }
  return sans;
}

function parseInfoLine(raw: string, fen: string, sideToMove: "w" | "b"): EngineLine | null {
  if (!raw.startsWith("info ") || !raw.includes(" score ") || !raw.includes(" pv ")) {
    return null;
  }

  const depthMatch = raw.match(/\bdepth\s+(\d+)/);
  const multipvMatch = raw.match(/\bmultipv\s+(\d+)/);
  const cpMatch = raw.match(/\bscore\s+cp\s+(-?\d+)/);
  const mateMatch = raw.match(/\bscore\s+mate\s+(-?\d+)/);
  const nodesMatch = raw.match(/\bnodes\s+(\d+)/);
  const npsMatch = raw.match(/\bnps\s+(\d+)/);
  const wdlMatch = raw.match(/\bwdl\s+(\d+)\s+(\d+)\s+(\d+)/);
  const pvMatch = raw.match(/\bpv\s+(.+)$/);

  if (!pvMatch) return null;

  const sign = sideToMove === "w" ? 1 : -1;
  const depth = depthMatch ? parseInt(depthMatch[1], 10) : 1;
  const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
  const scoreCp = cpMatch ? parseInt(cpMatch[1], 10) * sign : null;
  const mate = mateMatch ? parseInt(mateMatch[1], 10) * sign : null;
  const pvUci = pvMatch[1].trim().split(/\s+/);
  const pvSan = uciLineToSan(fen, pvUci);

  return {
    multipv,
    depth,
    scoreCp,
    mate,
    pvUci,
    pvSan,
    nodes: nodesMatch ? parseInt(nodesMatch[1], 10) : undefined,
    nps: npsMatch ? parseInt(npsMatch[1], 10) : undefined,
    wdl: wdlMatch
      ? sideToMove === "w"
        ? [parseInt(wdlMatch[1], 10), parseInt(wdlMatch[2], 10), parseInt(wdlMatch[3], 10)]
        : [parseInt(wdlMatch[3], 10), parseInt(wdlMatch[2], 10), parseInt(wdlMatch[1], 10)]
      : undefined,
  };
}

class StockfishWorkerManager {
  private worker: Worker | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private currentMultiPv = 1;
  private currentSkill = 20;
  private listeners = new Set<(line: string) => void>();
  private queue: Promise<unknown> = Promise.resolve();

  private ensureWorker(): Promise<boolean> {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<boolean>((resolve) => {
      try {
        const w = new Worker("/engine/stockfish-19-lite-single.js");
        this.worker = w;
        const timeout = window.setTimeout(() => {
          resolve(false);
        }, 6000);

        const onMsg = (e: MessageEvent) => {
          const line = typeof e.data === "string" ? e.data : String(e.data ?? "");
          for (const fn of this.listeners) fn(line);
          if (line.trim() === "uciok") {
            w.postMessage("setoption name UCI_ShowWDL value true");
            w.postMessage("isready");
          } else if (line.trim() === "readyok") {
            window.clearTimeout(timeout);
            resolve(true);
          }
        };

        w.addEventListener("message", onMsg);
        w.addEventListener("error", () => {
          window.clearTimeout(timeout);
          this.worker = null;
          resolve(false);
        });
        w.postMessage("uci");
      } catch {
        resolve(false);
      }
    });

    return this.readyPromise;
  }

  public async warmup(): Promise<boolean> {
    return this.ensureWorker();
  }

  public enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  public async runSearch(
    fen: string,
    opts: { depth?: number; multiPv?: number; movetimeMs?: number; skillLevel?: number; onProgress?: (partial: PositionAnalysis) => void; signal?: AbortSignal },
  ): Promise<PositionAnalysis | null> {
    const ok = await this.ensureWorker();
    if (!ok || !this.worker) return null;
    if (opts.signal?.aborted) return null;

    const worker = this.worker;
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      return evaluateFast(fen, opts.multiPv ?? 1);
    }

    const sideToMove = chess.turn();
    const multiPv = Math.max(1, Math.min(4, opts.multiPv ?? 1));
    const skill = Math.max(0, Math.min(20, opts.skillLevel ?? 20));

    return new Promise<PositionAnalysis | null>((resolve) => {
      const linesByIdx = new Map<number, EngineLine>();
      let bestMoveUci: string | null = null;
      let maxDepth = 0;
      let finished = false;
      let lastProgressAt = 0;
      let lastProgressDepth = 0;

      const cleanup = () => {
        this.listeners.delete(onLine);
        opts.signal?.removeEventListener("abort", onAbort);
        window.clearTimeout(hardTimer);
      };

      const buildSnapshot = (): PositionAnalysis => {
        const sorted = Array.from(linesByIdx.values()).sort((a, b) => a.multipv - b.multipv);
        const top = sorted[0];
        const fallbackMove = top?.pvUci[0] ?? bestMoveUci;
        const evalCp = top
          ? top.mate !== null
            ? top.mate > 0
              ? 10000 - top.mate * 10
              : -10000 - top.mate * 10
            : top.scoreCp ?? 0
          : 0;
        const bestSan = top?.pvSan[0] ?? (fallbackMove ? uciLineToSan(fen, [fallbackMove])[0] ?? null : null);

        return {
          fen,
          evalCp,
          mate: top?.mate ?? null,
          bestMoveUci: fallbackMove,
          bestMoveSan: bestSan,
          lines: sorted,
          source: "stockfish",
          depth: maxDepth,
        };
      };

      const finish = (cancelled: boolean) => {
        if (finished) return;
        finished = true;
        cleanup();
        if (cancelled) {
          resolve(null);
          return;
        }
        if (linesByIdx.size === 0 && !bestMoveUci) {
          resolve(null);
          return;
        }
        resolve(buildSnapshot());
      };

      const onAbort = () => {
        worker.postMessage("stop");
        finish(true);
      };

      const onLine = (raw: string) => {
        const line = raw.trim();
        if (line.startsWith("info ")) {
          const parsed = parseInfoLine(line, fen, sideToMove);
          if (parsed) {
            linesByIdx.set(parsed.multipv, parsed);
            if (parsed.depth > maxDepth) maxDepth = parsed.depth;
            if (opts.onProgress && parsed.depth >= 3) {
              const now = performance.now();
              if (parsed.depth > lastProgressDepth && now - lastProgressAt >= 180) {
                lastProgressAt = now;
                lastProgressDepth = parsed.depth;
                opts.onProgress(buildSnapshot());
              }
            }
          }
        } else if (line.startsWith("bestmove ")) {
          const match = line.match(/^bestmove\s+(\S+)/);
          bestMoveUci = match && match[1] !== "(none)" ? match[1] : null;
          finish(false);
        }
      };

      const hardTimeoutMs = (opts.movetimeMs ?? 2500) + 3500;
      const hardTimer = window.setTimeout(() => {
        worker.postMessage("stop");
        finish(false);
      }, hardTimeoutMs);

      this.listeners.add(onLine);
      opts.signal?.addEventListener("abort", onAbort, { once: true });

      if (this.currentMultiPv !== multiPv) {
        this.currentMultiPv = multiPv;
        worker.postMessage(`setoption name MultiPV value ${multiPv}`);
      }
      if (this.currentSkill !== skill) {
        this.currentSkill = skill;
        worker.postMessage(`setoption name Skill Level value ${skill}`);
      }
      worker.postMessage(`position fen ${fen}`);
      if (opts.movetimeMs) {
        worker.postMessage(`go movetime ${opts.movetimeMs}`);
      } else {
        worker.postMessage(`go depth ${opts.depth ?? 10}`);
      }
    });
  }
}

const stockfishManager = new StockfishWorkerManager();
const evalCache = new Map<string, PositionAnalysis>();

function cacheSet(key: string, val: PositionAnalysis) {
  if (evalCache.size > 400) {
    const firstKey = evalCache.keys().next().value;
    if (firstKey !== undefined) evalCache.delete(firstKey);
  }
  evalCache.set(key, val);
}

export async function warmupStockfish(): Promise<boolean> {
  return stockfishManager.warmup();
}

/**
 * Unified async position evaluator.
 * Uses Stockfish 19 Lite (single-threaded WASM Web Worker) when enabled,
 * with caching and instant deterministic PST fallback if disabled or unavailable.
 */
export async function analyzePosition(
  fen: string,
  options: AnalyzeOptions = {},
): Promise<PositionAnalysis> {
  const {
    depth = 10,
    multiPv = 3,
    movetimeMs,
    preferStockfish = true,
    onProgress,
    signal,
  } = options;

  if (!preferStockfish) {
    return evaluateFast(fen, multiPv);
  }

  const cacheKey = `${fen}|${multiPv}|${depth}|${movetimeMs ?? ""}`;
  const cached = evalCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const sfResult = await stockfishManager.enqueue(() =>
      stockfishManager.runSearch(fen, {
        depth,
        multiPv,
        movetimeMs,
        skillLevel: 20,
        onProgress,
        signal,
      }),
    );
    if (sfResult && sfResult.lines.length > 0) {
      cacheSet(cacheKey, sfResult);
      return sfResult;
    }
  } catch {
    // Fall back gracefully
  }

  return evaluateFast(fen, multiPv);
}

export async function playEngineMove(
  fen: string,
  skillLevel = 12,
  movetimeMs = 450,
): Promise<{ uci: string; san: string } | null> {
  try {
    const res = await stockfishManager.enqueue(() =>
      stockfishManager.runSearch(fen, {
        multiPv: 1,
        movetimeMs,
        skillLevel,
      }),
    );
    if (res?.bestMoveUci && res?.bestMoveSan) {
      return { uci: res.bestMoveUci, san: res.bestMoveSan };
    }
  } catch {
    // Fall back below
  }

  const fast = evaluateFast(fen, 1);
  if (fast.bestMoveUci && fast.bestMoveSan) {
    return { uci: fast.bestMoveUci, san: fast.bestMoveSan };
  }
  return null;
}
