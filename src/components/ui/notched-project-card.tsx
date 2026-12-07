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
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
}

const DISC = 64;
const BLOCK = 80;
const FILLET = 28;
const OUTER_RADIUS = 28;
const NOTCH_RADIUS = BLOCK - DISC / 2; // 48px concentric curve around the 64px disc

function buildNotchMaskDataUri(width: number, height: number): string {
  const w = Math.max(200, Math.round(width));
  const h = Math.max(160, Math.round(height));
  const r = OUTER_RADIUS;
  const f = FILLET;
  const b = BLOCK;
  const nr = NOTCH_RADIUS;

  // Smooth C1-continuous closed outline with concave bottom-right cutout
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
  accent = "#ff2f3a",
  accentForeground = "#ffffff",
  onClick,
  className,
}: NotchedProjectCardProps) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState<{ w: number; h: number }>({ w: 360, h: 270 });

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
    ? "grayscale transition-[filter,transform] duration-500 group-hover:grayscale-0 group-focus-visible:grayscale-0"
    : "transition-transform duration-500";

  return (
    <Link
      to={href}
      onClick={onClick}
      className={cn(
        "group flex flex-col rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-[#ff2f3a] focus-visible:ring-offset-4 focus-visible:ring-offset-[#07080a]",
        className,
      )}
    >
      <div className="relative">
        {/* True transparent SVG mask cuts out the bottom-right concave notch so the aurora shines through */}
        <div
          ref={boxRef}
          className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-[#0d0e13]"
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
              !screen && "group-hover:scale-[1.04]",
            )}
          />
          {/* Subtle inner hairline border inside the masked cover */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[28px] border border-white/10"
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
                "absolute bottom-0 right-0 w-[82%] origin-bottom-right drop-shadow-[0_18px_40px_rgba(0,0,0,0.5)] group-hover:scale-[1.07]",
                tone,
                screen.className,
              )}
            />
          )}
          {badge && (
            <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center pt-4">
              <span className="rounded-full border border-white/25 bg-black/45 px-2.5 py-1 font-mono text-[11px] font-medium tracking-wider text-white backdrop-blur-md">
                {badge}
              </span>
            </div>
          )}
        </div>

        {/* Circular arrow disc floating cleanly inside the transparent notch */}
        <span
          aria-hidden
          className={cn(
            "absolute bottom-0 right-0 flex items-center justify-center rounded-full border border-white/12 bg-[#16171d] text-[#e6e6e6] transition-[background-color,color,transform,border-color] duration-300 group-hover:scale-105 group-hover:border-transparent",
            "group-hover:bg-[var(--card-accent)] group-hover:text-[var(--card-accent-fg)]",
          )}
          style={
            {
              width: DISC,
              height: DISC,
              "--card-accent": accent,
              "--card-accent-fg": accentForeground,
            } as React.CSSProperties
          }
        >
          <ArrowUpRight className="size-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>

      <h3 className="mt-5 text-2xl font-medium tracking-tight text-white transition-colors group-hover:text-white">
        {title}
      </h3>
      {description && (
        <p className="mt-2 text-sm leading-relaxed text-[#9c9c9d]">{description}</p>
      )}
      {tags.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {tags.map((t, i) => (
            <li
              key={`${t}-${i}`}
              className="rounded-md border border-white/8 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#d4d4d6]"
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
