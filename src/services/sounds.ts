const STORAGE_SOUND_KEY = "chessborne:sound_enabled:v1";

let audioCtx: AudioContext | null = null;
let soundEnabledCache: boolean | null = null;

export function isSoundEnabled(): boolean {
  if (soundEnabledCache !== null) return soundEnabledCache;
  try {
    const raw = localStorage.getItem(STORAGE_SOUND_KEY);
    soundEnabledCache = raw === null ? true : raw === "true";
  } catch {
    soundEnabledCache = true;
  }
  return soundEnabledCache;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabledCache = enabled;
  try {
    localStorage.setItem(STORAGE_SOUND_KEY, String(enabled));
  } catch {
    // ignore
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function triggerTone(
  ctx: AudioContext,
  startFreq: number,
  endFreq: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "triangle",
  delaySec = 0,
) {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

export function playMoveSound(opts: { san?: string; isGameOver?: boolean } = {}): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;

    const { san = "", isGameOver = false } = opts;

    if (isGameOver || san.includes("#")) {
      triggerTone(ctx, 440, 392, 0.14, 0.11, "sine", 0);
      triggerTone(ctx, 554, 523, 0.22, 0.1, "sine", 0.09);
      return;
    }

    if (san.includes("+")) {
      triggerTone(ctx, 720, 440, 0.09, 0.1, "triangle");
      return;
    }

    if (san === "O-O" || san === "O-O-O") {
      triggerTone(ctx, 260, 150, 0.05, 0.1, "triangle", 0);
      triggerTone(ctx, 320, 180, 0.055, 0.1, "triangle", 0.055);
      return;
    }

    if (san.includes("x")) {
      triggerTone(ctx, 195, 85, 0.075, 0.14, "triangle");
      return;
    }

    triggerTone(ctx, 240, 125, 0.055, 0.1, "triangle");
  } catch {
    // ignore audio errors in restricted headless environments
  }
}
