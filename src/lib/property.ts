import { addDays, addMonths, daysBetween, monthOf, showDate, today as now } from "@/lib/dates";
import type { Commission, Job, Partner, Rate } from "@/lib/commission";
import { money } from "@/lib/plan";
import type { Invite } from "@/lib/invites";
import type { Post } from "@/lib/posts";
import type { ClientAccount, Entry, Purchase, Sale } from "@/lib/sales";
import type { Trade } from "@/lib/trades";
import type { Builder, Inspection, Milestone, Objection, SiteUpdate } from "@/lib/works";

/** "open" is a living area with the kitchen along one wall */
export type RoomKind = "open" | "living" | "kitchen" | "bedroom" | "bathroom";
/** Sizes in feet */
export interface Room { w: number; d: number; h: number; kind?: RoomKind }
/** The main room, with the home's other rooms once the owner has measured them */
export interface HomeRooms extends Room { more?: { kind: RoomKind; w: number; d: number }[] }

export interface Unit {
  id: string;
  /** Unlike the name, no other property has it, such as MSA-4K7P. It only says which property is meant: it never lets anyone in. */
  code: string;
  name: string;
  address: string;
  beds: number;
  baths: number;
  sqft: number;
  /** Asking rent per month; also used as the market rent when comparing leases */
  rent: number;
  room: HomeRooms;
  /** Shown to the public while it has no lease */
  listed?: boolean;
}

export interface Term { start: string; end: string; rent: number }
export interface Offer { rent: number; months: number; sent: string; status: "sent" | "declined" }

export interface Lease {
  id: string;
  unitId: string;
  tenant: string;
  /** How the owner reaches them; either can be empty. Once they join, the email of the account they joined with. */
  email: string;
  phone?: string;
  /** The day they joined with an invitation. Until then they see nothing here. */
  joined?: string | null;
  /** Oldest first. A renewal adds a term, so past rent stays correct. */
  terms: Term[];
  offer: Offer | null;
}

export interface Payment {
  id: string;
  leaseId: string;
  due: string;
  amount: number;
  paidOn: string | null;
  remindedOn: string | null;
  /** The tenant says they paid. Only paidOn counts as received. */
  reportedOn?: string | null;
}

export type Priority = "urgent" | "high" | "normal";
export type Category = "plumbing" | "electrical" | "heating" | "appliance" | "general";
export interface Photo { src: string; pin: { x: number; y: number } | null }

export interface Ticket {
  id: string;
  unitId: string;
  title: string;
  category: Category;
  priority: Priority;
  status: "new" | "scheduled" | "done";
  source: "tenant" | "manager" | "sensor";
  created: string;
  vendor: string;
  visit: string | null;
  closed: string | null;
  cost: number;
  photo: Photo | null;
}

export const ONBOARDING = [
  ["background", "Background check cleared"],
  ["insurance", "References checked"],
  ["deposit", "Deposit received"],
  ["keys", "Keys or access code issued"],
] as const;
export type Step = (typeof ONBOARDING)[number][0];

export interface Application {
  id: string;
  unitId: string;
  name: string;
  email: string;
  income: number;
  credit: number;
  /** Late rent payments in the last 12 months */
  late: number;
  created: string;
  status: "new" | "approved" | "declined" | "moved-in";
  done: Step[];
  signature: { name: string; on: string } | null;
}

export interface Sensor {
  id: string;
  unitId: string;
  device: string;
  metric: string;
  suffix: string;
  category: Category;
  /** Daily readings, oldest first */
  readings: number[];
}

export interface Expense { id: string; date: string; label: string; amount: number }

/** The owner's own messages are saved as "manager", as they always were */
export interface Message { id: string; leaseId: string; sender: "manager" | "tenant"; body: string; sent: string }

export interface Portfolio {
  units: Unit[];
  leases: Lease[];
  invites: Invite[];
  payments: Payment[];
  tickets: Ticket[];
  applications: Application[];
  sensors: Sensor[];
  expenses: Expense[];
  messages: Message[];
  sales: Sale[];
  purchases: Purchase[];
  accounts: ClientAccount[];
  entries: Entry[];
  posts: Post[];
  rates: Rate[];
  partners: Partner[];
  jobs: Job[];
  commissions: Commission[];
  milestones: Milestone[];
  inspections: Inspection[];
  objections: Objection[];
  updates: SiteUpdate[];
  builders: Builder[];
  trades: Trade[];
}

export const newId = (prefix: string) => `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

/* ---------- Leases and rent ---------- */

export const leaseStart = (l: Lease) => l.terms[0].start;
export const leaseEnd = (l: Lease) => l.terms[l.terms.length - 1].end;
export const rentOn = (l: Lease, day: string) =>
  (l.terms.find((t) => day >= t.start && day <= t.end) ?? l.terms[l.terms.length - 1]).rent;

/** Current lease, or the next one if it hasn't started yet */
export const leaseFor = (p: Portfolio, unitId: string, day = now()) =>
  p.leases.filter((l) => l.unitId === unitId && leaseEnd(l) >= day).sort((a, b) => (leaseStart(a) < leaseStart(b) ? -1 : 1))[0];

export const isOccupied = (p: Portfolio, unitId: string, day = now()) => {
  const l = leaseFor(p, unitId, day);
  return !!l && leaseStart(l) <= day;
};

export const isOverdue = (pay: Payment, day = now()) => !pay.paidOn && pay.due < day;
const wasLate = (pay: Payment, day: string) => (pay.paidOn ? pay.paidOn > addDays(pay.due, 3) : isOverdue(pay, day));

/** Conversations where the tenant wrote last */
export const unanswered = (p: Portfolio) =>
  p.leases.filter((l) => threadOf(p, l.id).at(-1)?.sender === "tenant");
export const threadOf = (p: Portfolio, leaseId: string) =>
  p.messages.filter((m) => m.leaseId === leaseId).sort((a, b) => Date.parse(a.sent) - Date.parse(b.sent));

/** Adds any missing rent charges for the last six months, up to and including this month */
export const withRent = (p: Portfolio, day = now()): Portfolio => {
  const have = new Set(p.payments.map((x) => x.id));
  const first = `${monthOf(addMonths(day, -5))}-01`;
  const added: Payment[] = [];
  for (const l of p.leases) {
    for (let m = first; m <= day; m = addMonths(m, 1)) {
      const due = monthOf(leaseStart(l)) === monthOf(m) ? leaseStart(l) : m;
      const id = `${l.id}-${monthOf(m)}`;
      if (due < leaseStart(l) || due > leaseEnd(l) || due > day || have.has(id)) continue;
      added.push({ id, leaseId: l.id, due, amount: rentOn(l, due), paidOn: null, remindedOn: null, reportedOn: null });
    }
  }
  return added.length ? { ...p, payments: [...p.payments, ...added] } : p;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Points-based renewal estimate. Every point comes with its reason. */
export const renewalOutlook = (p: Portfolio, l: Lease, day = now()) => {
  const unit = p.units.find((u) => u.id === l.unitId);
  const reasons: string[] = [];
  let score = 70;
  const late = lateCount(p, l, day);
  if (late) { score -= late * 10; reasons.push(`${late} late ${late === 1 ? "payment" : "payments"} in six months`); }
  const open = p.tickets.filter((t) => t.unitId === l.unitId && t.status !== "done").length;
  if (open) { score -= Math.min(24, open * 8); reasons.push(`${open} open ${open === 1 ? "repair" : "repairs"}`); }
  const rent = rentOn(l, day);
  if (unit && rent > unit.rent) { score -= 15; reasons.push("pays more than similar homes"); }
  if (unit && rent < unit.rent) { score += 10; reasons.push("pays less than similar homes"); }
  if (daysBetween(leaseStart(l), day) >= 730) { score += 10; reasons.push("tenant for two years or more"); }
  score = clamp(score, 5, 95);
  return { score, reasons, label: score >= 65 ? "Likely to stay" : score >= 45 ? "May stay or leave" : "May leave" };
};

export const lateCount = (p: Portfolio, l: Lease, day = now()) => {
  const from = addMonths(day, -6);
  return p.payments.filter((x) => x.leaseId === l.id && x.due > from && wasLate(x, day)).length;
};

/** Moves rent towards market, by no more than 5%; never above market unless rent is already there */
export const suggestedRent = (p: Portfolio, l: Lease) => {
  const current = l.terms[l.terms.length - 1].rent;
  const market = p.units.find((u) => u.id === l.unitId)?.rent ?? current;
  return Math.round(clamp(market, current * 0.95, current * 1.05) / 5) * 5;
};

export const acceptOffer = (l: Lease): Lease => {
  if (!l.offer || l.offer.status !== "sent") return l;
  const start = addDays(leaseEnd(l), 1);
  return { ...l, offer: null, terms: [...l.terms, { start, end: addDays(addMonths(start, l.offer.months), -1), rent: l.offer.rent }] };
};

/* ---------- Applications ---------- */

/** Scores money factors only. Nothing about who the applicant is goes in, and a person always decides. */
export const screen = (a: Application, rent: number) => {
  const ratio = rent > 0 ? a.income / rent : 0;
  const factors = [
    { label: `Income is ${ratio.toFixed(1)} times the rent`, points: Math.round(40 * clamp((ratio - 1.5) / 1.5, 0, 1)), max: 40 },
    { label: `Credit score ${a.credit}`, points: Math.round(35 * clamp((a.credit - 550) / 190, 0, 1)), max: 35 },
    { label: a.late ? `${a.late} late rent ${a.late === 1 ? "payment" : "payments"} in 12 months` : "No late rent in 12 months", points: Math.max(0, 25 - a.late * 8), max: 25 },
  ];
  const score = factors.reduce((s, f) => s + f.points, 0);
  return { score, factors, label: score >= 75 ? "Meets the criteria" : score >= 55 ? "Needs a closer look" : "Below the criteria" };
};

/* ---------- Maintenance ---------- */

const CATEGORY_WORDS: [Category, RegExp][] = [
  ["appliance", /\b(fridge|refrigerator|freezer|oven|stove|dishwasher|washer|dryer|microwave)\b/i],
  ["electrical", /\b(electric\w*|outlets?|sockets?|lights?|sparks?|sparking|wiring|breaker|power|zesa|inverter|solar|globes?|plugs?)\b/i],
  ["heating", /\b(geysers?|heat\w*|boiler|hvac|furnace|thermostat|radiator|air con\w*|a\/?c|cooling)\b/i],
  ["plumbing", /\b(leak\w*|pipes?|taps?|faucets?|toilet|drain\w*|sink|shower|water|flood\w*|sewage|borehole)\b/i],
];
const URGENT = /\b(gas|fire|smoke|smoking|sparks?|sparking|flood\w*|burst|sewage|carbon monoxide|no (heat\w*|power|electricity|zesa|water)|locked out)\b/i;
const HIGH = /\b(leak\w*|broken lock|won'?t lock|no hot water|not cooling|not heating|mou?ld|overflow\w*|toilet|exposed)\b/i;

export const triage = (text: string): { category: Category; priority: Priority } => ({
  category: CATEGORY_WORDS.find(([, re]) => re.test(text))?.[0] ?? "general",
  priority: URGENT.test(text) ? "urgent" : HIGH.test(text) ? "high" : "normal",
});

/** Compares the last three readings with the ones before them */
export const checkSensor = (s: Sensor) => {
  const base = s.readings.slice(0, -3);
  const recent = s.readings.slice(-3);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const usual = mean(base);
  const latest = mean(recent);
  const sd = Math.sqrt(mean(base.map((v) => (v - usual) ** 2)));
  // The floor stops a very steady device from raising an alert over a tiny change
  const limit = Math.max(3 * sd, Math.abs(usual) * 0.1);
  return { usual, latest, alert: Math.abs(latest - usual) > limit };
};

/** Same kind of repair in the same unit twice or more within a year */
export const recurring = (p: Portfolio, day = now()) => {
  const from = addMonths(day, -12);
  const groups = new Map<string, Ticket[]>();
  for (const t of p.tickets) {
    if (t.created < from || t.category === "general") continue;
    const key = `${t.unitId}|${t.category}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => ({
    unitId: g[0].unitId, category: g[0].category, count: g.length, cost: g.reduce((s, t) => s + t.cost, 0),
  })).sort((a, b) => b.count - a.count);
};

/* ---------- Reporting ---------- */

export const byMonth = (p: Portfolio, months = 6, day = now()) =>
  Array.from({ length: months }, (_, i) => {
    const month = monthOf(addMonths(day, i - months + 1));
    const collected = p.payments.filter((x) => x.paidOn && monthOf(x.paidOn) === month).reduce((s, x) => s + x.amount, 0);
    const repairs = p.tickets.filter((t) => t.closed && monthOf(t.closed) === month).reduce((s, t) => s + t.cost, 0);
    const other = p.expenses.filter((e) => monthOf(e.date) === month).reduce((s, e) => s + e.amount, 0);
    return { month, collected, expenses: repairs + other, noi: collected - repairs - other };
  });

export const csv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((v) => {
    // A leading = + - @ in text would run as a formula in a spreadsheet
    const text = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(",")).join("\r\n");

/* ---------- Tenant assistant ---------- */

export type AssistantAction = "pay" | "report" | "renew";
export interface Reply { text: string; action?: AssistantAction }

/** Keyword assistant. It answers only from the tenant's own records. */
export const answer = (message: string, p: Portfolio, l: Lease, day = now()): Reply => {
  const m = message.toLowerCase();
  const { priority, category } = triage(message);
  const owed = p.payments.filter((x) => x.leaseId === l.id && !x.paidOn && !x.reportedOn);
  const open = p.tickets.filter((t) => t.unitId === l.unitId && t.status !== "done");

  if (priority === "urgent") {
    return { text: "This sounds urgent. If anyone is in danger, or you smell gas or see fire, leave and call 999 first, or 112 from a cell phone. Then report it here and it goes to the top of the list.", action: "report" };
  }
  if (/\b(status|update|when|visit|progress|coming)\b/.test(m) && /\b(repairs?|maintenance|tickets?|requests?|plumber|electrician|visit|fix\w*)\b/.test(m)) {
    if (!open.length) return { text: "You have no open repairs." };
    return { text: open.map((t) => `${t.title}: ${t.status === "scheduled" && t.visit ? `${t.vendor} is booked for ${showDate(t.visit)}` : "received, not booked yet"}.`).join(" ") };
  }
  if (/\b(renew\w*|extend|lease|move out|moving out|contract)\b/.test(m)) {
    const end = `Your lease ends on ${showDate(leaseEnd(l))}.`;
    return l.offer?.status === "sent"
      ? { text: `${end} You have a renewal offer: ${money(l.offer.rent)} a month for ${l.offer.months} months.`, action: "renew" }
      : { text: `${end} There is no renewal offer waiting.` };
  }
  if (category !== "general" || priority === "high" || /\b(broken|broke|repair|fix|report|issue|problem|damaged?|not working|maintenance)\b/.test(m)) {
    return { text: `I can report that as a ${priority === "high" ? "high-priority " : ""}${category === "general" ? "" : `${category} `}repair.`, action: "report" };
  }
  if (/\b(rent|pay\w*|owe|balance|due)\b/.test(m)) {
    if (!owed.length) return { text: `You're paid up. Rent is ${money(rentOn(l, day))} a month, due on the 1st.` };
    return { text: `You owe ${money(owed.reduce((s, x) => s + x.amount, 0))}, due ${showDate(owed.map((x) => x.due).sort()[0])}.`, action: "pay" };
  }
  if (/\b(manager|owner|landlord|landlady|human|person|message|contact)\b/.test(m)) return { text: "Open Messages to write to the property owner." };
  if (/^(hi|hello|hey|thanks|thank you)\b/.test(m)) return { text: "Hello. Ask me about rent, repairs or your lease." };
  return { text: "I can help with rent, repairs and your lease. For anything else, write to the property owner under Messages." };
};

/* ---------- Saved data ---------- */

export const isPortfolio = (v: unknown): v is Portfolio => {
  const p = v as Portfolio;
  const lists: (keyof Portfolio)[] = ["units", "leases", "invites", "payments", "tickets", "applications", "sensors", "expenses", "messages", "sales", "purchases", "accounts", "entries", "posts", "rates", "partners", "jobs", "commissions", "milestones", "inspections", "objections", "updates", "builders", "trades"];
  return !!p && typeof p === "object" && lists.every((k) => Array.isArray(p[k]) && (p[k] as unknown[]).every((x) => !!x && typeof x === "object")) &&
    p.units.every((u) => typeof u.id === "string" && typeof u.code === "string" && typeof u.rent === "number" && !!u.room) &&
    p.leases.every((l) => Array.isArray(l.terms) && l.terms.length > 0) &&
    p.applications.every((a) => Array.isArray(a.done)) &&
    p.sales.every((s) => typeof s.price === "number" && !!s.checks) && p.purchases.every((x) => Array.isArray(x.done)) && p.entries.every((e) => typeof e.amount === "number") &&
    p.rates.every((r) => typeof r.percent === "number") && p.commissions.every((c) => typeof c.amount === "number") &&
    p.milestones.every((m) => typeof m.budget === "number") && [...p.inspections, ...p.updates].every((x) => Array.isArray(x.photos)) && p.builders.every((b) => Array.isArray(b.works) && !!b.checks) &&
    p.trades.every((t) => [t.skills, t.training, t.jobs, t.people, t.notes].every(Array.isArray) && !!t.checks) &&
    p.sensors.every((s) => Array.isArray(s.readings) && s.readings.length > 3);
};
