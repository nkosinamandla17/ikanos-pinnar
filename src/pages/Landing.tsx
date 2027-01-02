import { useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Box, Calculator, FileText, Hammer, HandCoins, ImageUp, LandPlot, HardHat, KeyRound, MessageCircle, Ruler, Scale, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import hero from "@/assets/web/hero-1600.webp";
import tower from "@/assets/web/tower-900.webp";
import room1 from "@/assets/web/room-1-640.webp";
import room2 from "@/assets/web/room-2-640.webp";
import room3 from "@/assets/web/room-3-640.webp";
import { PostCard } from "@/components/PostCard";
import { usePortfolio } from "@/hooks/use-portfolio";
import { money } from "@/lib/plan";
import { KINDS } from "@/lib/tour";
import { showArea } from "@/lib/units";

const STEPS = [
  [Box, "Look around in 3D", "Open any home and walk through every room from your phone or computer."],
  [Ruler, "Check that your furniture fits", "Place full-size pieces, try finishes and measure between any two points."],
  [FileText, "Apply online", "Send one short form. A person reads it and makes the decision."],
  [KeyRound, "Sign and move in", "The property owner tracks each step, from background check to keys. Then they send you a link to your home here."],
  [MessageCircle, "Get help while you live there", "Report repairs with a photo, see your rent and write to the property owner."],
] as const;

const SERVICES = [
  [ShieldCheck, "Buy a house or a verified stand", "See which ownership and council checks are done, then make an offer.", "/buy", "See property for sale"],
  [FileText, "Know which papers you need", "Checklists for buying, building, checking a stand and changing ownership, with where to get each paper.", "/papers", "Open the checklists"],
  [Scale, "Speak to a property lawyer", "Prepare your question, then contact a Zimbabwean firm directly.", "/lawyers", "Find a lawyer"],
  [HandCoins, "Build while you're abroad", "Pay stage by stage, after an inspection by someone who isn't the builder. Nothing is paid until you say yes.", "/build", "See how it works"],
  [LandPlot, "Find out what fits on your stand", "Give us its size and shape. You get houses that fit, what each one costs and what we would choose.", "/plan-your-stand", "Plan your stand"],
  [ImageUp, "Seen a house you like?", "Upload a picture. You get a likely plan, and every material it takes with the price.", "/house-from-picture", "Use a picture"],
  [Calculator, "Plan the house and see the cost", "Choose the size, rooms and roof. You get a list of materials with prices in US dollars.", "/planner", "Plan a house"],
  [Smartphone, "See it on your stand, full size", "Someone at the stand opens a link and sees the house on the ground in front of them. No app needed.", "/stand", "Try it"],
  [HardHat, "Find an electrician, plumber or builder", "Look at work they have finished and see what we have checked, then ask for them.", "/service-providers", "See service providers"],
  [Hammer, "Show your own work", "Are you in a trade? Make a free portfolio. We help you with it, and pass on requests from customers.", "/service-providers#join", "Make your portfolio"],
] as const;

const title = "font-display text-[clamp(2.25rem,4.2vw,3.25rem)] leading-[1.08]";

const Landing = () => {
  const { listings, posts, ready, live } = usePortfolio();
  const track = useRef<HTMLUListElement>(null);
  const slide = (way: number) => track.current?.scrollBy({ left: way * 340, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const facts = listings.length
    ? [[String(listings.length), listings.length === 1 ? "home available now" : "homes available now"], [money(Math.min(...listings.map((u) => u.rent))), "lowest rent a month"], [showArea(Math.max(...listings.map((u) => u.sqft))), "in the largest"], [String(KINDS.length), "furniture pieces to try"]]
    : [[String(KINDS.length), "furniture pieces to try"], ["3D", "tour of every home"]];

  return (
    <>
      <section className="wrap">
        <div className="relative overflow-hidden rounded-[2rem] bg-[#8d8f91]">
          <img src={hero} {...{ fetchpriority: "high" }} alt="" className="absolute inset-0 h-full w-full object-cover object-[78%_50%]" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/55 to-black/35 sm:from-black/65 sm:via-black/40 sm:to-transparent" />
          <div className="relative flex min-h-[34rem] flex-col items-start justify-center px-6 py-14 text-white sm:px-14">
            <h1 className="max-w-[15ch] font-display text-[clamp(2.6rem,5.4vw,4.25rem)] leading-[1.05]">Find, buy or build your home in Zimbabwe</h1>
            <p className="mt-5 max-w-[38ch] text-lg">Rent or buy, check the papers, speak to a lawyer, and follow your build from anywhere in the world.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild className="h-12 bg-white px-8 text-base text-black hover:bg-white/90"><Link to="/buy">Buy</Link></Button>
              <Button asChild className="h-12 bg-white px-8 text-base text-black hover:bg-white/90"><a href="#homes">Rent</a></Button>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap pt-16" aria-labelledby="services">
        <h2 id="services" className={title}>What you can do here</h2>
        <ul className="mt-8 grid gap-x-12 sm:grid-cols-2">
          {SERVICES.map(([Icon, name, text, to, action]) => (
            <li key={to} className="flex gap-5 border-t border-foreground/40 py-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
              <div><h3 className="text-xl font-semibold">{name}</h3><p className="mt-1 max-w-[46ch] text-muted-foreground">{text}</p><Link to={to} className="mt-1 inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4">{action}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap grid gap-10 py-16 lg:grid-cols-2 lg:gap-20" aria-labelledby="about">
        <div>
          <h2 id="about" className={title}>One side for owners, one for tenants</h2>
          <h3 className="mt-6 text-xl font-semibold">Property owners</h3>
          <p className="mt-1 max-w-[56ch] leading-relaxed">Keep leases, applicants, repairs, rent and messages together. Every home gets its own code, so you find the right one however many you have.</p>
          <Button asChild className="mt-4 h-11 px-6"><Link to={live ? "/login?side=owner" : "/overview"}>{live ? "Manage your properties" : "Try the owner's side"}</Link></Button>
          <h3 className="mt-8 text-xl font-semibold">Tenants</h3>
          <p className="mt-1 max-w-[56ch] leading-relaxed">Your property owner sends you an invitation link. Open it to see your rent, report repairs and write to them. You see your own home only.</p>
          <Button asChild variant="outline" className="mt-4 h-11 px-6"><Link to={live ? "/login?side=tenant" : "/tenant"}>{live ? "Sign in as a tenant" : "Try the tenant's side"}</Link></Button>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-10 self-center">
          {facts.map(([value, label]) => <div key={label} className="flex flex-col-reverse"><dt className="text-muted-foreground">{label}</dt><dd className="font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-tight">{value}</dd></div>)}
        </dl>
      </section>

      <section id="homes" className="wrap py-10" aria-labelledby="homes-title">
        <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div>
            <h2 id="homes-title" className={title}>Homes to rent</h2>
            <p className="mt-4 text-muted-foreground">{!live && "These are sample homes. "}Pictures show an example room. Open the tour to see the real room size.</p>
          </div>
          <div>
            <ul ref={track} className="flex snap-x gap-5 overflow-x-auto pb-3" tabIndex={0} aria-label="Homes to rent">
              {listings.map((u) => (
                <li key={u.id} className="w-[min(20rem,80vw)] shrink-0 snap-start">
                  <Link to={`/tour/${u.id}`} className="group block rounded-3xl">
                    <img src={[room1, room1, room2, room3][Math.min(3, Math.floor(u.beds))]} alt="" loading="lazy" className="h-96 w-full rounded-3xl object-cover" />
                    <h3 className="mt-4 text-xl font-semibold group-hover:underline group-hover:underline-offset-4">{u.name}</h3>
                    <p>{money(u.rent)} a month</p>
                    <p className="text-muted-foreground">{u.beds} bed, {u.baths} bath, {showArea(u.sqft)}. {u.address}</p>
                  </Link>
                </li>
              ))}
              {!listings.length && <li className="py-10 text-lg">{ready ? "No homes are available right now." : "Loading homes…"}</li>}
            </ul>
            {listings.length > 1 && (
              <div className={`mt-4 flex justify-end gap-3 ${listings.length < 4 ? "lg:hidden" : ""}`}>
                <Button variant="outline" className="h-11 w-11 rounded-full px-0" aria-label="Previous homes" onClick={() => slide(-1)}><ArrowLeft /></Button>
                <Button className="h-11 w-11 rounded-full px-0" aria-label="More homes" onClick={() => slide(1)}><ArrowRight /></Button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="how" className="wrap py-10" aria-labelledby="how-title">
        <h2 id="how-title" className={title}>How renting works</h2>
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
          <div className="relative pr-8 sm:pr-14">
            <img src={tower} alt="" loading="lazy" className="h-[26rem] w-full rounded-3xl object-cover lg:h-full lg:max-h-[38rem]" />
            <Link to={listings[0] ? `/tour/${listings[0].id}` : "/planner"} className="absolute -top-5 right-0 grid h-32 w-32 place-items-center rounded-full bg-steel p-4 text-center font-semibold leading-tight text-white hover:bg-secondary">{listings[0] ? "Open a 3D tour" : "Plan a house"}</Link>
          </div>
          <ol>
            {STEPS.map(([Icon, name, text]) => (
              <li key={name} className="flex gap-5 border-b border-foreground/40 py-6 first:pt-0">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
                <div><h3 className="text-xl font-semibold">{name}</h3><p className="mt-1 max-w-[46ch] text-muted-foreground">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap py-10" aria-labelledby="news">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="news" className={title}>Property news</h2>
          <Link to="/news" className="inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4">All news and videos<ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <ul className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-3">{posts.filter((p) => p.kind === "news").slice(0, 3).map((p) => <li key={p.id}><PostCard post={p} /></li>)}</ul>
      </section>
    </>
  );
};

export default Landing;
