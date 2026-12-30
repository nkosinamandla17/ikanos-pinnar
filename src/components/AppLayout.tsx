import { Fragment, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { LogoTile } from "@/components/Logo";
import { Main, SkipLink } from "@/components/Main";
import Navigation from "@/components/Navigation";
import SearchBox from "@/components/SearchBox";
import { Modal } from "@/components/kit";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFind } from "@/hooks/use-arrival";
import { ICONS, useLinks, useSignOut } from "@/hooks/use-links";
import { usePageStart, useRestore } from "@/hooks/use-page-start";
import { usePortfolio } from "@/hooks/use-portfolio";
import { daysBetween, showDate, today } from "@/lib/dates";
import { comingUp, todoOf } from "@/lib/todo";

const round = "grid h-12 w-12 shrink-0 place-items-center rounded-full";
const link = "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center text-xs font-medium leading-tight hover:bg-foreground/5 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground xl:min-h-10 xl:flex-row xl:justify-start xl:gap-3 xl:rounded-full xl:px-4 xl:text-left xl:text-[15px]";
const ROLE = { manager: "Property manager", tenant: "Tenant", client: "Client" };

const inDays = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);

/** Around the management pages: a menu on the left, search and the date on top, and the page on a grey panel */
const AppLayout = () => {
  const { live, user, data, staff } = usePortfolio();
  const { role, pages, manager, company, own, isHere } = useLinks();
  const [searching, setSearching] = useState(false);
  const [dates, setDates] = useState(false);
  const [account, setAccount] = useState(false);
  const signOut = useSignOut();
  const restore = useRestore();
  usePageStart();
  useFind();

  const day = today();
  const now = new Date();
  const jobs = useMemo(() => todoOf(data, staff, day), [data, staff, day]);
  const coming = useMemo(() => comingUp(data, day), [data, day]);
  const hour = now.getHours();
  const everyPage = [...manager, ...company, ...own, ...pages];
  const name = live ? user?.email ?? "Your account" : "Demo";
  const date = (
    <>
      <span className="hidden text-2xl font-semibold tabular-nums lg:block">{now.getDate()}</span>
      <span className="hidden text-left text-sm leading-tight lg:block">{now.toLocaleDateString("en-GB", { weekday: "short" })},<br />{now.toLocaleDateString("en-GB", { month: "long" })}</span>
    </>
  );
  const groups = [["Homes", manager], ["Company", company], [live ? "You" : "See it as", own]].filter(([, links]) => links.length > 0) as [string, typeof own][];

  return (
    <div className="app shell flex min-h-screen flex-col bg-card">
      <SkipLink />
      <header className="z-30 bg-card lg:sticky lg:top-0">
        <div className="flex items-center gap-2 px-4 py-2 sm:px-8 lg:h-[4.5rem] lg:gap-3 lg:px-5">
          <Link to="/" className="mr-auto flex min-h-12 items-center gap-2.5">
            <LogoTile className="h-12 w-12 shrink-0" />
            <span className="leading-tight"><span className="block text-lg font-bold max-[359px]:text-[15px]">Ikanós Pinnâh</span><span className="block text-sm text-muted-foreground">Management</span></span>
          </Link>
          <SearchBox pages={everyPage} pagesOnly={role !== "manager"} className="hidden w-full max-w-sm md:block" />
          <button type="button" aria-label="Search" aria-haspopup="dialog" onClick={() => setSearching(true)} className={`${round} bg-background md:hidden`}><Search className="h-5 w-5" strokeWidth={1.75} aria-hidden /></button>
          {role === "manager" ? <Popover open={dates} onOpenChange={setDates}>
            <PopoverTrigger className="flex h-12 shrink-0 items-center gap-3 rounded-full bg-background lg:pl-4">
              {date}
              <span className="sr-only">See what's coming up</span>
              <span className={`${round} relative lg:border lg:border-border lg:bg-card`}>
                <CalendarDays className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                {coming.length > 0 && daysBetween(day, coming[0].on) <= 7 && <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-card bg-flame" />}
              </span>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label="Coming up" className="max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl p-5">
              <h2 className="font-display text-2xl leading-none">Coming up</h2>
              {coming.length ? (
                <ul className="mt-3">
                  {coming.slice(0, 8).map((c) => (
                    <li key={c.on + c.text} className="border-b border-border last:border-b-0">
                      <Link to={c.to} state={{ find: c.find }} onClick={() => setDates(false)} className="block py-3 hover:underline">
                        <span className="block text-sm text-muted-foreground">{inDays(daysBetween(day, c.on))}, {showDate(c.on)}</span>
                        <span className="block font-semibold">{c.text}</span>
                        <span className="block text-sm">{c.note}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3">Nothing is booked for the next three months.</p>}
            </PopoverContent>
          </Popover> : <p className="hidden h-12 shrink-0 items-center gap-3 rounded-full bg-background px-5 lg:flex">{date}</p>}
          <Popover open={account} onOpenChange={setAccount}>
            <PopoverTrigger className="hidden h-12 shrink-0 items-center gap-2.5 rounded-full text-left md:flex lg:pr-2">
              <span className={`${round} bg-flame-soft text-lg font-bold uppercase text-flame-deep`} aria-hidden>{name[0]}</span>
              <span className="max-lg:sr-only"><span className="block max-w-36 truncate font-semibold leading-tight">{name}</span><span className="block text-sm leading-tight text-muted-foreground">{!live ? "Made-up homes" : staff ? "Company staff" : ROLE[role]}</span></span>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label="Your account" className="w-72 rounded-3xl p-5">
              {live ? <p className="break-words font-semibold">{name}</p> : <p>You're looking at a demo. The people and homes are made up, and changes are saved in this browser only.</p>}
              <ul className="mt-2">
                <li><Link to="/" className="flex min-h-11 items-center font-semibold hover:underline">See the public website</Link></li>
                {user && <li><button type="button" onClick={signOut} className="flex min-h-11 w-full items-center font-semibold hover:underline">Sign out</button></li>}
              </ul>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-[4.5rem] hidden h-[calc(100svh-4.5rem)] w-[6.5rem] shrink-0 flex-col overflow-y-auto px-2 pb-4 lg:flex xl:w-[15.5rem] xl:px-5">
          <p className="hidden pb-4 pt-2 text-xl leading-snug xl:block"><span className="block font-semibold">{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}</span><span className="block text-[17px] text-muted-foreground">Here's how things stand.</span></p>
          <nav aria-label="Main">
            {groups.map(([title, links], n) => (
              <Fragment key={title}>
                <div className={`flex h-9 items-center justify-between max-xl:sr-only xl:px-1 ${n ? "xl:mt-3" : ""}`}>
                  <p id={`menu-${n}`} className="text-sm font-semibold text-muted-foreground">{title}</p>
                  {links === manager && <Link to="/units" state={{ add: true }} aria-label="Add a home" title="Add a home" className="hidden h-7 w-7 place-items-center rounded-full bg-flame-deep text-white hover:bg-primary xl:grid"><Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden /></Link>}
                </div>
                <ul aria-labelledby={`menu-${n}`} className={`space-y-0.5 ${n ? "max-xl:mt-2 max-xl:border-t max-xl:border-border max-xl:pt-2" : ""}`}>
                  {links.map(([to, label]) => {
                    const Icon = ICONS[to];
                    const waiting = to === "/overview" ? 0 : jobs.filter((j) => j.to === to).length;
                    return (
                      <li key={to}>
                        <Link to={to} aria-current={isHere(to) ? "page" : undefined} className={link}>
                          <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />{label}
                          {waiting > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-flame-deep px-1 text-xs font-bold tabular-nums text-white max-xl:absolute max-xl:right-3 max-xl:top-1 xl:ml-auto">{waiting}<span className="sr-only"> to do</span></span>
                            : isHere(to) && <span className="hidden h-2 w-2 rounded-full bg-flame xl:ml-auto xl:block" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Fragment>
            ))}
          </nav>
          <Link to="/floor-plan" className="group mt-auto hidden rounded-3xl bg-background p-3 [@media(min-width:1280px)_and_(min-height:940px)]:block">
            <span className="block px-1 font-semibold leading-tight">Turn a floor plan into a 3D house</span>
            <span className="relative mt-2 block">
              <img src={`${import.meta.env.BASE_URL}floor-plan.webp`} width={1100} height={860} alt="" loading="lazy" className="aspect-[2/1] w-full rounded-2xl object-cover" />
              <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground group-hover:bg-flame-deep">Try it <ArrowUpRight className="h-4 w-4" aria-hidden /></span>
            </span>
          </Link>
        </aside>

        <div className="relative flex min-w-0 flex-1 flex-col bg-background max-lg:rounded-t-[2rem]">
          {/* Keeps the panel's corner round while the page scrolls under the bar */}
          <span aria-hidden className="pointer-events-none sticky top-[4.5rem] z-20 -mb-8 hidden h-8 w-8 bg-[radial-gradient(circle_at_100%_100%,transparent_2rem,hsl(var(--card))_2.03rem)] lg:block" />
          <Main />
          <footer className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-6 pt-4 text-sm text-muted-foreground">
            <p>© {now.getFullYear()} Ikanós Pinnâh, Zimbabwe. Prices are in US dollars.{!live && " Demo with made-up people and homes, saved in this browser only."}</p>
            {!live && <button type="button" className="min-h-11 text-foreground underline underline-offset-4" onClick={restore}>Restore sample data</button>}
          </footer>
        </div>
      </div>
      <Navigation app />
      {searching && <Modal title="Search" onClose={() => setSearching(false)}><SearchBox pages={everyPage} pagesOnly={role !== "manager"} inDialog onDone={() => setSearching(false)} /></Modal>}
    </div>
  );
};

export default AppLayout;
