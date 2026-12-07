import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

interface FloatingPillNavProps {
  onAnalyzePgnClick?: () => void;
}

const NAV_LINKS = [
  { to: "/review", label: "Review" },
  { to: "/board", label: "Board" },
  { to: "/insights", label: "Insights" },
];

export function FloatingPillNav({ onAnalyzePgnClick }: FloatingPillNavProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const handleAnalyzeClick = () => {
    if (onAnalyzePgnClick) {
      onAnalyzePgnClick();
    }
    navigate("/review", { state: { focusPgn: Date.now() } });
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-3 sm:px-6">
      <nav
        aria-label="Primary"
        className="pointer-events-auto flex w-full max-w-[680px] items-center justify-between gap-2 rounded-full border border-white/10 bg-[#0b0c10]/85 px-3 py-2 backdrop-blur-md sm:w-auto sm:min-w-[540px] sm:gap-6 sm:px-4"
        style={{
          boxShadow:
            "inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 16px 40px rgba(0, 0, 0, 0.55)",
        }}
      >
        {/* Left: Warm-tinted geometric knight/diamond SVG glyph + brand wordmark */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-full px-1.5 py-1 text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff2f3a]"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <defs>
              <linearGradient id="navKnightGrad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffb347" />
                <stop offset="55%" stopColor="#ff6b4a" />
                <stop offset="100%" stopColor="#ff2f3a" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.25L21.75 12L12 21.75L2.25 12L12 2.25Z"
              stroke="url(#navKnightGrad)"
              strokeOpacity="0.45"
              strokeWidth="1.25"
            />
            <path
              d="M15.2 17.2H8.4L9.5 14.9C10.1 13.7 11.7 12.9 12.1 11.4C12.3 10.7 11.4 10.2 10.5 10.6L8.9 11.3L7.9 9.9L10.3 7.1L10 5.4L12.1 6.4C13.6 5.8 15.6 6.3 16.6 7.8C17.8 9.6 17.7 13.1 16.3 15.6L17 17.2H15.2Z"
              fill="url(#navKnightGrad)"
            />
          </svg>
          <span className="text-[14px] font-semibold tracking-tight text-white">
            Chessborne
          </span>
        </Link>

        {/* Center: Muted Inter links */}
        <div className="flex items-center gap-1 sm:gap-2">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "rounded-full px-2.5 py-1.5 text-[13px] font-medium transition-colors sm:px-3 sm:text-[14px]",
                  active
                    ? "bg-white/10 text-white"
                    : "text-[#9c9c9d] hover:text-white",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Right: Tactile keycap-raised CTA */}
        <button
          type="button"
          onClick={handleAnalyzeClick}
          className="keycap-cta shrink-0 cursor-pointer px-3 py-2 text-[13px] sm:px-3.5 sm:text-[14px]"
        >
          Analyze PGN
        </button>
      </nav>
    </header>
  );
}

export default FloatingPillNav;
