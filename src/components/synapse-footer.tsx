import { Link } from "react-router-dom";

export function SynapseFooter() {
  return (
    <footer className="relative z-10 border-t border-white/5 bg-[#050505]">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-3">
          {/* Column 1: Brand */}
          <div className="flex items-start">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-serif text-[34px] font-normal leading-none tracking-[-0.02em] text-white"
            >
              <img
                src="/logo.png"
                alt=""
                aria-hidden="true"
                className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(139,92,246,0.45)]"
              />
              <span>Chessborne</span>
            </Link>
          </div>

          {/* Column 2: Tools */}
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
              Tools
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-neutral-400">
              <li>
                <Link to="/" className="transition-colors hover:text-white">
                  Chess.com Import
                </Link>
              </li>
              <li>
                <Link
                  to="/review"
                  state={{ focusPgn: 1 }}
                  className="transition-colors hover:text-white"
                >
                  PGN Analyzer
                </Link>
              </li>
              <li>
                <Link to="/board" className="transition-colors hover:text-white">
                  7-Piece Tablebase
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Architecture */}
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
              Architecture
            </h3>
            <ul className="mt-4 space-y-2.5 font-mono text-xs text-neutral-400">
              <li>Stockfish 19 NNUE</li>
              <li>COOP / COEP Isolated</li>
              <li>Syzygy 7-Piece API</li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/5 pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-xs text-neutral-500">
            © {new Date().getFullYear()} Chessborne. Zero accounts. Client-side telemetry.
          </p>

          <div className="inline-flex items-center gap-2 font-mono text-xs text-neutral-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            <span>All Systems Operational</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default SynapseFooter;
