import { useState } from "react";
import { Box, CircleUser, DraftingCompass, Ellipsis, FileCheck2, FileText, HardHat, House, KeyRound, Landmark, LayoutDashboard, MapPinHouse, MessageSquare, Newspaper, Percent, PiggyBank, Scale, Tag, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LogoTile } from "@/components/Logo";
import { Modal } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { START, roleOf } from "@/lib/role";
import { supabase } from "@/lib/supabase";

const PUBLIC = [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], ["/lawyers", "Lawyers"], ["/planner", "House planner"], ["/floor-plan", "Floor plan to 3D"], ["/directory", "Builders and agents"], ["/news", "News"]];
const MANAGER = [["/overview", "Dashboard"], ["/units", "Homes"], ["/applications", "Applicants"], ["/maintenance", "Repairs"], ["/payments", "Rent"], ["/messages", "Messages"]];
const STAFF = [["/sales", "For sale"], ["/funds", "Clients' money"], ["/commission", "Commission"]];
const ICONS: Record<string, LucideIcon> = {
  "/#homes": House, "/planner": DraftingCompass, "/floor-plan": Box, "/directory": HardHat, "/login": CircleUser, "/overview": LayoutDashboard, "/units": KeyRound,
  "/applications": FileCheck2, "/maintenance": Wrench, "/payments": Wallet, "/messages": MessageSquare, "/tenant": CircleUser, "/buy": MapPinHouse, "/papers": FileText, "/news": Newspaper, "/lawyers": Scale, "/sales": Tag, "/funds": Landmark, "/commission": Percent, "/account": PiggyBank,
};
const tab = "flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium -outline-offset-2 text-muted-foreground aria-[current]:font-bold aria-[current]:text-foreground aria-[current]:shadow-[inset_0_3px_0_hsl(var(--foreground))]";
const item = "flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-[15px] hover:bg-foreground/5 aria-[current=page]:font-semibold aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8";

const Navigation = ({ app }: { app: boolean }) => {
  const { live, user, staff, data, home } = usePortfolio();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  // Signed-in tenants and clients with nothing to manage don't need the manager's pages
  const role = live ? roleOf({ staff, data, home }) : "manager";
  const tenantOnly = role === "tenant";
  const clientOnly = role === "client";
  const links = !app ? PUBLIC : [...(tenantOnly || clientOnly ? [] : MANAGER), ...(staff ? STAFF : []), ...(!live || home.leases.length ? [["/tenant", live ? "My home" : "Tenant view"]] : []), ["/account", live ? "My account" : "Client view"]];

  const signOut = async () => {
    // This device only; other devices stay signed in
    const { error } = await supabase!.auth.signOut({ scope: "local" });
    if (error) return void toast.error("Couldn't sign out. Check your connection and try again.");
    navigate("/");
  };

  const account = !live ? ["/overview", "Demo"] : user ? [START[role], "Account"] : ["/login", "Sign in"];
  // Five tabs at most, so each stays wide enough for a thumb. The rest go under More.
  const tabList = !app ? [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], account]
    : tenantOnly ? [["/tenant", "My home"], ["/account", "My account"], ["/buy", "Buy"]]
      : clientOnly ? [["/account", "My account"], ["/buy", "Buy"], ["/papers", "Papers"], ["/lawyers", "Lawyers"]]
      : [["/overview", "Dashboard"], ["/units", "Homes"], ["/maintenance", "Repairs"], ["/payments", "Rent"]];
  const more = [...links.filter(([to]) => !tabList.some(([tab]) => tab === to)), ...(app ? PUBLIC : []).filter(([to]) => !tabList.some(([tab]) => tab === to))];
  const isHere = (to: string) => (to === "/#homes" ? (pathname === "/" && hash === "#homes") || pathname.startsWith("/tour/") : pathname === to || pathname.startsWith(`${to}/`));

  return (
    <>
      <header className="z-40 bg-background/95 backdrop-blur-sm lg:sticky lg:top-0">
        <nav aria-label="Main" className="wrap flex items-center justify-between gap-x-4 py-2">
          <Link to="/" className="flex min-h-12 items-center gap-2.5">
            <LogoTile className="h-12 w-12 shrink-0" />
            <span className="leading-tight"><span className="block text-lg font-bold">Ikanós Pinnâh</span><span className={`block text-xs text-muted-foreground ${app ? "lg:hidden 2xl:block" : ""}`}>Homes and property management</span></span>
          </Link>
          <ul className="hidden flex-wrap items-center justify-end lg:flex">
            {links.map(([to, label]) => (
              <li key={to}><Link to={to} aria-current={isHere(to) ? "page" : undefined} className={`${item} ${links.length > 9 ? "2xl:px-3" : "xl:px-3"}`}>{label}</Link></li>
            ))}
            <li className="ml-3">
              {app && user ? <Button variant="outline" className="h-11" onClick={signOut}>Sign out</Button>
                : !app && <Button asChild className="h-11 px-5"><Link to={account[0]}>{!live ? "Open the demo" : user ? "My account" : "Sign in"}</Link></Button>}
            </li>
          </ul>
        </nav>
      </header>
      <nav aria-label="Tabs" className="tabs lg:hidden">
        <ul className="mx-auto flex h-full max-w-xl">
          {tabList.map(([to, label]) => {
            const Icon = ICONS[to];
            return <li key={to} className="flex-1"><Link to={to} aria-current={isHere(to) ? "page" : undefined} className={tab}><Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />{label}</Link></li>;
          })}
          {more.length > 0 && <li className="flex-1"><button type="button" aria-haspopup="dialog" aria-current={more.some(([to]) => isHere(to)) ? "true" : undefined} onClick={() => setOpen(true)} className={tab}><Ellipsis className="h-6 w-6" strokeWidth={1.75} aria-hidden />More</button></li>}
        </ul>
      </nav>
      {open && (
        <Modal title="More" onClose={() => setOpen(false)}>
          <ul>
            {more.map(([to, label]) => {
              const Icon = ICONS[to];
              return <li key={to} className="border-b border-border last:border-b-0"><Link to={to} onClick={() => setOpen(false)} aria-current={isHere(to) ? "page" : undefined} className="flex min-h-14 items-center gap-4 text-lg aria-[current=page]:font-bold"><Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />{label}</Link></li>;
            })}
          </ul>
          {user && <Button variant="outline" onClick={signOut}>Sign out</Button>}
        </Modal>
      )}
    </>
  );
};

export default Navigation;
