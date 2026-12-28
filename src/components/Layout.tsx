import { Suspense, useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { toast } from "sonner";
import ErrorBoundary from "@/components/ErrorBoundary";
import { FullLogo } from "@/components/Logo";
import Navigation from "@/components/Navigation";
import { samplePortfolio } from "@/data/seed";
import { useSectionTitle } from "@/hooks/use-page-title";
import { usePortfolio } from "@/hooks/use-portfolio";

/** Pages for managers and tenants. The database also checks every request, so this is only for convenience. */
export const SignedIn = () => {
  const { live, ready, user } = usePortfolio();
  const { pathname, search } = useLocation();
  if (!live) return <Outlet />;
  if (ready && !user) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return ready ? <Outlet /> : <p className="wrap py-20 text-lg" role="status">Loading your account…</p>;
};

const Layout = ({ app = false }: { app?: boolean }) => {
  const { pathname, hash, key } = useLocation();
  const way = useNavigationType();
  const last = useRef(pathname);
  const { live, data, replace } = usePortfolio();
  useSectionTitle();

  useEffect(() => {
    const samePage = last.current === pathname;
    last.current = pathname;
    if (way === "POP" && !hash) return; // Back and Forward: the browser returns to where you were
    if (way === "REPLACE" && samePage) return; // A filter changed, so stay put
    if (hash && pathname === "/") document.getElementById(hash.slice(1))?.scrollIntoView();
    else if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash, key, way]); // the key too, so tapping the tab you're on goes back to its start

  const reset = () => {
    replace(samplePortfolio());
    toast("Sample data restored.", { action: { label: "Undo", onClick: () => replace(data) } });
  };

  return (
    <div className="shell flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <Navigation app={app} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* Keyed, so a page that failed doesn't block the next one, and a tap shows at once that something is loading */}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<p className="wrap min-h-[70vh] py-20 text-lg" role="status">Loading…</p>}><Outlet /></Suspense>
        </ErrorBoundary>
      </main>
      <footer className="wrap pb-6 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-secondary px-6 py-6 text-secondary-foreground sm:px-10">
          <FullLogo className="h-24 w-auto shrink-0" />
          <p className="min-w-60 flex-1">© {new Date().getFullYear()} Ikanós Pinnâh, Zimbabwe. Prices are in US dollars.{!live && " Demo with made-up people and homes, saved in this browser only."}</p>
          {!live && <button type="button" className="min-h-11 underline underline-offset-4" onClick={reset}>Restore sample data</button>}
        </div>
      </footer>
    </div>
  );
};

export default Layout;
