import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogoTile } from "@/components/Logo";
import { Modal } from "@/components/kit";
import { ICONS, useLinks, useSignOut } from "@/hooks/use-links";
import { usePortfolio } from "@/hooks/use-portfolio";

const tab = "flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium -outline-offset-2 text-muted-foreground aria-[current]:font-bold aria-[current]:text-foreground aria-[current]:shadow-[inset_0_3px_0_hsl(var(--foreground))]";
const item = "flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-[15px] hover:bg-foreground/5 aria-[current=page]:font-semibold aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8 xl:px-3";

/** The menu at the top of the public pages, and the tabs at the bottom of every page on a phone */
const Navigation = ({ app = false }: { app?: boolean }) => {
  const { live, user } = usePortfolio();
  const { role, pages, manager, company, own, account, isHere } = useLinks();
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();

  // Five tabs at most, so each stays wide enough for a thumb. The rest go under More.
  const tabList = !app ? [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], account]
    : role === "tenant" ? [["/tenant", "My home"], ["/account", "My account"], ["/buy", "Buy"]]
      : role === "client" ? [["/account", "My account"], ["/buy", "Buy"], ["/papers", "Papers"], ["/lawyers", "Lawyers"]]
      : [["/overview", "Dashboard"], ["/units", "Homes"], ["/maintenance", "Repairs"], ["/payments", "Rent"]];
  const more = [...(app ? [...manager, ...company, ...own] : []), ...pages].filter(([to]) => !tabList.some(([shown]) => shown === to));

  return (
    <>
      {!app && (
        <header className="z-40 bg-background/95 backdrop-blur-sm lg:sticky lg:top-0">
          <nav aria-label="Main" className="wrap flex items-center justify-between gap-x-4 py-2">
            <Link to="/" className="flex min-h-12 items-center gap-2.5">
              <LogoTile className="h-12 w-12 shrink-0" />
              <span className="leading-tight"><span className="block text-lg font-bold">Ikanós Pinnâh</span><span className="block text-xs text-muted-foreground">Homes and property management</span></span>
            </Link>
            <ul className="hidden flex-wrap items-center justify-end lg:flex">
              {pages.map(([to, label]) => <li key={to}><Link to={to} aria-current={isHere(to) ? "page" : undefined} className={item}>{label}</Link></li>)}
              <li className="ml-3"><Button asChild className="h-11 px-5"><Link to={account[0]}>{!live ? "Open the demo" : user ? "My account" : "Sign in"}</Link></Button></li>
            </ul>
          </nav>
        </header>
      )}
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
