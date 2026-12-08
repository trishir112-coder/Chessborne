"use client";

import * as React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NotchedProjectCardProps {
  href: string;
  title: string;
  description?: string;
  image: string;
  imageAlt?: string;
  badge?: string;
  tags?: string[];
  screen?: { src: string; alt: string; className?: string };
  dim?: number;
  monochrome?: boolean;
  surface?: string;
  accent?: string;
  accentForeground?: string;
  coverClassName?: string;
  compact?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
}

const DISC = 64;
const BLOCK = 80;
const FILLET = 28;
const OUTER_RADIUS = 22;
const NOTCH_RADIUS = BLOCK - DISC / 2; // 48px concentric curve around the 64px disc

function buildNotchMaskDataUri(width: number, height: number): string {
  const w = Math.max(200, Math.round(width));
  const h = Math.max(150, Math.round(height));
  const r = OUTER_RADIUS;
  const f = FILLET;
  const b = BLOCK;
  const nr = NOTCH_RADIUS;

  const d = [
    `M ${r},0`,
    `L ${w - r},0`,
    `A ${r},${r} 0 0 1 ${w},${r}`,
    `L ${w},${h - b - f}`,
    `A ${f},${f} 0 0 1 ${w - f},${h - b}`,
    `L ${w - (b - nr)},${h - b}`,
    `A ${nr},${nr} 0 0 0 ${w - b},${h - (b - nr)}`,
    `L ${w - b},${h - f}`,
    `A ${f},${f} 0 0 1 ${w - b - f},${h}`,
    `L ${r},${h}`,
    `A ${r},${r} 0 0 1 0,${h - r}`,
    `L 0,${r}`,
    `A ${r},${r} 0 0 1 ${r},0`,
    "Z",
  ].join(" ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="white"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function NotchedProjectCard({
  href,
  title,
  description,
  image,
  imageAlt = "",
  badge,
  tags = [],
  screen,
  dim = screen ? 0.45 : 0,
  monochrome = false,
  accent = "#8B5CF6",
  accentForeground = "#ffffff",
  coverClassName,
  compact = false,
  onClick,
  className,
}: NotchedProjectCardProps) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState<{ w: number; h: number }>({ w: 420, h: 270 });

  React.useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
            ? { w: rect.width, h: rect.height }
            : prev,
        );
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const maskUrl = React.useMemo(() => buildNotchMaskDataUri(size.w, size.h), [size.w, size.h]);

  const tone = monochrome
    ? "grayscale transition-[filter,transform] duration-300 group-hover:grayscale-0 group-focus-visible:grayscale-0"
    : "transition-transform duration-300";

  return (
    <Link
      to={href}
      onClick={onClick}
      className={cn(
        "group flex h-full flex-col rounded-3xl border border-white/5 bg-white/[0.02] p-5 outline-none transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-2 hover:border-violet-500/40 hover:shadow-[0_0_24px_-10px_rgba(139,92,246,0.45)] focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-4 focus-visible:ring-offset-[#030303]",
        className,
      )}
      style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
    >
      <div className={cn("relative", coverClassName && "flex-1")}>
        {/* True transparent SVG mask cuts out bottom-right concave notch over #030303 + ambient glow */}
        <div
          ref={boxRef}
          className={cn(
            "relative overflow-hidden rounded-[22px] bg-[#070709]",
            coverClassName ?? "aspect-[4/3]",
          )}
          style={{
            WebkitMaskImage: maskUrl,
            maskImage: maskUrl,
            WebkitMaskRepeat: "no-repeat",
            maskRepeat: "no-repeat",
            WebkitMaskSize: "100% 100%",
            maskSize: "100% 100%",
          }}
        >
          <img
            src={image}
            alt={screen ? "" : imageAlt}
            className={cn(
              "absolute inset-0 h-full w-full object-cover",
              tone,
              !screen && "group-hover:scale-[1.03]",
            )}
            style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[22px] border border-white/10 transition-colors duration-300 group-hover:border-violet-400/30"
          />
          {dim > 0 && (
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ backgroundColor: `rgb(0 0 0 / ${dim})` }}
            />
          )}
          {screen && (
            <img
              src={screen.src}
              alt={screen.alt}
              className={cn(
                "absolute bottom-0 right-0 w-[82%] origin-bottom-right drop-shadow-[0_18px_40px_rgba(0,0,0,0.5)] group-hover:scale-[1.06]",
                tone,
                screen.className,
              )}
            />
          )}
          {badge && (
            <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center pt-4">
              <span className="rounded-full border border-white/15 bg-black/65 px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-white">
                {badge}
              </span>
            </div>
          )}
        </div>

        {/* Circular arrow disc inside transparent notch — lights up Violet #8B5CF6 on hover */}
        <span
          aria-hidden
          className={cn(
            "absolute bottom-0 right-0 flex items-center justify-center rounded-full border border-white/10 bg-[#0d0d11] text-neutral-300 transition-[background-color,color,transform,border-color,box-shadow] duration-300 group-hover:scale-105 group-hover:border-transparent group-hover:shadow-[0_0_20px_rgba(139,92,246,0.5)]",
            "group-hover:bg-[var(--card-accent)] group-hover:text-[var(--card-accent-fg)]",
          )}
          style={
            {
              width: DISC,
              height: DISC,
              transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
              "--card-accent": accent,
              "--card-accent-fg": accentForeground,
            } as React.CSSProperties
          }
        >
          <ArrowUpRight className="size-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>

      <h3
        className={cn(
          "font-serif text-[32px] font-normal leading-tight tracking-tight text-white",
          compact ? "mt-4" : "mt-5",
        )}
      >
        {title}
      </h3>
      {description && (
        <p className={cn("text-sm font-light leading-relaxed text-neutral-400", compact ? "mt-1.5" : "mt-2")}>
          {description}
        </p>
      )}
      {tags.length > 0 && (
        <ul className={cn("flex flex-wrap gap-2", compact ? "mt-3" : "mt-4")}>
          {tags.map((t, i) => (
            <li
              key={`${t}-${i}`}
              className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.15em] text-neutral-300"
            >
              {t}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}

export default NotchedProjectCard;
