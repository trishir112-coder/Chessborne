import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import SynapseBackground from "@/components/ui/synapse-background";
import { FloatingPillNav } from "@/components/floating-pill-nav";
import { SynapseFooter } from "@/components/synapse-footer";
import { ChessProvider } from "@/context/chess-context";
import { HomePage } from "@/pages/HomePage";
import { ReviewPage } from "@/pages/ReviewPage";
import { BoardPage } from "@/pages/BoardPage";
import { InsightsPage } from "@/pages/InsightsPage";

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
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/board" element={<BoardPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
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
