import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogoTile } from "@/components/Logo";
import SideSwitch from "@/components/SideSwitch";
import { Modal } from "@/components/kit";
import { useLinks, useSignOut } from "@/hooks/use-links";
import { usePortfolio } from "@/hooks/use-portfolio";

const tab = "flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium -outline-offset-2 text-muted-foreground aria-[current]:font-bold aria-[current]:text-foreground aria-[current]:shadow-[inset_0_3px_0_hsl(var(--foreground))]";
const item = "flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-[15px] hover:bg-foreground/5 aria-[current=page]:font-semibold aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8 xl:px-3";

const other = "flex h-full min-h-12 w-full items-center justify-center rounded-2xl border border-input px-3 py-1 text-center text-sm font-semibold leading-tight hover:bg-foreground/5";
const tile = "flex h-full min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-card px-1 py-2 text-center text-sm font-medium leading-tight hover:outline hover:outline-1 hover:outline-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground";

/** Where the list is longer than a small phone, it opens at its end */
const showEnd = (el: HTMLElement | null) => { const box = el?.closest("[role=dialog]"); if (box) box.scrollTop = box.scrollHeight; };

/** The menu at the top of the public pages, and the tabs at the bottom of every page on a phone */
const Navigation = ({ app = false }: { app?: boolean }) => {
  const { live, user } = usePortfolio();
  const { pages, extra, groups, tabs, account, isHere, iconOf } = useLinks();
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();

  const tabList = app ? tabs : [["/buy", "Buy"], ["/#homes", "Rent"], ["/papers", "Papers"], account];
  const rest = (links: [string, string][]) => links.filter(([to]) => !tabList.some(([shown]) => shown === to));
  // What people open every day goes last, nearest the thumb
  const lists = ([["Our website", rest([...pages, ...extra])], ["Your pages", app ? rest(groups.flatMap(([, links]) => links)) : []]] as const).filter(([, links]) => links.length);
  const more = lists.flatMap(([, links]) => links);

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
            const Icon = iconOf(to);
            return <li key={to} className="flex-1"><Link to={to} aria-current={isHere(to) ? "page" : undefined} className={tab}><Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />{label}</Link></li>;
          })}
          {more.length > 0 && <li className="flex-1"><button type="button" aria-haspopup="dialog" aria-current={more.some(([to]) => isHere(to)) ? "true" : undefined} onClick={() => setOpen(true)} className={tab}><Ellipsis className="h-6 w-6" strokeWidth={1.75} aria-hidden />More</button></li>}
        </ul>
      </nav>
      {open && (
        <Modal title="More" onClose={() => setOpen(false)}>
          {app && (
            <ul className="grid grid-cols-2 gap-2">
              <SideSwitch className={other} onGo={() => setOpen(false)} />
              {user && <li><button type="button" onClick={() => signOut()} className={other}>Sign out</button></li>}
            </ul>
          )}
          {lists.map(([title, links]) => (
            <section key={title} ref={showEnd}>
              {lists.length > 1 && <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h3>}
              <ul className="grid grid-cols-3 gap-2">
                {links.map(([to, label]) => {
                  const Icon = iconOf(to);
                  return <li key={to}><Link to={to} onClick={() => setOpen(false)} aria-current={isHere(to) ? "page" : undefined} className={tile}><Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />{label}</Link></li>;
                })}
              </ul>
            </section>
          ))}
        </Modal>
      )}
    </>
  );
};

export default Navigation;
