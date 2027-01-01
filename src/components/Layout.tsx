import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { FullLogo } from "@/components/Logo";
import { Main, SkipLink } from "@/components/Main";
import Navigation from "@/components/Navigation";
import { useLinks } from "@/hooks/use-links";
import { usePageStart, useRestore } from "@/hooks/use-page-start";
import { usePortfolio } from "@/hooks/use-portfolio";
import { START, type Role } from "@/lib/role";

/** Pages for people with an account. The database also checks every request, so this is only for convenience. */
export const SignedIn = () => {
  const { live, ready, user } = usePortfolio();
  const { pathname, search } = useLocation();
  if (!live) return <Outlet />;
  if (ready && !user) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return ready ? <Outlet /> : <p className="wrap py-20 text-lg" role="status">Loading your account…</p>;
};

/** Pages of one side. Someone who doesn't belong there goes to their own. */
export const SideOnly = ({ side }: { side: Role }) => {
  const { roles } = useLinks();
  return roles.includes(side) ? <Outlet /> : <Navigate to={START[roles[0]]} replace />;
};

/** Around the public pages. The management pages have their own, AppLayout. */
const Layout = () => {
  const { live } = usePortfolio();
  const { extra } = useLinks();
  const restore = useRestore();
  usePageStart();

  return (
    <div className="shell flex min-h-screen flex-col">
      <SkipLink />
      <Navigation />
      <Main />
      <footer className="wrap pb-6 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-secondary px-6 py-6 text-secondary-foreground sm:px-10">
          <FullLogo className="h-24 w-auto shrink-0" />
          <p className="min-w-60 flex-1">© {new Date().getFullYear()} Ikanós Pinnâh, Zimbabwe. Prices are in US dollars.{!live && " Demo with made-up people and homes, saved in this browser only."}</p>
          <nav aria-label="More pages"><ul className="flex flex-wrap gap-x-6">{extra.map(([to, label]) => <li key={to}><Link to={to} className="inline-flex min-h-12 items-center underline underline-offset-4">{label}</Link></li>)}</ul></nav>
          {!live && <button type="button" className="min-h-12 underline underline-offset-4" onClick={restore}>Restore sample data</button>}
        </div>
      </footer>
    </div>
  );
};

export default Layout;
