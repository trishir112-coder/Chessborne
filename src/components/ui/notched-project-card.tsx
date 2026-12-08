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
const OUTER_RADIUS = 28;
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
  accent = "#ff781e",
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
    ? "grayscale transition-[filter,transform] duration-500 group-hover:grayscale-0 group-focus-visible:grayscale-0"
    : "transition-transform duration-500";

  return (
    <Link
      to={href}
      onClick={onClick}
      className={cn(
        "group flex h-full flex-col rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-[#ff781e] focus-visible:ring-offset-4 focus-visible:ring-offset-[#07080a]",
        className,
      )}
    >
      <div className={cn("relative", coverClassName && "flex-1")}>
        {/* True transparent SVG mask cuts out bottom-right concave notch over KineticGrid */}
        <div
          ref={boxRef}
          className={cn(
            "relative overflow-hidden rounded-[28px] bg-[#0c0d11]/90",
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
              !screen && "group-hover:scale-[1.035]",
            )}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[28px] border border-white/12 transition-colors duration-300 group-hover:border-[#ff781e]/35"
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
              <span className="rounded-full border border-white/25 bg-black/65 px-3 py-1 font-mono text-[11px] font-medium tracking-wider text-white">
                {badge}
              </span>
            </div>
          )}
        </div>

        {/* Circular arrow disc inside transparent notch — lights up warm orange on hover */}
        <span
          aria-hidden
          className={cn(
            "absolute bottom-0 right-0 flex items-center justify-center rounded-full border border-white/15 bg-[#16171d]/95 text-[#e6e6e6] transition-[background-color,color,transform,border-color,box-shadow] duration-300 group-hover:scale-105 group-hover:border-transparent group-hover:shadow-[0_0_24px_rgba(255,120,30,0.45)]",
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

      <h3
        className={cn(
          "font-medium tracking-tight text-white transition-colors",
          compact ? "mt-3.5 text-xl" : "mt-4 text-2xl",
        )}
      >
        {title}
      </h3>
      {description && (
        <p className={cn("text-sm leading-relaxed text-[#9c9c9d]", compact ? "mt-1.5" : "mt-2")}>
          {description}
        </p>
      )}
      {tags.length > 0 && (
        <ul className={cn("flex flex-wrap gap-2", compact ? "mt-3" : "mt-4")}>
          {tags.map((t, i) => (
            <li
              key={`${t}-${i}`}
              className="rounded-md border border-white/10 bg-[#141519]/90 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#e6e6e6]"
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
