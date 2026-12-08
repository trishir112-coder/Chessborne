import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import KineticGrid from "@/components/ui/kinetic-grid";
import { FloatingPillNav } from "@/components/floating-pill-nav";
import { ChessProvider } from "@/context/chess-context";
import { HomePage } from "@/pages/HomePage";
import { ReviewPage } from "@/pages/ReviewPage";
import { BoardPage } from "@/pages/BoardPage";
import { InsightsPage } from "@/pages/InsightsPage";

function AppShell() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <KineticGrid globalColor="warm" className="text-white">
      <FloatingPillNav />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </KineticGrid>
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
