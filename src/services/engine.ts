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

export type EngineModelId = "full-mt" | "lite-mt" | "lite-single" | "pst";

export interface EngineModelMeta {
  id: EngineModelId;
  label: string;
  shortLabel: string;
  multiThreaded: boolean;
  scriptPath: string | null;
}

export const ENGINE_MODELS: EngineModelMeta[] = [
  {
    id: "full-mt",
    label: "Stockfish 19 Full · Multi-Thread (~99 MB)",
    shortLabel: "SF19 Full",
    multiThreaded: true,
    scriptPath: "/engine/stockfish-19.js",
  },
  {
    id: "lite-mt",
    label: "Stockfish 19 Lite · Multi-Thread (~1.7 MB)",
    shortLabel: "SF19 Lite MT",
    multiThreaded: true,
    scriptPath: "/engine/stockfish-19-lite.js",
  },
  {
    id: "lite-single",
    label: "Stockfish 19 Lite · Single-Thread (~1.8 MB)",
    shortLabel: "SF19 Lite 1T",
    multiThreaded: false,
    scriptPath: "/engine/stockfish-19-lite-single.js",
  },
  {
    id: "pst",
    label: "Fast Heuristic · Instant PST (0 MB)",
    shortLabel: "Fast PST",
    multiThreaded: false,
    scriptPath: null,
  },
];

export interface EngineStatus {
  ready: boolean;
  model: EngineModelId;
  activeVariant: EngineModelId;
  threads: number;
  maxThreads: number;
  crossOriginIsolated: boolean;
  downloadPercent: number | null;
}

const STORAGE_MODEL_KEY = "chessborne:engine_model:v1";
const STORAGE_THREADS_KEY = "chessborne:engine_threads:v1";

function loadSavedModel(): EngineModelId {
  try {
    const raw = localStorage.getItem(STORAGE_MODEL_KEY);
    if (raw === "full-mt" || raw === "lite-mt" || raw === "lite-single" || raw === "pst") {
      return raw;
    }
  } catch {
    // ignore
  }
  if (typeof navigator !== "undefined") {
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    const isSaveData = Boolean(nav.connection?.saveData);
    const isSlowNet =
      nav.connection?.effectiveType === "2g" || nav.connection?.effectiveType === "slow-2g";
    const isSmallScreen = typeof window !== "undefined" && window.innerWidth < 768;
    if (isSaveData || isSlowNet || isSmallScreen) {
      return "lite-mt";
    }
  }
  return "full-mt";
}

function loadSavedThreads(maxThreads: number): number {
  const defaultThreads = Math.max(1, Math.min(4, maxThreads > 1 ? maxThreads - 1 : 1));
  try {
    const raw = localStorage.getItem(STORAGE_THREADS_KEY);
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= maxThreads) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return defaultThreads;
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
  private generation = 0;
  private listeners = new Set<(line: string) => void>();
  private statusListeners = new Set<(status: EngineStatus) => void>();
  private queue: Promise<unknown> = Promise.resolve();

  private status: EngineStatus = (() => {
    const isolated =
      typeof window !== "undefined" &&
      window.crossOriginIsolated === true &&
      typeof SharedArrayBuffer !== "undefined";
    const hw = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
    const maxThreads = isolated ? Math.max(1, Math.min(8, hw)) : 1;
    const savedModel = typeof window !== "undefined" ? loadSavedModel() : "full-mt";
    const savedThreads = typeof window !== "undefined" ? loadSavedThreads(maxThreads) : 1;
    return {
      ready: savedModel === "pst",
      model: savedModel,
      activeVariant: savedModel,
      threads: savedThreads,
      maxThreads,
      crossOriginIsolated: isolated,
      downloadPercent: null,
    };
  })();

  private emitStatus(patch: Partial<EngineStatus>) {
    this.status = { ...this.status, ...patch };
    for (const fn of this.statusListeners) {
      fn(this.status);
    }
  }

  public getStatus(): EngineStatus {
    return this.status;
  }

  public subscribeStatus(fn: (status: EngineStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => {
      this.statusListeners.delete(fn);
    };
  }

  private terminateWorker() {
    this.generation++;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.currentMultiPv = 1;
    this.currentSkill = 20;
    this.listeners.clear();
  }

  public setModel(model: EngineModelId) {
    if (model === this.status.model && (model === "pst" || this.worker)) return;
    try {
      localStorage.setItem(STORAGE_MODEL_KEY, model);
    } catch {
      // ignore
    }

    this.terminateWorker();

    if (model === "pst") {
      this.emitStatus({
        model,
        activeVariant: "pst",
        ready: true,
        downloadPercent: null,
      });
      return;
    }

    this.emitStatus({
      model,
      activeVariant: model,
      ready: false,
      downloadPercent: null,
    });
    void this.ensureWorker();
  }

  public setThreads(count: number) {
    const clamped = Math.max(1, Math.min(this.status.maxThreads, Math.round(count)));
    if (clamped === this.status.threads) return;
    try {
      localStorage.setItem(STORAGE_THREADS_KEY, String(clamped));
    } catch {
      // ignore
    }
    this.emitStatus({ threads: clamped });
    const activeMeta = ENGINE_MODELS.find((m) => m.id === this.status.activeVariant);
    if (this.worker && activeMeta?.multiThreaded) {
      this.enqueue(async () => {
        this.worker?.postMessage(`setoption name Threads value ${clamped}`);
      });
    }
  }

  private bootWorker(
    scriptPath: string,
    variant: "full-mt" | "lite-mt" | "lite-single",
    timeoutMs: number,
    gen: number,
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let progressChannel: MessageChannel | null = null;
      let w: Worker | null = null;

      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (progressChannel) {
          progressChannel.port1.close();
          progressChannel = null;
        }
        if ((!ok || gen !== this.generation) && w) {
          w.terminate();
          if (this.worker === w) this.worker = null;
        }
        resolve(ok && gen === this.generation);
      };

      const timer = window.setTimeout(() => settle(false), timeoutMs);

      try {
        w = new Worker(scriptPath);
        if (gen !== this.generation) {
          settle(false);
          return;
        }
        this.worker = w;

        if (variant === "full-mt" && typeof MessageChannel !== "undefined") {
          progressChannel = new MessageChannel();
          progressChannel.port1.onmessage = (ev: MessageEvent) => {
            if (gen !== this.generation) return;
            const p = ev.data as { percent?: number } | null;
            if (p && typeof p.percent === "number") {
              const pct = Math.min(100, Math.max(0, Math.round(p.percent * 100)));
              this.emitStatus({ downloadPercent: pct >= 100 ? null : pct });
            }
          };
          w.postMessage({ progressPort: progressChannel.port2 }, [progressChannel.port2]);
        }

        const onMsg = (e: MessageEvent) => {
          if (gen !== this.generation) return;
          const line = typeof e.data === "string" ? e.data : String(e.data ?? "");
          for (const fn of this.listeners) fn(line);
          if (line.trim() === "uciok") {
            if (variant !== "lite-single") {
              w?.postMessage(`setoption name Threads value ${this.status.threads}`);
              w?.postMessage("setoption name Hash value 32");
            }
            w?.postMessage("setoption name UCI_ShowWDL value true");
            w?.postMessage("isready");
          } else if (line.trim() === "readyok") {
            this.emitStatus({
              ready: true,
              activeVariant: variant,
              downloadPercent: null,
            });
            settle(true);
          }
        };

        w.addEventListener("message", onMsg);
        w.addEventListener("error", () => settle(false));
        w.postMessage("uci");
      } catch {
        settle(false);
      }
    });
  }

  private ensureWorker(): Promise<boolean> {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return Promise.resolve(false);
    }
    if (this.status.model === "pst") {
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;

    const gen = this.generation;
    const requested = this.status.model;

    this.readyPromise = (async () => {
      const canMultiThread =
        window.crossOriginIsolated === true && typeof SharedArrayBuffer !== "undefined";

      if (requested === "full-mt" && canMultiThread) {
        const ok = await this.bootWorker("/engine/stockfish-19.js", "full-mt", 90000, gen);
        if (ok || gen !== this.generation) return ok;
      }

      if ((requested === "lite-mt" || requested === "full-mt") && canMultiThread) {
        const ok = await this.bootWorker("/engine/stockfish-19-lite.js", "lite-mt", 15000, gen);
        if (ok || gen !== this.generation) return ok;
      }

      if (gen !== this.generation) return false;
      this.emitStatus({ downloadPercent: null });
      return this.bootWorker("/engine/stockfish-19-lite-single.js", "lite-single", 10000, gen);
    })();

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
    opts: {
      depth?: number;
      multiPv?: number;
      movetimeMs?: number;
      skillLevel?: number;
      onProgress?: (partial: PositionAnalysis) => void;
      signal?: AbortSignal;
    },
  ): Promise<PositionAnalysis | null> {
    const genAtStart = this.generation;
    const ok = await this.ensureWorker();
    if (!ok || !this.worker || genAtStart !== this.generation) return null;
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
        const bestSan =
          top?.pvSan[0] ?? (fallbackMove ? uciLineToSan(fen, [fallbackMove])[0] ?? null : null);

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
        if (cancelled || genAtStart !== this.generation) {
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
        try {
          worker.postMessage("stop");
        } catch {
          // ignore
        }
        finish(true);
      };

      const onLine = (raw: string) => {
        if (genAtStart !== this.generation) {
          finish(true);
          return;
        }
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
        try {
          worker.postMessage("stop");
        } catch {
          // ignore
        }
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

export function getEngineStatus(): EngineStatus {
  return stockfishManager.getStatus();
}

export function subscribeEngineStatus(fn: (status: EngineStatus) => void): () => void {
  return stockfishManager.subscribeStatus(fn);
}

export function setEngineModel(model: EngineModelId): void {
  evalCache.clear();
  stockfishManager.setModel(model);
}

export function setEngineThreads(count: number): void {
  evalCache.clear();
  stockfishManager.setThreads(count);
}

export function getCachedPositionAnalysis(
  fen: string,
  options: Pick<AnalyzeOptions, "depth" | "multiPv" | "movetimeMs"> = {},
): PositionAnalysis | null {
  const status = stockfishManager.getStatus();
  if (status.model === "pst") return null;
  const { depth = 10, multiPv = 3, movetimeMs } = options;
  const cacheKey = `${status.model}:${status.threads}:${fen}|${multiPv}|${depth}|${movetimeMs ?? ""}`;
  return evalCache.get(cacheKey) ?? null;
}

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

  const status = stockfishManager.getStatus();
  if (!preferStockfish || status.model === "pst") {
    return evaluateFast(fen, multiPv);
  }

  const cacheKey = `${status.model}:${status.threads}:${fen}|${multiPv}|${depth}|${movetimeMs ?? ""}`;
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
  const status = stockfishManager.getStatus();
  if (status.model !== "pst") {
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
  }

  const fast = evaluateFast(fen, 1);
  if (fast.bestMoveUci && fast.bestMoveSan) {
    return { uci: fast.bestMoveUci, san: fast.bestMoveSan };
  }
  return null;
}
