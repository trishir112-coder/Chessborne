import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuroraBackground } from "@/components/aurora-background";
import { FloatingPillNav } from "@/components/floating-pill-nav";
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
    <div className="relative min-h-screen w-full bg-[#07080a] text-white">
      <AuroraBackground dimmed={isWorkspace} />
      <FloatingPillNav />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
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
