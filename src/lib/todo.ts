import { sumOf } from "@/lib/commission";
import { addDays, addMonths, daysBetween, monthOf, showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { checkSensor, isOverdue, leaseEnd, leaseStart, rentOn, unanswered, type Lease, type Portfolio } from "@/lib/property";
import { cash, total } from "@/lib/sales";
import { TRADES, waitsForUs } from "@/lib/trades";
import { stageOf } from "@/lib/works";

export type JobKind = "rent" | "repair" | "message" | "tenant" | "money" | "build" | "provider";
/** What the filters on the dashboard are called */
export const KINDS: Record<JobKind, string> = { rent: "Rent", repair: "Repairs", message: "Messages", tenant: "Tenants", money: "Money", build: "Building", provider: "Providers" };

/** Something waiting for the property owner. `rank` 0 comes first. */
export interface Job {
  rank: 0 | 1 | 2 | 3;
  kind: JobKind;
  /** Which picture goes with it */
  icon: "rent" | "repair" | "message" | "account" | "pay" | "meter" | "offer" | "applicant" | "company" | "lease" | "commission" | "build" | "provider";
  tone: "bad" | "warn" | "neutral";
  text: string;
  note: string;
  act: string;
  to: string;
  /** Words to look for on the page it opens */
  find?: string;
}

export const nameOfHome = (data: Portfolio, id: string) => data.units.find((u) => u.id === id)?.name ?? "Removed home";
/** To find a home on the Homes page: two homes can have the same name, but never the same code */
export const codeOfHome = (data: Portfolio, id: string) => data.units.find((u) => u.id === id)?.code;
export const nameOfTenant = (data: Portfolio, leaseId: string) => data.leases.find((l) => l.id === leaseId)?.tenant ?? "A former tenant";

/** Everything that needs doing, most urgent first */
export const todoOf = (data: Portfolio, staff: boolean, day = today()): Job[] => {
  const homeOf = (id: string) => nameOfHome(data, id);
  const codeOf = (id: string) => codeOfHome(data, id);
  const current = data.leases.filter((l) => leaseEnd(l) >= day);
  return [
    ...data.payments.filter((p) => isOverdue(p)).map((p): Job => {
      const who = nameOfTenant(data, p.leaseId);
      return { rank: 0, kind: "rent", icon: "rent", tone: "bad", text: `${who} owes ${money(p.amount)} rent`, note: p.reportedOn ? `They say they paid on ${showDate(p.reportedOn)}. Check your bank.` : `It was due on ${showDate(p.due)}, ${daysBetween(p.due, day)} days ago.`, act: p.reportedOn ? "Check it" : "Ask for it", to: "/payments", find: who };
    }),
    ...data.tickets.filter((t) => t.status === "new").map((t): Job => ({ rank: t.priority === "urgent" ? 0 : t.priority === "high" ? 1 : 2, kind: "repair", icon: "repair", tone: t.priority === "urgent" ? "bad" : "warn", text: t.title, note: `Repair at ${homeOf(t.unitId)}, reported on ${showDate(t.created)}.`, act: "Book a repair", to: "/maintenance", find: t.title })),
    ...unanswered(data).map((l): Job => ({ rank: 1, kind: "message", icon: "message", tone: "warn", text: `${l.tenant} is waiting for a reply`, note: `They live at ${homeOf(l.unitId)}.`, act: "Reply", to: "/messages", find: l.tenant })),
    ...data.entries.filter((e) => e.status === "reported" || e.status === "approved").map((e): Job => {
      const client = data.accounts.find((a) => a.id === e.accountId)?.client ?? "A client";
      return e.status === "reported"
        ? { rank: 1, kind: "money", icon: "account", tone: "warn", text: `${client} says they sent ${money(total(e))}`, note: "Check that it reached the trust account.", act: "Check it", to: "/funds", find: client }
        : { rank: 1, kind: "money", icon: "pay", tone: "warn", text: `${client} said yes to spending ${money(total(e))}`, note: `Pay for ${e.label.toLowerCase()}, from their money.`, act: "Pay it", to: "/funds", find: client };
    }),
    ...data.milestones.flatMap((m): Job[] => {
      const s = stageOf(m, data, day);
      const client = data.accounts.find((a) => a.id === m.accountId)?.client ?? "A client";
      const job = (rank: Job["rank"], tone: Job["tone"], text: string, note: string, act: string): Job[] => [{ rank, kind: "build", icon: "build", tone, text, note, act, to: "/builds", find: client }];
      if (s.booked && s.booked.day <= day) return job(1, "warn", `${m.name} was inspected for ${client}`, `By ${s.booked.inspector}, booked for ${showDate(s.booked.day)}.`, "Write the result");
      if (s.objection?.status === "mediation") return s.booked ? [] : job(1, "warn", `${client} asked for a mediator`, `About ${m.name.toLowerCase()}. Its money is on hold.`, "Look");
      if (s.objection) return s.booked || s.lookedAgain ? [] : job(0, "bad", `${client} objects to an inspection`, `Of ${m.name.toLowerCase()}. Its money is on hold.`, "Send someone else");
      if (s.state === "ready") return job(1, "warn", `${m.name} is ready to inspect`, `The builder finished it for ${client}.`, "Book an inspection");
      if (s.state === "passed") return job(2, "neutral", `${m.name} has passed its inspection`, `You can ask ${client} for the money.`, "Ask for it");
      return s.late && s.state !== "proposed" ? job(1, "warn", `${m.name} is late`, `It should have been finished for ${client} on ${showDate(m.due)}.`, "Look") : [];
    }),
    ...data.sensors.filter((s) => checkSensor(s).alert).map((s): Job => ({ rank: 1, kind: "repair", icon: "meter", tone: "warn", text: `Check the ${s.device.toLowerCase()} at ${homeOf(s.unitId)}`, note: "Its readings have been unusual for three days.", act: "Look", to: "/maintenance", find: s.device })),
    ...data.purchases.filter((p) => p.status === "new").map((p): Job => ({ rank: 2, kind: "money", icon: "offer", tone: "warn", text: `${p.name} offers ${money(p.amount)}`, note: `To buy ${data.sales.find((s) => s.id === p.saleId)?.name ?? "a property"}.`, act: "Answer", to: "/sales", find: p.name })),
    ...data.applications.filter((a) => a.status === "new").map((a): Job => ({ rank: 2, kind: "tenant", icon: "applicant", tone: "neutral", text: `${a.name} wants to rent ${homeOf(a.unitId)}`, note: `Applied on ${showDate(a.created)}.`, act: "Decide", to: "/applications", find: a.name })),
    ...data.jobs.filter((j) => j.status === "new").map((j): Job => ({ rank: 2, kind: "money", icon: "company", tone: "neutral", text: `${j.name} asked for a company`, note: j.need, act: "Help them", to: "/commission", find: j.name })),
    ...data.trades.filter((t) => t.sent || waitsForUs(t)).map((t): Job => (waitsForUs(t)
      ? { rank: 1, kind: "provider", icon: "provider", tone: "warn", text: `${t.name} wrote to you`, note: t.notes.at(-1)!.body, act: "Answer", to: `/portfolios/${t.id}` }
      : { rank: 2, kind: "provider", icon: "provider", tone: "neutral", text: `${t.name} sent a portfolio`, note: `${TRADES[t.trade].label} in ${t.town}. Read it, then put it on the website.`, act: "Read it", to: `/portfolios/${t.id}` })),
    ...data.accounts.filter((a) => a.status === "requested").map((a): Job => ({ rank: 2, kind: "money", icon: "account", tone: "neutral", text: `${a.client} asked for a client account`, note: a.title, act: "Open it", to: "/funds", find: a.client })),
    ...current.filter((l) => leaseEnd(l) <= addDays(day, 90) && l.offer?.status !== "sent" && !data.leases.some((o) => o.unitId === l.unitId && leaseStart(o) > leaseEnd(l))).map((l): Job => ({ rank: daysBetween(day, leaseEnd(l)) < 40 ? 2 : 3, kind: "tenant", icon: "lease", tone: "neutral", text: `${l.tenant}'s lease ends on ${showDate(leaseEnd(l))}`, note: `Ask if they want to stay at ${homeOf(l.unitId)}.`, act: "Offer to renew", to: "/units", find: codeOf(l.unitId) })),
    ...(staff && sumOf(data.commissions, "due") > 0 ? [{ rank: 3, kind: "money", icon: "commission", tone: "neutral", text: `${cash(sumOf(data.commissions, "due"))} commission to collect`, note: "From sales, rent and companies.", act: "See who owes it", to: "/commission" } satisfies Job] : []),
  ].sort((a, b) => a.rank - b.rank);
};

/** Rent falls due on the first of the month */
export const nextRent = (data: Portfolio, day = today()) => {
  const on = `${monthOf(addMonths(`${monthOf(day)}-01`, 1))}-01`;
  const paying = data.leases.filter((l: Lease) => leaseStart(l) <= on && leaseEnd(l) >= on);
  return { on, days: daysBetween(day, on), amount: paying.reduce((s, l) => s + rentOn(l, on), 0), tenants: paying.length };
};

/** Dates in the next three months, soonest first */
export const comingUp = (data: Portfolio, day = today()) => {
  const until = addDays(day, 92);
  const rent = nextRent(data, day);
  return [
    ...(rent.tenants ? [{ on: rent.on, text: `${money(rent.amount)} rent is due`, note: `From ${rent.tenants} ${rent.tenants === 1 ? "tenant" : "tenants"}`, to: "/payments", find: undefined as string | undefined }] : []),
    ...data.tickets.filter((t) => t.status === "scheduled" && t.visit && t.visit >= day).map((t) => ({ on: t.visit!, text: t.title, note: `${t.vendor || "Repair"} at ${nameOfHome(data, t.unitId)}`, to: "/maintenance", find: t.title })),
    ...data.leases.filter((l) => leaseEnd(l) >= day && leaseEnd(l) <= until).map((l) => ({ on: leaseEnd(l), text: `${l.tenant}'s lease ends`, note: nameOfHome(data, l.unitId), to: "/units", find: codeOfHome(data, l.unitId) })),
    ...data.leases.filter((l) => leaseStart(l) > day && leaseStart(l) <= until).map((l) => ({ on: leaseStart(l), text: `${l.tenant} moves in`, note: nameOfHome(data, l.unitId), to: "/units", find: codeOfHome(data, l.unitId) })),
  ].sort((a, b) => a.on.localeCompare(b.on));
};
