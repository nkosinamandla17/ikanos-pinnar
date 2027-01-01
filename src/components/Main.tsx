import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "@/components/ErrorBoundary";
import Offline from "@/components/Offline";

export const SkipLink = () => <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>;

/** The page itself */
export const Main = () => (
  <main id="main" tabIndex={-1} className="flex-1 outline-none">
    <Offline />
    {/* Keyed, so a page that failed doesn't block the next one, and a tap shows at once that something is loading */}
    <ErrorBoundary key={useLocation().pathname}>
      <Suspense fallback={<p className="wrap min-h-[70vh] py-20 text-lg" role="status">Loading…</p>}><Outlet /></Suspense>
    </ErrorBoundary>
  </main>
);
