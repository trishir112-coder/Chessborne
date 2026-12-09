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
    <header className="pointer-events-none fixed left-1/2 top-4 z-50 w-[96%] max-w-[672px] -translate-x-1/2 sm:top-6 sm:w-[95%]">
      <nav
        aria-label="Primary"
        className="pointer-events-auto flex items-center justify-between gap-1 rounded-full border border-white/10 bg-[#0a0a0a]/85 px-2.5 py-1.5 backdrop-blur-md sm:gap-2 sm:px-5 sm:py-2"
        style={{
          boxShadow: "0 16px 40px rgba(0, 0, 0, 0.55)",
        }}
      >
        {/* Left: Chessborne winged-knight logo + Instrument Serif wordmark */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-1.5 rounded-full py-0.5 text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] sm:gap-2"
        >
          <img
            src="/logo.png"
            alt=""
            aria-hidden="true"
            className="h-5 w-5 shrink-0 object-contain drop-shadow-[0_0_10px_rgba(139,92,246,0.55)] sm:h-6 sm:w-6"
          />
          <span className="font-serif text-lg font-normal tracking-tight text-white sm:text-xl">
            Chessborne
          </span>
        </Link>

        {/* Center: uppercase Inter links */}
        <div className="flex items-center gap-0.5 sm:gap-4">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "rounded-full px-1.5 py-1 text-[10px] font-medium uppercase tracking-wide transition-colors sm:px-2.5 sm:text-[12px] sm:tracking-wider",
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
          className="shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-black transition-colors hover:bg-neutral-200 sm:px-4 sm:py-1.5 sm:text-xs"
          style={{ transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }}
        >
          Analyze PGN
        </button>
      </nav>
    </header>
  );
}

export default FloatingPillNav;
