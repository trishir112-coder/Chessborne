"use client";

import { useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface Point {
  x: number;
  y: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  opacity: number;
  born: number;
}

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const CELL_SIZE = 55;
const INFLUENCE_RADIUS = 260;
const INFLUENCE_SQ = INFLUENCE_RADIUS * INFLUENCE_RADIUS;
const MAX_WARP = 22;
const DOT_SPACING = 28;
const FOLLOW_SPEED = 26; // Frame-rate independent exponential smoothing (ultra-low cursor lag)
const NODE_BASE_RADIUS = 1.4;
const NODE_ACTIVE_RADIUS = 3.0;

const VIOLET: RGBA = { r: 139, g: 92, b: 246, a: 0.14 }; // #8B5CF6
const VIOLET_GLOW: RGBA = { r: 139, g: 92, b: 246, a: 0.78 };
const CYAN_GLOW: RGBA = { r: 6, g: 182, b: 212, a: 0.94 }; // #06B6D4
const NODE_BASE: RGBA = { r: 139, g: 92, b: 246, a: 0.24 };

function lerpN(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpColor(a: RGBA, b: RGBA, t: number): string {
  const r = Math.round(lerpN(a.r, b.r, t));
  const g = Math.round(lerpN(a.g, b.g, t));
  const bl = Math.round(lerpN(a.b, b.b, t));
  const al = lerpN(a.a, b.a, t);
  return `rgba(${r},${g},${bl},${al.toFixed(3)})`;
}

function synapseSpectrum(base: RGBA, t: number): string {
  if (t < 0.5) {
    return lerpColor(base, VIOLET_GLOW, t * 2);
  }
  return lerpColor(VIOLET_GLOW, CYAN_GLOW, (t - 0.5) * 2);
}

function createGlowSprite(rgb: string): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = 32;
  sprite.height = 32;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const grd = sctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    grd.addColorStop(0, `rgba(${rgb},0.48)`);
    grd.addColorStop(0.45, `rgba(${rgb},0.16)`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    sctx.fillStyle = grd;
    sctx.fillRect(0, 0, 32, 32);
  }
  return sprite;
}

export function KineticGrid({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dotLayerRef = useRef<HTMLCanvasElement | null>(null);
  const violetSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const cyanSpriteRef = useRef<HTMLCanvasElement | null>(null);

  const mouseRef = useRef<Point>({ x: -9999, y: -9999 });
  const targetMouseRef = useRef<Point>({ x: -9999, y: -9999 });
  const ripplesRef = useRef<Ripple[]>([]);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const gridBufRef = useRef<{ pts: Point[]; prox: number[]; cols: number; rows: number }>({
    pts: [],
    prox: [],
    cols: 0,
    rows: 0,
  });

  const draw = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
    if (!ctx) return;

    const { w: W, h: H } = sizeRef.current;
    if (W === 0 || H === 0) return;

    const mouse = mouseRef.current;
    const ripples = ripplesRef.current;

    ctx.clearRect(0, 0, W, H);

    // 1. Single-blit pre-rendered dot matrix (replaces ~1,800 arc() calls/frame)
    if (dotLayerRef.current) {
      ctx.drawImage(dotLayerRef.current, 0, 0);
    }

    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const age = (now - r.born) / 1000;
      r.radius = Math.max(0, age * 460);
      r.opacity = Math.max(0, 1 - age * 1.25);
      if (r.opacity <= 0) ripples.splice(i, 1);
    }

    const cols = Math.max(2, Math.ceil(W / CELL_SIZE)) + 1;
    const rows = Math.max(2, Math.ceil(H / CELL_SIZE)) + 1;
    const cellW = W / (cols - 1);
    const cellH = H / (rows - 1);
    const total = cols * rows;

    const buf = gridBufRef.current;
    if (buf.pts.length !== total) {
      buf.pts = Array.from({ length: total }, () => ({ x: 0, y: 0 }));
      buf.prox = new Array<number>(total).fill(0);
    }
    buf.cols = cols;
    buf.rows = rows;

    const pts = buf.pts;
    const prox = buf.prox;
    const edgeMargin = 1.5;
    const hasRipples = ripples.length > 0;

    // 2. Compute warped vertices with fast bounding checks
    for (let row = 0; row < rows; row++) {
      const gy = row * cellH;
      const rowPin = Math.min(row / edgeMargin, (rows - 1 - row) / edgeMargin, 1);
      const rowPinSq = rowPin * rowPin;

      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        const gx = col * cellW;
        const colPin = Math.min(col / edgeMargin, (cols - 1 - col) / edgeMargin, 1);
        const pinFactor = colPin * colPin * rowPinSq;

        const dx = gx - mouse.x;
        const dy = gy - mouse.y;
        const distSq = dx * dx + dy * dy;

        let rx = 0;
        let ry = 0;
        let rippleBoost = 0;

        if (hasRipples && pinFactor > 0) {
          for (let ri = 0; ri < ripples.length; ri++) {
            const r = ripples[ri];
            const rdx = gx - r.x;
            const rdy = gy - r.y;
            const maxR = r.radius + 60;
            if (Math.abs(rdx) > maxR || Math.abs(rdy) > maxR) continue;
            const rdist = Math.sqrt(rdx * rdx + rdy * rdy);
            const diff = rdist - r.radius;
            if (Math.abs(diff) < 60) {
              const factor = 1 - Math.abs(diff) / 60;
              const strength = factor * r.opacity * 18 * pinFactor;
              const inv = rdist > 0 ? 1 / rdist : 0;
              const sign = diff < 0 ? 1 : -1;
              rx += rdx * inv * strength * sign;
              ry += rdy * inv * strength * sign;
              const boost = factor * r.opacity * 0.78 * pinFactor;
              if (boost > rippleBoost) rippleBoost = boost;
            }
          }
        }

        if (distSq < INFLUENCE_SQ && distSq > 0 && pinFactor > 0) {
          const dist = Math.sqrt(distSq);
          const t = dist / INFLUENCE_RADIUS;
          const proximity = (1 - t) * pinFactor;
          const eased = t < 0.01 ? 0 : (1 - t) * (1 - t) * Math.min(1, dist / 60);
          const warpAmt = eased * MAX_WARP * pinFactor;
          const invDist = 1 / dist;
          pts[idx].x = gx - dx * invDist * warpAmt + rx;
          pts[idx].y = gy - dy * invDist * warpAmt + ry;
          prox[idx] = Math.min(1, Math.max(proximity, rippleBoost));
        } else {
          pts[idx].x = gx + rx;
          pts[idx].y = gy + ry;
          prox[idx] = Math.min(1, rippleBoost);
        }
      }
    }

    // 3. Batch all resting segments into ONE stroke path
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.strokeStyle = `rgba(${VIOLET.r},${VIOLET.g},${VIOLET.b},${VIOLET.a})`;
    ctx.lineWidth = 0.8;

    const activeSegs: Array<[number, number, number]> = [];

    for (let row = 0; row < rows; row++) {
      const base = row * cols;
      for (let col = 0; col < cols - 1; col++) {
        const i1 = base + col;
        const i2 = i1 + 1;
        const avg = (prox[i1] + prox[i2]) * 0.5;
        if (avg <= 0.015) {
          ctx.moveTo(pts[i1].x, pts[i1].y);
          ctx.lineTo(pts[i2].x, pts[i2].y);
        } else {
          activeSegs.push([i1, i2, avg]);
        }
      }
    }

    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows - 1; row++) {
        const i1 = row * cols + col;
        const i2 = i1 + cols;
        const avg = (prox[i1] + prox[i2]) * 0.5;
        if (avg <= 0.015) {
          ctx.moveTo(pts[i1].x, pts[i1].y);
          ctx.lineTo(pts[i2].x, pts[i2].y);
        } else {
          activeSegs.push([i1, i2, avg]);
        }
      }
    }
    ctx.stroke();

    // Draw only active segments with smooth spectrum
    for (let i = 0; i < activeSegs.length; i++) {
      const [i1, i2, avg] = activeSegs[i];
      const t = avg * avg * (3 - 2 * avg);
      ctx.beginPath();
      ctx.moveTo(pts[i1].x, pts[i1].y);
      ctx.lineTo(pts[i2].x, pts[i2].y);
      ctx.strokeStyle = synapseSpectrum(VIOLET, t);
      ctx.lineWidth = lerpN(0.8, 1.55, t);
      ctx.stroke();
    }

    // 4. Batch all resting nodes into ONE fill path
    ctx.beginPath();
    ctx.fillStyle = `rgba(${NODE_BASE.r},${NODE_BASE.g},${NODE_BASE.b},${NODE_BASE.a})`;
    const activeNodes: number[] = [];

    for (let i = 0; i < total; i++) {
      if (prox[i] <= 0.015) {
        const p = pts[i];
        ctx.moveTo(p.x + NODE_BASE_RADIUS, p.y);
        ctx.arc(p.x, p.y, NODE_BASE_RADIUS, 0, Math.PI * 2);
      } else {
        activeNodes.push(i);
      }
    }
    ctx.fill();

    // Draw only active nodes + cached glow sprite (zero gradient allocations/frame)
    for (let i = 0; i < activeNodes.length; i++) {
      const idx = activeNodes[i];
      const p = pts[idx];
      const pr = prox[idx];
      const t = pr * pr * (3 - 2 * pr);
      const r = lerpN(NODE_BASE_RADIUS, NODE_ACTIVE_RADIUS, t);

      if (t > 0.25) {
        const sprite = t > 0.55 ? cyanSpriteRef.current : violetSpriteRef.current;
        if (sprite) {
          const glowSize = (r + lerpN(2, 10, t)) * 2;
          ctx.globalAlpha = Math.min(1, t * 0.85);
          ctx.drawImage(sprite, p.x - glowSize * 0.5, p.y - glowSize * 0.5, glowSize, glowSize);
          ctx.globalAlpha = 1;
        }
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = synapseSpectrum(NODE_BASE, t);
      ctx.fill();
    }

    // 5. Click ripples
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i];
      const safeRadius = Math.max(0, r.radius);
      ctx.beginPath();
      ctx.arc(r.x, r.y, safeRadius, 0, Math.PI * 2);
      ctx.strokeStyle =
        r.opacity > 0.5
          ? `rgba(6,182,212,${(r.opacity * 0.45).toFixed(3)})`
          : `rgba(139,92,246,${(r.opacity * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, []);

  const scheduleLoop = useCallback(() => {
    if (rafRef.current) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      const m = mouseRef.current;
      const t = targetMouseRef.current;
      const factor = 1 - Math.exp(-FOLLOW_SPEED * dt);

      const dx = t.x - m.x;
      const dy = t.y - m.y;

      if (Math.abs(dx) < 0.15 && Math.abs(dy) < 0.15) {
        m.x = t.x;
        m.y = t.y;
      } else {
        m.x += dx * factor;
        m.y += dy * factor;
      }

      draw(now);

      const stillMoving = Math.abs(t.x - m.x) >= 0.15 || Math.abs(t.y - m.y) >= 0.15;
      if (stillMoving || ripplesRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    violetSpriteRef.current = createGlowSprite("139,92,246");
    cyanSpriteRef.current = createGlowSprite("6,182,212");

    const buildDotLayer = (w: number, h: number) => {
      const dCanvas = document.createElement("canvas");
      dCanvas.width = w;
      dCanvas.height = h;
      const dctx = dCanvas.getContext("2d");
      if (dctx) {
        dctx.fillStyle = "rgba(139, 92, 246, 0.05)";
        dctx.beginPath();
        for (let x = DOT_SPACING / 2; x < w; x += DOT_SPACING) {
          for (let y = DOT_SPACING / 2; y < h; y += DOT_SPACING) {
            dctx.moveTo(x + 0.65, y);
            dctx.arc(x, y, 0.65, 0, Math.PI * 2);
          }
        }
        dctx.fill();
      }
      dotLayerRef.current = dCanvas;
    };

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        buildDotLayer(w, h);
      }
      sizeRef.current = { w, h };
      draw(performance.now());
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(canvas);

    const onMouseMove = (e: MouseEvent) => {
      targetMouseRef.current = { x: e.clientX, y: e.clientY };
      if (mouseRef.current.x < -5000) {
        // Snap immediately on first entry instead of lerping from -9999
        mouseRef.current = { x: e.clientX, y: e.clientY };
      }
      scheduleLoop();
    };

    const onClick = (e: MouseEvent) => {
      ripplesRef.current.push({
        x: e.clientX,
        y: e.clientY,
        radius: 0,
        opacity: 1,
        born: performance.now(),
      });
      scheduleLoop();
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("click", onClick, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("click", onClick);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [draw, scheduleLoop]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 h-screen w-screen bg-transparent",
        className,
      )}
    />
  );
}

export default KineticGrid;
