import { monthOf, showMonth, today } from "@/lib/dates";
import type { Portfolio } from "@/lib/property";
import { BUY_STEPS } from "@/lib/sales";

/** What earns the company a commission. The database does the same sums in supabase/commission.sql. */
export type Source = "sale" | "rent" | "service" | "account";
export const SOURCES: Record<Source, { label: string; note: string }> = {
  sale: { label: "Property sales", note: "Of the price, from the seller, when every step of the sale is done." },
  rent: { label: "Rent", note: "Of each rent payment, from the landlord, when it is recorded as paid." },
  service: { label: "Builders, suppliers and agents", note: "Of the agreed price, from the company, when a customer you sent hires it." },
  account: { label: "Client accounts", note: "Added to each payment you make for a client. They approve both together." },
};
export const SOURCE_IDS = Object.keys(SOURCES) as Source[];

export interface Rate { id: Source; percent: number }

/**
 * A company that has agreed in writing to pay commission. `id` is its id in data/providers.ts.
 * Never a lawyer: they may not share fees with anyone who isn't one (Statutory Instrument 37 of 2018, section 3(12) and (13)).
 */
export interface Partner { id: string; name: string; category: "builder" | "supplier" | "agent"; percent: number; since: string; active: boolean }

/** Someone who asked for a company through the site */
export interface Job {
  id: string;
  providerId: string;
  name: string;
  email: string;
  phone: string;
  place: string;
  need: string;
  created: string;
  status: "new" | "passed" | "hired" | "closed";
  /** Agreed with the company. Only once hired. */
  price: number | null;
}

/** One commission. The rate is fixed on the day it is earned. */
export interface Commission {
  id: string;
  source: Source;
  payer: string;
  detail: string;
  base: number;
  percent: number;
  amount: number;
  date: string;
  status: "due" | "received" | "waived";
  /** The day it was received */
  settled: string | null;
}

export const percentOf = (p: Portfolio, id: Source) => p.rates.find((r) => r.id === id)?.percent ?? 0;
/** A share of an amount, to the cent */
export const share = (amount: number, percent: number) => Math.round(amount * percent) / 100;
export const sumOf = (list: Commission[], status: Commission["status"]) => Math.round(list.reduce((t, c) => t + (c.status === status ? c.amount * 100 : 0), 0)) / 100;

/** Demo only: every commission the records give rise to. Live, the database adds each one as it happens. */
const earned = (p: Portfolio): Commission[] => {
  const line = (id: string, source: Source, payer: string, detail: string, base: number, percent: number, date = today(), amount = share(base, percent)): Commission =>
    ({ id: `${source}-${id}`, source, payer, detail, base, percent, amount, date, status: source === "account" ? "received" : "due", settled: source === "account" ? date : null });
  return [
    ...p.purchases.filter((x) => x.status === "accepted" && BUY_STEPS.every(([s]) => x.done.includes(s))).map((x) => {
      const sale = p.sales.find((s) => s.id === x.saleId);
      return line(x.id, "sale", "The seller", `Sale of ${sale?.name ?? "a removed property"}`, x.amount, sale?.commission ?? percentOf(p, "sale"));
    }),
    ...p.payments.filter((x) => x.paidOn).map((x) => {
      const unit = p.units.find((u) => u.id === p.leases.find((l) => l.id === x.leaseId)?.unitId);
      return line(x.id, "rent", "The landlord", `${unit?.name ?? "Removed home"}, rent for ${showMonth(monthOf(x.due))}`, x.amount, percentOf(p, "rent"), x.paidOn!);
    }),
    ...p.jobs.filter((x) => x.status === "hired" && x.price).flatMap((x) => {
      const partner = p.partners.find((c) => c.id === x.providerId);
      return partner ? line(x.id, "service", partner.name, `Work for ${x.name}, ${x.place}`, x.price!, partner.percent) : [];
    }),
    ...p.entries.filter((e) => e.status === "paid" && e.fee).map((e) => {
      const account = p.accounts.find((a) => a.id === e.accountId);
      return line(e.id, "account", account?.client ?? "A client", `${account?.title ?? "Account"}: ${e.label}`, e.amount, Math.round((e.fee! / e.amount) * 10000) / 100, e.settled!, e.fee);
    }),
  ].filter((c) => c.amount > 0);
};

/** Demo only: adds what has been earned, and takes back what was undone before it was received */
export const withCommissions = (p: Portfolio): Portfolio => {
  const now = earned(p);
  const valid = new Set(now.map((c) => c.id));
  const kept = p.commissions.filter((c) => valid.has(c.id) || c.status === "received");
  const have = new Set(kept.map((c) => c.id));
  const added = now.filter((c) => !have.has(c.id));
  return added.length || kept.length < p.commissions.length ? { ...p, commissions: [...added, ...kept] } : p;
};

/** Demo only: a history to start from, with everything before this month already received */
export const withHistory = (p: Portfolio, day = today()): Portfolio => {
  const all = withCommissions(p);
  return { ...all, commissions: all.commissions.map((c) => (monthOf(c.date) < monthOf(day) ? { ...c, status: "received", settled: c.settled ?? c.date } : c)) };
};
