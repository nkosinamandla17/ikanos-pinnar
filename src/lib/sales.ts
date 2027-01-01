import { daysBetween, today as now } from "@/lib/dates";
import type { Photo } from "@/lib/property";

/* ---------- Homes and stands for sale ---------- */

export type SaleKind = "house" | "stand";
export type Tenure = "title" | "cession" | "sectional";
export const TENURES: Record<Tenure, string> = { title: "Title deed", cession: "Council cession", sectional: "Sectional title" };

export type CheckId = "owner" | "seller" | "council" | "rates" | "visit" | "services" | "plans";
interface CheckInfo { id: CheckId; label: string; how: string; only?: SaleKind }
export const CHECKS: CheckInfo[] = [
  { id: "owner", label: "Ownership record searched", how: "Deeds Registry search for a title deed, or the council's own record for a cession." },
  { id: "seller", label: "Seller matches the owner on record", how: "Seller's ID compared with the name on the ownership record." },
  { id: "council", label: "Council confirms the property", how: "The stand is in the council's records, its use is allowed, and no order is pending against it." },
  { id: "services", label: "Certificate of Compliance seen", how: "Council confirms the roads, water, sewer and drains are finished.", only: "stand" },
  { id: "plans", label: "Approved plans seen", how: "Council-approved plans for every building, and the occupation certificate.", only: "house" },
  { id: "rates", label: "Rates account checked", how: "Latest council statement seen, and any debt noted." },
  { id: "visit", label: "Site visited", how: "Boundary pegs compared with the survey diagram." },
];
export const checksFor = (kind: SaleKind) => CHECKS.filter((c) => !c.only || c.only === kind);

/** A day the check was done, and a private note on where the proof is */
export type Checks = Partial<Record<CheckId, { on: string; ref?: string }>>;

export interface Sale {
  id: string;
  kind: SaleKind;
  name: string;
  address: string;
  price: number;
  beds: number;
  baths: number;
  /** Building, in square metres. 0 for a stand. */
  area: number;
  /** Land, in square metres */
  land: number;
  tenure: Tenure;
  about: string;
  checks: Checks;
  status: "available" | "offer" | "sold";
  listed: boolean;
  /** Percent agreed with this seller, seen by staff only. Empty means the usual rate. */
  commission?: number | null;
}

/** Ownership can change after a check, so an old one no longer counts */
export const CHECK_DAYS = 90;
const isFresh = (on: string, day: string) => { const age = daysBetween(on, day); return age >= 0 && age <= CHECK_DAYS; };

export const verification = (s: Pick<Sale, "kind" | "checks">, day = now()) => {
  const list = checksFor(s.kind).map((c) => {
    const on = s.checks[c.id]?.on;
    return { ...c, on, state: !on ? "missing" as const : isFresh(on, day) ? "done" as const : "old" as const };
  });
  const done = list.filter((c) => c.state === "done");
  const verified = done.length === list.length;
  return { list, done: done.length, total: list.length, verified, since: verified ? done.map((c) => c.on!).sort()[0] : null };
};

/* ---------- Offers to buy ---------- */

export const BUY_STEPS = [
  ["agreement", "Agreement of sale signed"],
  ["paid", "Conveyancer confirms the money is in their trust account"],
  ["rates", "Council rates clearance issued"],
  ["tax", "Taxes settled with ZIMRA"],
  ["registered", "Ownership registered in the buyer's name"],
  ["keys", "Keys or stand handed over"],
] as const;
export type BuyStep = (typeof BUY_STEPS)[number][0];
export type Funding = "cash" | "mortgage" | "instalments";
export const FUNDING: Record<Funding, string> = { cash: "Cash or savings", mortgage: "Mortgage", instalments: "Instalments" };

export interface Purchase {
  id: string;
  saleId: string;
  name: string;
  email: string;
  phone: string;
  amount: number;
  funding: Funding;
  message: string;
  created: string;
  status: "new" | "accepted" | "declined";
  done: BuyStep[];
}

/* ---------- Money held for clients ---------- */

export type Purpose = "build" | "manage" | "transfer";
export const PURPOSES: Record<Purpose, string> = { build: "Build a house", manage: "Look after a property", transfer: "Change of ownership" };
/** Six each, as the database allows stages 0 to 5. Looking after a property has no end, so no stages. */
export const STAGES: Record<Purpose, readonly string[]> = {
  build: ["Papers and plans", "Foundation", "Walls", "Roof", "Finishes", "Handed over"],
  transfer: ["Collecting papers", "Transfer papers signed", "Rates clearance", "ZIMRA clearance", "Lodged for registration", "Registered to new owner"],
  manage: [],
};

export interface ClientAccount {
  id: string;
  client: string;
  email: string;
  country: string;
  purpose: Purpose;
  title: string;
  place: string;
  /** 0 when there isn't one */
  budget: number;
  /** Index into STAGES for this purpose */
  stage: number;
  status: "requested" | "open";
  created: string;
  /** Who builds it, from the list of builders */
  builder?: string | null;
  /** The house, as it is written in its link for the stand */
  house?: string;
}

/**
 * One line in a client's account.
 * Money in:  reported (client says they sent it), then confirmed (seen in the bank).
 * Money out: requested, then approved or declined by the client, then paid.
 */
export interface Entry {
  id: string;
  accountId: string;
  kind: "in" | "out";
  label: string;
  /** Supplier paid, or bank reference of a deposit */
  detail: string;
  amount: number;
  /** Our fee on money out, on top of the amount. The client approves both together. */
  fee?: number;
  date: string;
  status: "reported" | "confirmed" | "requested" | "approved" | "declined" | "paid";
  /** The day it was confirmed or paid */
  settled: string | null;
  photo: Photo | null;
  /** The finished stage it pays for. Empty for anything else, such as materials bought before the work. */
  milestoneId?: string | null;
}

/** What the client's balance changes by */
export const total = (e: Pick<Entry, "amount" | "fee">) => cents(e.amount + (e.fee ?? 0));
const cents = (n: number) => Math.round(n * 100) / 100;
export const funds = (entries: Entry[]) => {
  const sum = (status: Entry["status"]) => cents(entries.filter((e) => e.status === status).reduce((t, e) => t + total(e), 0));
  const [paidIn, paidOut, approved] = [sum("confirmed"), sum("paid"), sum("approved")];
  const held = cents(paidIn - paidOut);
  return { paidIn, paidOut, held, approved, free: cents(held - approved), asked: sum("requested"), reported: sum("reported") };
};

export const entriesOf = (entries: Entry[], accountId: string) =>
  entries.filter((e) => e.accountId === accountId).sort((a, b) => (b.settled ?? b.date).localeCompare(a.settled ?? a.date));

/** Cents matter in an account, so they show when there are any */
export const cash = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
