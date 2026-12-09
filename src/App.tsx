import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import SynapseBackground from "@/components/ui/synapse-background";
import { FloatingPillNav } from "@/components/floating-pill-nav";
import { SynapseFooter } from "@/components/synapse-footer";
import { ChessProvider } from "@/context/chess-context";
import { HomePage } from "@/pages/HomePage";

const ReviewPage = lazy(() => import("@/pages/ReviewPage"));
const BoardPage = lazy(() => import("@/pages/BoardPage"));
const InsightsPage = lazy(() => import("@/pages/InsightsPage"));

function RouteFallback() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-6xl items-center justify-center px-6 pt-28">
      <div className="glass-panel rounded-2xl px-5 py-3 font-mono text-xs text-neutral-400">
        Loading workspace...
      </div>
    </div>
  );
}

function AppShell() {
  const { pathname } = useLocation();
  const isWorkspace = pathname !== "/";

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-[#030303] text-white">
      <SynapseBackground dimmed={isWorkspace} />
      <FloatingPillNav />
      <div className="relative z-10 flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/board" element={<BoardPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
      <SynapseFooter />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ChessProvider>
        <AppShell />
      </ChessProvider>
    </BrowserRouter>
  );
}

export default App;
