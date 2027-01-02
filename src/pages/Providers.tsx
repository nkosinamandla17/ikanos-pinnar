import { useState } from "react";
import { Link } from "react-router-dom";
import { Hammer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckedTag } from "@/components/BuilderChecks";
import { FilterButton } from "@/components/Filters";
import Picture from "@/components/Picture";
import { TradeTiles } from "@/components/TradeIcon";
import { PageHead, Section, SelectField, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { TRADES, TRADE_CHECKS, TRADE_KINDS, type PublicTrade, type TradeKind } from "@/lib/trades";

const STEPS = [
  ["Make your portfolio", "Add your name, the work you do and photos of jobs you finished. Work from training or at home counts too."],
  ["We help you", "We can write the first words for you, tell you which photos work, and explain which papers help you get work."],
  ["We read it and check it", "Visitors see which checks we have done: your ID, your certificate, past customers, and a finished job we visited."],
  ["Customers ask for you", "We pass each request on to you. Making a portfolio is free. You pay us a commission only when a customer hires you through us, and you see the rate before you agree."],
];

const Card = ({ t }: { t: PublicTrade }) => {
  const photo = t.jobs.find((j) => j.photos.length)?.photos[0];
  return (
    <Link to={`/service-providers/${t.id}`} className="group block h-full rounded-3xl bg-card p-4 hover:outline hover:outline-2 hover:outline-foreground">
      {photo ? <Picture id={photo} still alt="" /> : <span className="grid aspect-[4/3] place-items-center rounded-xl bg-muted"><Hammer className="h-8 w-8" aria-hidden /></span>}
      <span className="block px-1 pb-1 pt-4">
        <h3 className="font-display text-2xl leading-tight group-hover:underline group-hover:underline-offset-4">{t.name}</h3>
        <span className="block text-muted-foreground">{TRADES[t.trade].label}, {t.town}</span>
        <span className="mt-2 flex flex-wrap gap-2"><CheckedTag checks={t.checks} kinds={TRADE_CHECKS} /><Tag>{t.jobs.length} finished {t.jobs.length === 1 ? "job" : "jobs"}</Tag></span>
        <span className="mt-3 block">{t.skills.slice(0, 4).join(", ")}</span>
      </span>
    </Link>
  );
};

/** Everyone whose portfolio we have read, for people who need work done, and the way in for people who do the work */
const Providers = () => {
  const { live, ready, trades } = usePortfolio();
  const [trade, setTrade] = useState("");
  const [town, setTown] = useState("");
  const towns = [...new Set(trades.map((t) => t.town))].sort();
  const shown = trades.filter((t) => (!trade || t.trade === trade) && (!town || t.town === town || t.travel.toLowerCase().includes(town.toLowerCase())));
  const clear = () => { setTrade(""); setTown(""); };
  const found = `${shown.length} ${shown.length === 1 ? "person or business" : "people and businesses"}`;
  const fields = (id: string) => <>
    <SelectField id={`${id}find-trade`} label="What do you need?" value={trade} onChange={setTrade}><option value="">Any trade</option>{TRADE_KINDS.map((k: TradeKind) => <option key={k} value={k}>{TRADES[k].label}</option>)}</SelectField>
    <SelectField id={`${id}find-town`} label="Where?" value={town} onChange={setTown}><option value="">Anywhere</option>{towns.map((x) => <option key={x} value={x}>{x}</option>)}</SelectField>
  </>;
  return (
    <>
      <PageHead title="Electricians, plumbers, builders and other trades" action={<><FilterButton quiet label="Search" set={Number(!!trade) + Number(!!town)} result={found} onClear={clear}>{fields}</FilterButton><Button asChild size="lg"><Link to={live ? "/portfolio" : "/portfolio?trade=choose"}><Hammer /> Make your portfolio</Link></Button></>}>
        Look at the work they have finished, see what we have checked, then ask for them here. Many are just starting out.{!live && " These are made-up samples."}
      </PageHead>
      <div className="wrap space-y-16 pb-14">
        <Section title="Find someone" note="The ones we have checked most come first. Nobody can pay for a higher place.">
          <div className="mb-6 grid max-w-2xl grid-cols-2 gap-4 max-lg:hidden">{fields("")}</div>
          <p role="status" className="sr-only">{found}</p>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shown.map((t) => <li key={t.id}><Card t={t} /></li>)}</ul>
          {!shown.length && (
            <div className="rounded-3xl bg-card p-6 text-lg">
              {!ready ? "Loading…" : trades.length ? <><p>Nobody matches that yet.</p><Button variant="outline" className="mt-4 h-11" onClick={clear}>Show everyone</Button></>
                : <p>Nobody is listed yet. <Link to="/directory" className="inline-block font-semibold underline underline-offset-4 max-lg:py-2">See established builders instead</Link></p>}
            </div>
          )}
        </Section>

        <section id="join" aria-labelledby="join-title" className="rounded-[2rem] bg-secondary px-6 py-10 text-secondary-foreground sm:px-10 lg:py-14">
          <div className="grid items-center gap-8 md:grid-cols-[1fr_16rem] lg:grid-cols-[1fr_19rem] lg:gap-14">
            <div>
              <h2 id="join-title" className="max-w-[20ch] font-display text-[clamp(2.25rem,4.2vw,3.25rem)] leading-[1.08]">Do you do this work? Show people what you can do.</h2>
              <p className="mt-4 max-w-[60ch] text-lg">For electricians, plumbers, builders, contractors and other trades who want their first or next customers. You don't need a registered company or paying customers to start.</p>
            </div>
            <img src={`${import.meta.env.BASE_URL}samples/builder.webp`} width={800} height={1000} loading="lazy" alt="Someone in blue work clothes, arms folded, in front of a brick house that is still being built" className="aspect-[4/3] w-full rounded-3xl object-cover object-[50%_35%] md:aspect-[4/5]" />
          </div>
          <ol className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
            {STEPS.map(([name, text], i) => <li key={name}><span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-white text-lg font-bold text-black">{i + 1}</span><h3 className="mt-4 text-xl font-semibold">{name}</h3><p className="mt-1">{text}</p></li>)}
          </ol>
          <h3 className="mb-4 mt-12 text-xl font-semibold">Choose your trade to open your account{!live && ". In this demo it is saved in your browser only"}</h3>
          <TradeTiles className="bg-white text-black hover:bg-white/85" />
        </section>
      </div>
    </>
  );
};

export default Providers;
