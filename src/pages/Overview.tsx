import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrickWall, CalendarClock, ChartLine, Gauge, Hammer, HandCoins, Handshake, House, Landmark, MessageSquare, Percent, Plus, Receipt, Tag as Offer, UserRoundPlus, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Amount, CardIcon, DotCard, LeftOver, dotScale } from "@/components/MoneyCards";
import Code from "@/components/Code";
import { PageHead, Row, Rows, Section, TONES, Tag, type Tone } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addMonths, daysBetween, monthOf, showDate, showMonth, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { byMonth, isOverdue, leaseFor, leaseStart, recurring, renewalOutlook } from "@/lib/property";
import { KINDS, codeOfHome, nameOfHome, nameOfTenant, nextRent, todoOf, type Job, type JobKind } from "@/lib/todo";

const ICONS: Record<Job["icon"], LucideIcon> = { rent: Wallet, repair: Wrench, message: MessageSquare, account: Landmark, pay: HandCoins, meter: Gauge, offer: Offer, applicant: UserRoundPlus, company: Handshake, lease: CalendarClock, commission: Percent, build: BrickWall, provider: Hammer };
const FIRST = 5;

const card = "flex flex-col rounded-3xl bg-card p-5";
const pill = "flex min-h-12 items-center justify-center rounded-full px-3 text-center font-semibold leading-tight";
const small = "mt-auto flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-input px-2 text-sm font-semibold hover:bg-secondary hover:text-secondary-foreground";

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const sum = (items: { amount: number }[]) => items.reduce((s, p) => s + p.amount, 0);

/** The jobs, most urgent first, with a button for each kind */
const Jobs = ({ jobs, className }: { jobs: Job[]; className: string }) => {
  const [kind, setKind] = useState<JobKind | "all">("all");
  const [all, setAll] = useState(false);
  const kinds = (Object.keys(KINDS) as JobKind[]).flatMap((k) => { const count = jobs.filter((j) => j.kind === k).length; return count ? [[k, KINDS[k], count] as const] : []; });
  const chosen = kinds.some(([k]) => k === kind) ? kind : "all"; // the last job of a kind may just have been done
  const picked = jobs.filter((j) => chosen === "all" || j.kind === chosen);
  return (
    <section className={`${card} sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="font-display text-2xl leading-none">Start here</h2>
        {kinds.length > 1 && (
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2 lg:gap-1.5">
            {([["all", "All", jobs.length], ...kinds] as const).map(([k, label, count]) => (
              <button key={k} type="button" aria-pressed={chosen === k} onClick={() => { setKind(k); setAll(false); }} className="flex min-h-12 items-center gap-1.5 rounded-full border border-border px-3 text-[15px] lg:px-3.5 font-medium hover:border-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:min-h-9">{label}<span className="text-sm tabular-nums opacity-80">{count}</span></button>
            ))}
          </div>
        )}
      </div>
      <ul className="mt-3">
        {(all ? picked : picked.slice(0, FIRST)).map((j) => {
          const Icon = ICONS[j.icon];
          return (
            <li key={j.text + j.note} className="border-b border-border last:border-b-0">
              <Link to={j.to} state={{ find: j.find }} className="group grid grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-x-4 gap-y-2.5 py-3.5 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:items-center">
                <span className={`grid h-11 w-11 place-items-center rounded-full ${TONES[j.tone]}`}><Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden /></span>
                <span><span className="block text-lg font-semibold leading-snug">{j.text}</span><span className="block text-muted-foreground">{j.note}</span></span>
                <span className="col-start-2 flex min-h-12 items-center lg:min-h-11 justify-self-start rounded-full border border-input px-4 font-semibold group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground sm:col-start-3">{j.act}</span>
              </Link>
            </li>
          );
        })}
        {!jobs.length && <li className="py-4 text-lg">You're up to date. New repairs, messages and late rent will show here.</li>}
      </ul>
      {picked.length > FIRST && <Button variant="outline" size="lg" className="mt-4 self-start bg-card px-5" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${picked.length}`}</Button>}
    </section>
  );
};

const Key = ({ colour, children }: { colour: string; children: ReactNode }) => <span className="flex items-center gap-2 leading-snug"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${colour}`} aria-hidden />{children}</span>;

const Overview = () => {
  const { data, staff } = usePortfolio();
  const day = today();
  const homes = data.units.map((unit) => ({ unit, lease: leaseFor(data, unit.id) }));
  const leases = homes.flatMap((h) => h.lease ?? []);
  const empty = homes.filter((h) => !h.lease);
  const late = data.payments.filter((p) => isOverdue(p));
  const jobs = todoOf(data, staff, day);

  if (!data.units.length && !jobs.length) {
    return <PageHead title="Start by adding your first home" action={<><Button asChild size="lg"><Link to="/units" state={{ add: true }}>Add a home</Link></Button><Button asChild size="lg" variant="outline"><Link to="/account">I'm buying or building</Link></Button></>}>Then you can show it to people with a 3D tour, choose a tenant, and keep track of the rent and repairs here.</PageHead>;
  }

  const thisMonth = showMonth(monthOf(day)).split(" ")[0];
  const due = data.payments.filter((p) => monthOf(p.due) === monthOf(day));
  const [asked, came] = [sum(due), sum(due.filter((p) => p.paidOn))];
  const waiting = due.filter((p) => !p.paidOn);
  const months = byMonth(data);
  const scale = dotScale(months);
  const next = nextRent(data, day);
  const monthDays = daysBetween(`${monthOf(day)}-01`, `${monthOf(addMonths(`${monthOf(day)}-01`, 1))}-01`);
  const repairs = data.tickets.filter((t) => t.status !== "done");
  const booked = repairs.filter((t) => t.status === "scheduled").length;

  /** One plain word for how each home is doing. Those that need something come first. */
  const states = homes.map(({ unit, lease }) => {
    const owes = sum(late.filter((p) => p.leaseId === lease?.id));
    const broken = repairs.filter((t) => t.unitId === unit.id).length;
    const tags: [Tone, string][] = [
      ...(owes ? [["bad", `Owes ${money(owes)}`]] as [Tone, string][] : []),
      ...(!lease ? [["warn", "Empty"]] as [Tone, string][] : []),
      ...(broken ? [["warn", broken === 1 ? "1 repair" : `${broken} repairs`]] as [Tone, string][] : []),
    ];
    return { unit, tags: tags.length ? tags : [["good", "All fine"]] as [Tone, string][], who: !lease ? (unit.listed ? "Advertised for rent" : "Not advertised") : leaseStart(lease) > day ? `${lease.tenant} moves in ${showDate(leaseStart(lease))}` : lease.tenant, weight: owes ? 0 : !lease ? 1 : broken ? 2 : 3 };
  }).sort((a, b) => a.weight - b.weight);

  const outside = leases.filter((l) => !l.joined);
  const tips: { text: string; note: string; act: string; to: string; find?: string; invite?: string }[] = [
    ...(outside.length ? [{ text: `${list([...outside.slice(0, 2).map((l) => l.tenant), ...(outside.length > 2 ? [`${outside.length - 2} more`] : [])])} ${outside.length === 1 ? "hasn't" : "haven't"} joined yet`, note: "Send them their invitation link. Then they can see their rent, report repairs and write to you here.", act: "Invite", to: "/units", find: codeOfHome(data, outside[0].unitId), invite: outside.length === 1 ? outside[0].id : undefined }] : []),
    ...leases.map((l) => ({ l, ...renewalOutlook(data, l) })).filter((o) => o.score < 45).slice(0, 3).map(({ l, reasons }) => ({ text: `${l.tenant} may leave ${nameOfHome(data, l.unitId)}`, note: `${list(reasons).replace(/^./, (c) => c.toUpperCase())}. This is only a guess.`, act: "Write to them", to: "/messages", find: l.tenant })),
    ...recurring(data).slice(0, 2).map((r) => ({ text: `${nameOfHome(data, r.unitId)} keeps needing ${r.category} repairs`, note: `${r.count} in a year, for ${money(r.cost)} so far. One full check may cost less.`, act: "See repairs", to: "/maintenance" })),
    ...empty.filter((h) => !h.unit.listed).slice(0, 2).map(({ unit }) => ({ text: `${unit.name} is empty and nobody can see it`, note: "Advertise it on the home page to find a tenant.", act: "Advertise it", to: "/units", find: unit.code })),
  ];

  return (
    <>
      <PageHead title={jobs.length ? `${jobs.length} ${jobs.length === 1 ? "thing" : "things"} to do` : "Nothing to do right now"}>
        {data.units.length > 0 && <>You look after {data.units.length} {data.units.length === 1 ? "home" : "homes"}. {empty.length ? `${list(empty.map((h) => h.unit.name))} ${empty.length === 1 ? "is" : "are"} empty.` : "All of them have tenants."}</>}
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:gap-4 xl:grid-cols-12">
          <section className="col-span-full flex flex-col rounded-3xl bg-card p-2 xl:col-span-4">
            <div className="flex flex-1 flex-col rounded-[1.25rem] bg-muted p-4">
              <h2 className="flex items-center justify-between gap-2 text-lg font-semibold xl:max-2xl:text-base">Rent for {thisMonth}{due.length > 0 && <span className="whitespace-nowrap rounded-full bg-card px-3 py-1 text-sm font-medium">{due.length - waiting.length} of {due.length} paid</span>}</h2>
              {asked > 0 ? (
                <>
                  <p className="mt-4"><span className="font-display text-5xl leading-none tabular-nums">{money(came)}</span> <span className="whitespace-nowrap text-lg">of {money(asked)} is in</span></p>
                  <div role="img" aria-label={`${Math.round((came / asked) * 100)}% of the rent is in`} className="mt-4 h-3 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full bg-flame" style={{ width: `${(came / asked) * 100}%` }} /></div>
                  <p className="mt-4">{waiting.length ? `${list([...waiting.slice(0, 2).map((p) => nameOfTenant(data, p.leaseId)), ...(waiting.length > 2 ? [`${waiting.length - 2} more`] : [])])} ${waiting.length === 1 ? "hasn't" : "haven't"} paid yet.` : "Everyone has paid."}</p>
                </>
              ) : <p className="mt-4 text-lg">No rent was due this month. It's asked for on the 1st, once a home has a tenant.</p>}
              <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
                <Link to="/payments" state={{ find: waiting[0] && nameOfTenant(data, waiting[0].leaseId) }} className={`${pill} bg-primary text-primary-foreground hover:bg-flame-deep`}>Record rent</Link>
                <Link to="/messages" className={`${pill} bg-card hover:bg-foreground/10`}>Messages</Link>
              </div>
            </div>
            <div className="flex items-end justify-between gap-3 px-4 pb-2 pt-3">
              <p><span className="block text-sm text-muted-foreground">Still to pay</span><Amount value={asked - came} className="text-2xl" /></p>
              <Link to="/payments" className="flex min-h-12 items-center gap-2 font-semibold underline-offset-4 hover:underline"><span className="h-3 w-3 rounded-full bg-flame" aria-hidden />See who has paid</Link>
            </div>
          </section>
          <DotCard title="Rent that came in" icon={Wallet} months={months} of="collected" scale={scale} className="col-span-full sm:col-span-3" />
          <DotCard title="Costs and repairs" icon={Receipt} months={months} of="expenses" scale={scale} className="col-span-full sm:col-span-3" />
          <div className="col-span-full grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:col-span-2 sm:grid-cols-1 sm:grid-rows-[auto_1fr] sm:gap-4">
            <Link to="/units" state={{ add: true }} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-3xl bg-card px-7 font-semibold leading-tight hover:bg-secondary hover:text-secondary-foreground sm:rounded-full"><span className="grid h-8 w-8 place-items-center rounded-full bg-flame-deep text-white"><Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden /></span>Add a home</Link>
            <section className={card}>
              <h2 className="text-muted-foreground">Homes with tenants</h2>
              <p className="mt-1.5 text-lg"><span className="font-display text-3xl leading-none tabular-nums">{homes.length - empty.length}</span> of {homes.length}</p>
              {homes.length <= 24 && <ul className="mt-auto flex flex-wrap gap-1.5 pt-3" aria-hidden>{[...homes].sort((a, b) => Number(!a.lease) - Number(!b.lease)).map(({ unit, lease }) => <li key={unit.id}><House className={`h-6 w-6 ${lease ? "fill-foreground text-foreground" : "text-flame"}`} strokeWidth={lease ? 1 : 2} /></li>)}</ul>}
              {empty.length > 0 && <p className="mt-2 text-sm">{empty.length} {empty.length === 1 ? "is" : "are"} empty</p>}
            </section>
          </div>
          <section className={`${card} sm:col-span-2`}>
            <CardIcon icon={CalendarClock} />
            <h2 className="sr-only">Next rent day</h2>
            {next.tenants ? (
              <>
                <p className="mt-3 font-display text-3xl leading-none">{next.days} {next.days === 1 ? "day" : "days"}</p>
                <p className="mt-2 text-[15px] leading-snug">until {money(next.amount)} rent is due on {showDate(next.on).replace(/ \d+$/, "")}</p>
                <div className="mt-auto grid grid-cols-8 gap-1 pt-4" aria-hidden>{Array.from({ length: monthDays }, (_, i) => <span key={i} className={`aspect-square rounded-full ${i < monthDays - next.days ? "bg-[#d9d9d9]" : "bg-flame"}`} />)}</div>
              </>
            ) : <p className="mt-3 leading-snug">No rent is due next month, because no home has a tenant then.</p>}
          </section>
          <section className={`${card} sm:col-span-2`}>
            <CardIcon icon={Wrench} />
            <h2 className="mt-3 text-lg leading-tight"><span className="font-display text-3xl leading-none">{repairs.length}</span> {repairs.length === 1 ? "repair" : "repairs"}</h2>
            <div className="mb-4 mt-3 space-y-1.5 text-[15px]">
              {repairs.length ? <>
                <Key colour="bg-flame">{repairs.length - booked} to book</Key>
                <Key colour="bg-foreground">{booked} booked</Key>
              </> : <p>Everything is fixed.</p>}
            </div>
            <Link to="/maintenance" state={{ add: true }} className={small}>Add a repair</Link>
          </section>
          <Jobs jobs={jobs} className="col-span-full max-xl:-order-1 xl:col-span-8 xl:col-start-5 xl:row-span-2 xl:row-start-2" />
          <LeftOver months={months} icon={ChartLine} className="col-span-full xl:col-span-4" />
        </div>

        {homes.length > 0 && (
          <Section title="Your homes" action={<Button asChild variant="outline" className="h-11 bg-card px-5"><Link to="/units">Homes and tenants</Link></Button>}>
            <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {states.slice(0, 12).map(({ unit, tags, who }) => (
                <li key={unit.id}>
                  <Link to="/units" state={{ find: unit.code }} className="flex h-full items-center justify-between gap-3 rounded-3xl bg-card p-5 hover:outline hover:outline-2 hover:outline-foreground sm:flex-col sm:items-start">
                    <span><span className="block text-lg font-semibold leading-tight">{unit.name}</span><span className="block text-muted-foreground">{who}</span><span className="mt-1.5 block"><Code>{unit.code}</Code></span></span>
                    <span className="flex flex-wrap gap-1.5 max-sm:shrink-0 max-sm:flex-col max-sm:items-end">{tags.map(([tone, word]) => <Tag key={word} tone={tone}>{word}</Tag>)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {states.length > 12 && <p className="mt-4">And {states.length - 12} more, all under Homes and tenants.</p>}
          </Section>
        )}

        {tips.length > 0 && (
          <Section title="Good to know">
            <Rows>
              {tips.map((t) => (
                <Row key={t.text} className="sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div><p className="text-lg font-semibold leading-snug">{t.text}</p><p className="text-muted-foreground">{t.note}</p></div>
                  <Button asChild variant="outline" className="h-11 justify-self-start bg-card px-5"><Link to={t.to} state={{ find: t.find, invite: t.invite }}>{t.act}</Link></Button>
                </Row>
              ))}
            </Rows>
          </Section>
        )}

        <details className="rounded-3xl bg-card px-5 py-2 sm:px-7">
          <summary className="flex min-h-12 cursor-pointer items-center text-lg font-semibold">See the last six months as a table</summary>
          <div className="overflow-x-auto pb-4">
            <table className="w-full text-right tabular-nums">
              <thead><tr className="border-b border-border"><th scope="col" className="py-2 text-left">Month</th><th scope="col">Rent in</th><th scope="col">Costs</th><th scope="col">Left over</th></tr></thead>
              <tbody>{[...months].reverse().map((m) => <tr key={m.month} className="border-b border-border last:border-b-0"><th scope="row" className="py-2.5 text-left font-normal">{showMonth(m.month)}</th><td>{money(m.collected)}</td><td>{money(m.expenses)}</td><td className="font-semibold">{money(m.noi)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </div>
    </>
  );
};

export default Overview;
