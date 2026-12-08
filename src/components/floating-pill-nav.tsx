import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

interface FloatingPillNavProps {
  onAnalyzePgnClick?: () => void;
}

const NAV_LINKS = [
  { to: "/review", label: "REVIEW" },
  { to: "/board", label: "BOARD" },
  { to: "/insights", label: "INSIGHTS" },
];

export function FloatingPillNav({ onAnalyzePgnClick }: FloatingPillNavProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const handleAnalyzeClick = () => {
    onAnalyzePgnClick?.();
    navigate("/review", { state: { focusPgn: Date.now() } });
  };

  return (
    <header className="pointer-events-none fixed left-1/2 top-6 z-50 w-[95%] max-w-[672px] -translate-x-1/2">
      <nav
        aria-label="Primary"
        className="pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-white/10 bg-[#0a0a0a]/70 px-4 py-2 backdrop-blur-2xl sm:px-5"
        style={{
          boxShadow: "0 16px 40px rgba(0, 0, 0, 0.55)",
        }}
      >
        {/* Left: 16px Violet-to-Cyan glowing emblem + Instrument Serif Chessborne wordmark */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 rounded-full py-0.5 text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
        >
          <span
            aria-hidden="true"
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
            style={{
              background: "linear-gradient(135deg, #8B5CF6 0%, #06B6D4 100%)",
              boxShadow: "0 0 12px rgba(139, 92, 246, 0.7)",
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
          </span>
          <span className="font-serif text-xl font-normal tracking-tight text-white">
            Chessborne
          </span>
        </Link>

        {/* Center: 12px uppercase Inter links */}
        <div className="flex items-center gap-1 sm:gap-4">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[12px] font-medium uppercase tracking-wider transition-colors",
                  active ? "text-white" : "text-neutral-400 hover:text-white",
                )}
                style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Right: Crisp white pill CTA */}
        <button
          type="button"
          onClick={handleAnalyzeClick}
          className="shrink-0 cursor-pointer rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-neutral-200"
          style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
        >
          Analyze PGN
        </button>
      </nav>
    </header>
  );
}

export default FloatingPillNav;
