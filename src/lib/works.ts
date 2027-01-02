import { addDays, daysBetween, iso, showDate, today } from "@/lib/dates";
import type { Portfolio } from "@/lib/property";
import type { ClientAccount, Entry } from "@/lib/sales";

/**
 * Building work for a client, stage by stage.
 * The client agrees to a stage, it is built, someone who isn't the builder inspects it, and only then can its money be asked for.
 * supabase/building.sql keeps the same rules in the database.
 */
export interface Milestone {
  id: string;
  accountId: string;
  /** Its place in the list */
  step: number;
  name: string;
  /** What has to be finished */
  deliverable: string;
  /** What has to be shown before its money is released */
  evidence: string;
  due: string;
  budget: number;
  /** The day the client agreed to exactly these terms. Changing them empties it. */
  agreed: string | null;
  /** The day the builder said it was finished. A failed inspection empties it. */
  ready: string | null;
}
const TERMS = ["name", "deliverable", "evidence", "due", "budget"] as const;
export type Terms = Pick<Milestone, (typeof TERMS)[number]>;
export const termsOf = (m: Milestone): Terms => ({ name: m.name, deliverable: m.deliverable, evidence: m.evidence, due: m.due, budget: m.budget });

export type Result = "pass" | "conditional" | "fail";
export const RESULTS: Record<Result, string> = { pass: "Passed", conditional: "Passed, with things to put right", fail: "Not passed" };
/** What is compared with the plan on the stand */
export const PARTS = { walls: "Walls", openings: "Doors and windows", levels: "Levels" } as const;
export type Part = keyof typeof PARTS;
export type Match = "yes" | "no" | "skipped";

export interface Inspection {
  id: string;
  milestoneId: string;
  /** Someone we chose and pay, never the builder */
  inspector: string;
  /** Profession and registration number */
  papers: string;
  /** The day it is booked for, or was done */
  day: string;
  /** Asked for by a client who objected. Done by a different person. */
  second: boolean;
  /** Empty while it is only booked */
  result: Result | null;
  recorded: string | null;
  compared: Partial<Record<Part, Match>>;
  measured: string;
  notes: string;
  photos: string[];
}

export interface Objection {
  id: string;
  milestoneId: string;
  /** The inspection the client doesn't agree with */
  inspectionId: string;
  reason: string;
  day: string;
  status: "open" | "mediation" | "settled";
  settled: string | null;
  outcome: string;
}

export interface Spot { lat: number; lng: number; /** Metres it can be out */ within: number }
/** One line in the site diary. It can't be changed afterwards. */
export interface SiteUpdate {
  id: string;
  accountId: string;
  at: string;
  note: string;
  workers: number;
  materials: string;
  /** Address of a video kept somewhere else, such as YouTube */
  video: string;
  photos: string[];
  spot: Spot | null;
}

/** Days a client has to object after an inspection */
export const OBJECT_DAYS = 7;

/* ---------- Checks on builders ---------- */

/** Something we check ourselves, and how */
export interface Check { id: string; label: string; how: string }
/** A day each check was done, and a private note on where the proof is */
export type Checks = Partial<Record<string, { on: string; ref?: string }>>;
export const BUILDER_CHECKS: Check[] = [
  { id: "identity", label: "Owner's ID seen", how: "The national ID or passport of the person who signs for the company." },
  { id: "company", label: "Company registration confirmed", how: "Its name and number looked up at the Companies and Intellectual Property Office of Zimbabwe." },
  { id: "references", label: "Past clients called", how: "At least two people whose houses they built, on numbers we found ourselves." },
  { id: "work", label: "Finished work visited", how: "We went to a building they finished and spoke to the person who lives there." },
  { id: "body", label: "Membership confirmed", how: "The Construction Industry Federation of Zimbabwe or the Zimbabwe Building Contractors Association told us they are a member." },
];
export interface Builder {
  /** The same id as in data/providers.ts when the company is listed there */
  id: string;
  name: string;
  town: string;
  about: string;
  phone: string;
  /** Finished buildings people can go and see */
  works: string[];
  checks: Checks;
  listed: boolean;
}
/** Memberships run for a year, so an older check has to be done again */
export const BUILDER_DAYS = 365;
export const checksOf = (kinds: Check[], checks: Checks, day = today()) => {
  const list = kinds.map((c) => {
    const on = checks[c.id]?.on;
    const age = on ? daysBetween(on, day) : -1;
    return { ...c, on, state: !on ? "missing" as const : age >= 0 && age <= BUILDER_DAYS ? "done" as const : "old" as const };
  });
  const done = list.filter((c) => c.state === "done").length;
  return { list, done, total: list.length, all: done === list.length };
};
export const builderChecks = (checks: Checks, day = today()) => checksOf(BUILDER_CHECKS, checks, day);

/* ---------- Where a stage stands ---------- */

/** Everything kept about building work. The whole portfolio has these lists, and so does a client's own part of it. */
export type Works = Pick<Portfolio, "milestones" | "inspections" | "objections" | "updates" | "entries">;

export type StageState = "proposed" | "building" | "ready" | "booked" | "fixing" | "objection" | "passed" | "asked" | "approved" | "paid";
export const STATES: Record<StageState, { client: string; staff: string; tone: "neutral" | "good" | "warn" | "bad" }> = {
  proposed: { client: "Needs your yes", staff: "Client hasn't agreed yet", tone: "warn" },
  building: { client: "Being built", staff: "Being built", tone: "neutral" },
  ready: { client: "Finished, waiting for inspection", staff: "Book an inspection", tone: "warn" },
  booked: { client: "Inspection booked", staff: "Inspection booked", tone: "neutral" },
  fixing: { client: "Didn't pass, being put right", staff: "Didn't pass, being put right", tone: "bad" },
  objection: { client: "On hold, you objected", staff: "On hold, client objected", tone: "bad" },
  passed: { client: "Passed inspection", staff: "Passed, ask for the money", tone: "good" },
  asked: { client: "Payment needs your yes", staff: "Waiting for client's yes to pay", tone: "warn" },
  approved: { client: "You approved the payment", staff: "Approved, not paid yet", tone: "neutral" },
  paid: { client: "Paid", staff: "Paid", tone: "good" },
};

export const localDay = (time: string) => iso(new Date(time));

export const stagesOf = (w: Pick<Works, "milestones">, accountId: string) => w.milestones.filter((m) => m.accountId === accountId).sort((a, b) => a.step - b.step || a.due.localeCompare(b.due));
/** Finished inspections, newest first */
const finished = (w: Works, id: string) => w.inspections.filter((i) => i.milestoneId === id && i.result).sort((a, b) => b.recorded!.localeCompare(a.recorded!));
export const cents = (n: number) => Math.round(n * 100) / 100;

export const stageOf = (m: Milestone, w: Works, day = today()) => {
  const past = finished(w, m.id);
  const latest = past[0] as Inspection | undefined;
  const booked = w.inspections.find((i) => i.milestoneId === m.id && !i.result);
  const objections = w.objections.filter((o) => o.milestoneId === m.id).sort((a, b) => b.day.localeCompare(a.day));
  const objection = objections.find((o) => o.status !== "settled");
  const asked = w.entries.filter((e) => e.milestoneId === m.id && e.status !== "declined");
  const has = (status: Entry["status"]) => asked.some((e) => e.status === status);
  /** What is left of the budget for this stage, after what was asked for */
  const left = cents(m.budget - asked.reduce((sum, e) => sum + e.amount, 0));
  const paid = cents(asked.filter((e) => e.status === "paid").reduce((sum, e) => sum + e.amount, 0));
  const passed = !!m.agreed && !!m.ready && !!latest && latest.result !== "fail";
  const state: StageState = !m.agreed ? "proposed" : !m.ready ? (latest?.result === "fail" ? "fixing" : "building") : objection ? "objection" : passed ? (has("requested") ? "asked" : has("approved") ? "approved" : paid > 0 ? "paid" : "passed") : booked ? "booked" : "ready";
  const until = latest && addDays(localDay(latest.recorded!), OBJECT_DAYS);
  return {
    state, latest, past, booked, objection, objections, left, paid,
    /** Its money may be asked for, approved and paid */
    open: passed && !objection,
    /** A stage that passed can't be changed any more */
    fixed: past.some((i) => i.result !== "fail"),
    late: !passed && m.due < day,
    /** Last day to object, while the client still can */
    objectUntil: passed && !objection && !latest.second && until! >= day && paid < m.budget && !objections.some((o) => o.inspectionId === latest.id) ? until! : null,
    /** The second look has been done, so the client can close the objection or take it to a mediator */
    lookedAgain: !!objection && !!latest?.second,
  };
};
export type Stage = ReturnType<typeof stageOf>;

/* ---------- Changes, for the demo. The database does the same in building.sql. ---------- */

const change = <T extends { id: string }>(list: T[], id: string, part: Partial<T>) => list.map((x) => (x.id === id ? { ...x, ...part } : x));

/** After any change: new terms or a new builder need the client's yes again, and a failed inspection sends the work back */
export const keepRules = (before: Portfolio, after: Portfolio, now = new Date().toISOString()): Portfolio => {
  if (before.milestones === after.milestones && before.inspections === after.inspections && before.accounts === after.accounts) return after;
  let { milestones, inspections, objections } = after;
  milestones = milestones.map((m) => {
    const old = before.milestones.find((o) => o.id === m.id);
    return old && TERMS.some((k) => old[k] !== m[k]) ? { ...m, agreed: null } : m;
  });
  for (const a of after.accounts) {
    const old = before.accounts.find((o) => o.id === a.id);
    if (old && (old.builder ?? null) !== (a.builder ?? null)) milestones = milestones.map((m) => (m.accountId === a.id && !stageOf(m, after).fixed ? { ...m, agreed: null } : m));
  }
  inspections = inspections.map((i) => {
    if (!i.result || before.inspections.find((o) => o.id === i.id)?.result !== null) return i;
    if (i.result === "fail") {
      milestones = change(milestones, i.milestoneId, { ready: null });
      objections = objections.map((o) => (o.milestoneId === i.milestoneId && o.status !== "settled" ? { ...o, status: "settled", settled: localDay(now), outcome: "The second inspection found work to put right." } : o));
    }
    return { ...i, recorded: now };
  });
  return { ...after, milestones, inspections, objections };
};

export const agreeTo = (p: Portfolio, id: string): Portfolio => ({ ...p, milestones: change(p.milestones, id, { agreed: today() }) });
export const withObjection = (p: Portfolio, id: string, milestoneId: string, reason: string): Portfolio => {
  const m = p.milestones.find((x) => x.id === milestoneId);
  const stage = m && stageOf(m, p);
  if (!stage?.objectUntil) return p;
  return { ...p, objections: [{ id, milestoneId, inspectionId: stage.latest!.id, reason, day: today(), status: "open", settled: null, outcome: "" }, ...p.objections] };
};
export const withAnswer = (p: Portfolio, id: string, next: "mediation" | "settled"): Portfolio => ({
  ...p, objections: change(p.objections, id, next === "settled" ? { status: next, settled: today(), outcome: "Closed by the client." } : { status: next }),
});

/* ---------- The diary ---------- */

export const diaryOf = (w: Pick<Works, "updates">, accountId: string) => w.updates.filter((u) => u.accountId === accountId).sort((a, b) => b.at.localeCompare(a.at));

export const showTime = (time: string) => `${showDate(localDay(time))}, ${new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
