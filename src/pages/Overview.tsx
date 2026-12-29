import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Gauge, HandCoins, Handshake, House, KeyRound, Landmark, MessageSquare, Percent, PenLine, Tag as Offer, UserRoundPlus, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import MoneyChart from "@/components/MoneyChart";
import { PageHead, Row, Rows, Section, TONES, Tag, type Tone } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { sumOf } from "@/lib/commission";
import { addDays, daysBetween, monthOf, showDate, showMonth, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { byMonth, checkSensor, isOverdue, leaseEnd, leaseFor, leaseStart, recurring, renewalOutlook, unanswered } from "@/lib/property";
import { cash, total } from "@/lib/sales";

/** Something waiting for the manager. `rank` 0 comes first. */
interface Job { rank: 0 | 1 | 2 | 3; icon: LucideIcon; tone: Tone; text: string; note: string; act: string; to: string }
const FIRST = 5;

const QUICK: [string, LucideIcon, string, object?][] = [
  ["Record rent", Wallet, "/payments"], ["Add a repair", Wrench, "/maintenance", { add: true }], ["Add a home", House, "/units", { add: true }], ["Write to a tenant", PenLine, "/messages"],
];

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

const Overview = () => {
  const { data, staff } = usePortfolio();
  const [all, setAll] = useState(false);
  const day = today();
  const homeOf = (id: string) => data.units.find((u) => u.id === id)?.name ?? "Removed home";
  const tenantOf = (leaseId: string) => data.leases.find((l) => l.id === leaseId)?.tenant ?? "A former tenant";
  const sum = (items: { amount: number }[]) => items.reduce((s, p) => s + p.amount, 0);
  const homes = data.units.map((unit) => ({ unit, lease: leaseFor(data, unit.id) }));
  const leases = homes.flatMap((h) => h.lease ?? []);
  const empty = homes.filter((h) => !h.lease);
  const late = data.payments.filter((p) => isOverdue(p));

  const jobs: Job[] = [
    ...late.map((p): Job => ({ rank: 0, icon: Wallet, tone: "bad", text: `${tenantOf(p.leaseId)} owes ${money(p.amount)} rent`, note: p.reportedOn ? `They say they paid on ${showDate(p.reportedOn)}. Check your bank.` : `It was due on ${showDate(p.due)}, ${daysBetween(p.due, day)} days ago.`, act: p.reportedOn ? "Check it" : "Ask for it", to: "/payments" })),
    ...data.tickets.filter((t) => t.status === "new").map((t): Job => ({ rank: t.priority === "urgent" ? 0 : t.priority === "high" ? 1 : 2, icon: Wrench, tone: t.priority === "urgent" ? "bad" : "warn", text: t.title, note: `Repair at ${homeOf(t.unitId)}, reported on ${showDate(t.created)}.`, act: "Book a repair", to: "/maintenance" })),
    ...unanswered(data).map((l): Job => ({ rank: 1, icon: MessageSquare, tone: "warn", text: `${l.tenant} is waiting for a reply`, note: `They live at ${homeOf(l.unitId)}.`, act: "Reply", to: "/messages" })),
    ...data.entries.filter((e) => e.status === "reported" || e.status === "approved").map((e): Job => {
      const client = data.accounts.find((a) => a.id === e.accountId)?.client ?? "A client";
      return e.status === "reported"
        ? { rank: 1, icon: Landmark, tone: "warn", text: `${client} says they sent ${money(total(e))}`, note: "Check that it reached the trust account.", act: "Check it", to: "/funds" }
        : { rank: 1, icon: HandCoins, tone: "warn", text: `${client} said yes to spending ${money(total(e))}`, note: `Pay for ${e.label.toLowerCase()}, from their money.`, act: "Pay it", to: "/funds" };
    }),
    ...data.sensors.filter((s) => checkSensor(s).alert).map((s): Job => ({ rank: 1, icon: Gauge, tone: "warn", text: `Check the ${s.device.toLowerCase()} at ${homeOf(s.unitId)}`, note: "Its readings have been unusual for three days.", act: "Look", to: "/maintenance" })),
    ...data.purchases.filter((p) => p.status === "new").map((p): Job => ({ rank: 2, icon: Offer, tone: "warn", text: `${p.name} offers ${money(p.amount)}`, note: `To buy ${data.sales.find((s) => s.id === p.saleId)?.name ?? "a property"}.`, act: "Answer", to: "/sales" })),
    ...data.applications.filter((a) => a.status === "new").map((a): Job => ({ rank: 2, icon: UserRoundPlus, tone: "neutral", text: `${a.name} wants to rent ${homeOf(a.unitId)}`, note: `Applied on ${showDate(a.created)}.`, act: "Decide", to: "/applications" })),
    ...data.jobs.filter((j) => j.status === "new").map((j): Job => ({ rank: 2, icon: Handshake, tone: "neutral", text: `${j.name} asked for a company`, note: j.need, act: "Help them", to: "/commission" })),
    ...data.accounts.filter((a) => a.status === "requested").map((a): Job => ({ rank: 2, icon: Landmark, tone: "neutral", text: `${a.client} asked for a client account`, note: a.title, act: "Open it", to: "/funds" })),
    ...leases.filter((l) => leaseEnd(l) <= addDays(day, 90) && l.offer?.status !== "sent").map((l): Job => ({ rank: daysBetween(day, leaseEnd(l)) < 40 ? 2 : 3, icon: CalendarClock, tone: "neutral", text: `${l.tenant}'s lease ends on ${showDate(leaseEnd(l))}`, note: `Ask if they want to stay at ${homeOf(l.unitId)}.`, act: "Offer to renew", to: "/units" })),
    ...(staff && sumOf(data.commissions, "due") > 0 ? [{ rank: 3, icon: Percent, tone: "neutral", text: `${cash(sumOf(data.commissions, "due"))} commission to collect`, note: "From sales, rent and companies.", act: "See who owes it", to: "/commission" } satisfies Job] : []),
  ].sort((a, b) => a.rank - b.rank);

  if (!data.units.length && !jobs.length) {
    return <PageHead title="Start by adding your first home" action={<><Button asChild size="lg"><Link to="/units" state={{ add: true }}>Add a home</Link></Button><Button asChild size="lg" variant="outline"><Link to="/account">I'm buying or building</Link></Button></>}>Then you can show it to people with a 3D tour, choose a tenant, and keep track of the rent and repairs here.</PageHead>;
  }

  const due = data.payments.filter((p) => monthOf(p.due) === monthOf(day));
  const [asked, came] = [sum(due), sum(due.filter((p) => p.paidOn))];
  const waiting = due.filter((p) => !p.paidOn);
  const months = byMonth(data);
  const now = months[months.length - 1];

  /** One plain word for how each home is doing. Those that need something come first. */
  const states = homes.map(({ unit, lease }) => {
    const owes = sum(late.filter((p) => p.leaseId === lease?.id));
    const broken = data.tickets.filter((t) => t.unitId === unit.id && t.status !== "done").length;
    const tags: [Tone, string][] = [
      ...(owes ? [["bad", `Owes ${money(owes)}`]] as [Tone, string][] : []),
      ...(!lease ? [["warn", "Empty"]] as [Tone, string][] : []),
      ...(broken ? [["warn", broken === 1 ? "1 repair" : `${broken} repairs`]] as [Tone, string][] : []),
    ];
    return { unit, tags: tags.length ? tags : [["good", "All fine"]] as [Tone, string][], who: !lease ? (unit.listed ? "Advertised for rent" : "Not advertised") : leaseStart(lease) > day ? `${lease.tenant} moves in ${showDate(leaseStart(lease))}` : lease.tenant, weight: owes ? 0 : !lease ? 1 : broken ? 2 : 3 };
  }).sort((a, b) => a.weight - b.weight);

  const tips: { text: string; note: string; act: string; to: string }[] = [
    ...leases.map((l) => ({ l, ...renewalOutlook(data, l) })).filter((o) => o.score < 45).slice(0, 3).map(({ l, reasons }) => ({ text: `${l.tenant} may leave ${homeOf(l.unitId)}`, note: `${list(reasons).replace(/^./, (c) => c.toUpperCase())}. This is only a guess.`, act: "Write to them", to: "/messages" })),
    ...recurring(data).slice(0, 2).map((r) => ({ text: `${homeOf(r.unitId)} keeps needing ${r.category} repairs`, note: `${r.count} in a year, for ${money(r.cost)} so far. One full check may cost less.`, act: "See repairs", to: "/maintenance" })),
    ...empty.filter((h) => !h.unit.listed).slice(0, 2).map(({ unit }) => ({ text: `${unit.name} is empty and nobody can see it`, note: "Advertise it on the home page to find a tenant.", act: "Advertise it", to: "/units" })),
  ];

  return (
    <>
      <PageHead title={jobs.length ? `${jobs.length} ${jobs.length === 1 ? "thing" : "things"} to do` : "Nothing to do right now"}>
        {data.units.length > 0 && <>You look after {data.units.length} {data.units.length === 1 ? "home" : "homes"}. {empty.length ? `${list(empty.map((h) => h.unit.name))} ${empty.length === 1 ? "is" : "are"} empty.` : "All of them have tenants."}</>}
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Section title="Start here">
            <Rows>
              {(all ? jobs : jobs.slice(0, FIRST)).map((j) => (
                <li key={j.text + j.note} className="border-b border-border last:border-b-0">
                  <Link to={j.to} className="group grid grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 py-4 sm:items-center sm:grid-cols-[2.75rem_minmax(0,1fr)_auto]">
                    <span className={`grid h-11 w-11 place-items-center rounded-xl ${TONES[j.tone]}`}><j.icon className="h-6 w-6" strokeWidth={1.75} aria-hidden /></span>
                    <span><span className="block text-lg font-semibold leading-snug">{j.text}</span><span className="block text-muted-foreground">{j.note}</span></span>
                    <span className="col-start-2 flex min-h-11 items-center justify-self-start rounded-lg border border-input bg-card px-4 font-semibold group-hover:bg-secondary group-hover:text-secondary-foreground sm:col-start-3">{j.act}</span>
                  </Link>
                </li>
              ))}
              {!jobs.length && <Row className="text-lg">You're up to date. New repairs, messages and late rent will show here.</Row>}
            </Rows>
            {jobs.length > FIRST && <Button variant="outline" size="lg" className="mt-4 px-5" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${jobs.length}`}</Button>}
          </Section>

          <div className="space-y-12">
            {asked > 0 && (
              <Section title={`Rent for ${showMonth(monthOf(day)).split(" ")[0]}`}>
                <div className="rounded-3xl bg-card p-6">
                  <p className="text-lg"><span className="font-display text-5xl leading-none tabular-nums">{money(came)}</span> of {money(asked)} is in</p>
                  <div role="img" aria-label={`${Math.round((came / asked) * 100)}% of the rent is in`} className="mt-4 h-5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[#15803d]" style={{ width: `${(came / asked) * 100}%` }} /></div>
                  <p className="mt-4">{waiting.length ? <>Still to pay: {list(waiting.map((p) => `${tenantOf(p.leaseId)}, ${money(p.amount)}`))}.</> : "Everyone has paid."}</p>
                  <Button asChild size="lg" variant="secondary" className="mt-4 px-5"><Link to="/payments">See who paid</Link></Button>
                </div>
              </Section>
            )}
            <Section title="I want to">
              <ul className="grid grid-cols-2 gap-3">
                {QUICK.map(([label, Icon, to, state]) => <li key={label}><Link to={to} state={state} className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-2xl bg-card p-4 text-lg font-semibold leading-tight hover:bg-secondary hover:text-secondary-foreground"><Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />{label}</Link></li>)}
              </ul>
            </Section>
          </div>
        </div>

        {homes.length > 0 && (
          <Section title="Your homes" action={<Button asChild variant="outline" className="h-11"><Link to="/units"><KeyRound /> Homes and tenants</Link></Button>}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {states.slice(0, 12).map(({ unit, tags, who }) => (
                <li key={unit.id} className="flex items-center justify-between gap-3 rounded-2xl bg-card p-4 sm:block">
                  <div>
                    <h3 className="text-lg font-semibold leading-tight">{unit.name}</h3>
                    <p className="text-muted-foreground sm:mb-3">{who}</p>
                  </div>
                  <p className="flex flex-wrap gap-1.5 max-sm:shrink-0 max-sm:flex-col max-sm:items-end">{tags.map(([tone, word]) => <Tag key={word} tone={tone}>{word}</Tag>)}</p>
                </li>
              ))}
            </ul>
            {states.length > 12 && <p className="mt-4">And {states.length - 12} more, all under Homes and tenants.</p>}
          </Section>
        )}

        <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
          <Section title={`Your money in ${showMonth(now.month).split(" ")[0]}`}>
            <div className="rounded-3xl bg-card p-6">
              <dl className="text-lg">
                {([["Rent that came in", now.collected], ["Costs and repairs", -now.expenses], ["Left over", now.noi]] as const).map(([label, amount], n) => (
                  <div key={label} className={`flex items-baseline justify-between gap-4 py-2.5 ${n === 2 ? "border-t-2 border-foreground font-semibold" : ""}`}><dt>{label}</dt><dd className={`tabular-nums ${n === 2 ? "font-display text-4xl leading-none" : ""}`}>{amount < 0 ? `− ${money(-amount)}` : money(amount)}</dd></div>
                ))}
              </dl>
            </div>
            <details className="mt-4">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">See the last six months</summary>
              <div className="mt-2"><MoneyChart months={months} /></div>
            </details>
          </Section>
          {tips.length > 0 && (
            <Section title="Good to know">
              <Rows>
                {tips.map((t) => (
                  <Row key={t.text} className="sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div><p className="text-lg font-semibold leading-snug">{t.text}</p><p className="text-muted-foreground">{t.note}</p></div>
                    <Button asChild variant="outline" className="h-11 justify-self-start"><Link to={t.to}>{t.act}</Link></Button>
                  </Row>
                ))}
              </Rows>
            </Section>
          )}
        </div>
      </div>
    </>
  );
};

export default Overview;
