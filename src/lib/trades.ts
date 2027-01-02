import type { Message, Portfolio } from "@/lib/property";
import { today } from "@/lib/dates";
import { checksOf, type Check, type Checks } from "@/lib/works";

/**
 * Service providers, many of them just starting out, and the portfolios they make here with our help.
 * They fill it in, we read it, and only then does it go on the website. What visitors see is the version we read:
 * later changes wait until we have read them too. supabase/service-providers.sql keeps the same rules in the database.
 */
export type TradeKind = "electrician" | "plumber" | "builder" | "contractor" | "carpenter" | "roofer" | "tiler" | "painter" | "welder" | "solar";
/** Each trade has its own kind of account: what it is called, the work to tick instead of typing, and the photos customers want to see */
export const TRADES: Record<TradeKind, { label: string; skills: string[]; photos: string[] }> = {
  electrician: { label: "Electrician", skills: ["House wiring", "Sockets and lights", "Distribution boards", "Finding faults", "Geysers and stoves", "Outside lights", "Borehole pumps", "Gate motors"], photos: ["A distribution board with every switch labelled", "Lights and sockets in a finished room", "The wiring in the wall, before the plaster"] },
  plumber: { label: "Plumber", skills: ["Taps and toilets", "Leaks and burst pipes", "Geysers", "Blocked drains", "New bathrooms", "Water tanks", "Borehole pumps", "Laying drains"], photos: ["A finished bathroom", "The pipes, before the wall was closed", "A tank on its stand"] },
  builder: { label: "Builder", skills: ["Foundations", "Brickwork", "Plastering", "Floor slabs", "Boundary walls", "Extra rooms", "Paving", "Repairs"], photos: ["A straight wall with clean joints", "The same room before and after the plaster", "Paving or a boundary wall"] },
  contractor: { label: "Contractor", skills: ["Whole houses", "Extra rooms", "Renovations", "Roofs", "Boundary walls", "Paving and drains", "Shops and offices", "Running a team"], photos: ["A finished house from the street", "The same house at each stage", "Your team at work, if they agree"] },
  carpenter: { label: "Carpenter", skills: ["Roof trusses", "Doors and frames", "Kitchen units", "Built-in cupboards", "Ceilings", "Furniture", "Shutters for concrete", "Repairs"], photos: ["Roof trusses, before the tiles", "A door in its frame", "Kitchen units with the doors open"] },
  roofer: { label: "Roofer", skills: ["Tiled roofs", "Metal roofs", "Thatch", "Trusses", "Gutters", "Leaks", "Waterproofing", "Ceilings"], photos: ["A finished roof from the ground", "Ridges and gutters from close by", "The trusses, before they were covered"] },
  tiler: { label: "Tiler", skills: ["Floor tiles", "Wall tiles", "Bathrooms", "Kitchens", "Outside tiles", "Skirting", "Level floors", "Repairs"], photos: ["A finished floor, from the doorway", "Corners and edges from close by", "Tiles around a drain or a pipe"] },
  painter: { label: "Painter", skills: ["Inside walls", "Outside walls", "Ceilings", "Doors and windows", "Roofs", "Damp walls", "Varnish", "Small repairs"], photos: ["The same room before and after", "The lines at the ceiling and windows", "An outside wall in daylight"] },
  welder: { label: "Welder", skills: ["Gates", "Burglar bars", "Window frames", "Door frames", "Carports", "Tank stands", "Railings", "Repairs"], photos: ["A gate or burglar bars in place", "The joints from close by", "A carport or a tank stand"] },
  solar: { label: "Solar installer", skills: ["Solar panels", "Inverters and batteries", "Solar geysers", "Solar pumps", "Outside lights", "Checking old systems", "Repairs"], photos: ["Panels on the roof", "The inverter and batteries, with neat cables", "The board, with every switch labelled"] },
};
export const TRADE_KINDS = Object.keys(TRADES) as TradeKind[];
/** "electricians" */
export const tradePeople = (k: TradeKind) => `${TRADES[k].label.toLowerCase()}s`;
/** "an electrician" */
export const aTrade = (k: TradeKind) => `${k === "electrician" ? "an" : "a"} ${TRADES[k].label.toLowerCase()}`;

/** Who a finished job was for. Someone without paying customers yet can still show what they can do, and says so. */
export const WHO = { customer: "For a customer", team: "As part of a team", family: "For family, or at home", training: "While training" } as const;
export type Who = keyof typeof WHO;

export interface TradeJob { id: string; title: string; place: string; year: number; who: Who; about: string; photos: string[] }
/** Everything visitors can see */
export interface TradeContent {
  name: string;
  trade: TradeKind;
  town: string;
  /** Other places they travel to */
  travel: string;
  about: string;
  /** The year they started in this trade */
  since: number | null;
  skills: string[];
  /** Courses and certificates, in their own words */
  training: string[];
  jobs: TradeJob[];
}
export interface Note { from: "us" | "them"; body: string; at: string }
export interface Trade extends TradeContent {
  id: string;
  /** Whoever signs in with this address, once confirmed, can change the portfolio. Empty when we look after it for them. */
  email: string;
  /** For us, and for a customer once we pass a request on. Never on the website. */
  phone: string;
  /** People they worked for, whom we may call. Never on the website. */
  people: { name: string; phone: string }[];
  notes: Note[];
  /** The day they asked us to read it. Changing it empties this. */
  sent: string | null;
  /** The commission they agreed to when they first sent it: a share of the price when a customer hires them through us */
  agreed: { percent: number; on: string } | null;
  /** What visitors see: the version we read last */
  shown: TradeContent | null;
  checks: Checks;
  created: string;
}
export type PublicTrade = TradeContent & Pick<Trade, "id" | "checks">;

export const MOST_JOBS = 8;
export const JOB_PHOTOS = 4;

export const TRADE_CHECKS: Check[] = [
  { id: "identity", label: "ID seen", how: "The national ID or passport of the person who does the work." },
  { id: "training", label: "Certificate confirmed", how: "We saw the original certificate, or the college or ministry that gave it told us it is real." },
  { id: "references", label: "Past customers called", how: "At least two people they worked for." },
  { id: "work", label: "Finished work visited", how: "We went to a job they finished and looked at it." },
];
export const tradeChecks = (checks: Checks, day = today()) => checksOf(TRADE_CHECKS, checks, day);

const CONTENT = ["name", "trade", "town", "travel", "about", "since", "skills", "training", "jobs"] as const satisfies (keyof TradeContent)[];
export const contentOf = (t: TradeContent): TradeContent => Object.fromEntries(CONTENT.map((k) => [k, t[k]])) as unknown as TradeContent;
/** The database may give the parts of a job back in another order, which is not a change */
const steady = (v: unknown): unknown => (Array.isArray(v) ? v.map(steady) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, steady(x)])) : v);
const sameContent = (a: TradeContent, b: TradeContent) => JSON.stringify(steady(contentOf(a))) === JSON.stringify(steady(contentOf(b)));

export type TradeState = "draft" | "sent" | "shown" | "changed";
export const TRADE_STATES: Record<TradeState, { theirs: string; ours: string; tone: "neutral" | "good" | "warn" }> = {
  draft: { theirs: "Not on the website yet", ours: "Being made", tone: "neutral" },
  sent: { theirs: "We're reading it", ours: "Ready to read", tone: "warn" },
  shown: { theirs: "On the website", ours: "On the website", tone: "good" },
  changed: { theirs: "On the website, without your latest changes", ours: "On the website, changes not sent yet", tone: "warn" },
};
export const tradeState = (t: Trade): TradeState => (t.sent ? "sent" : !t.shown ? "draft" : sameContent(t, t.shown) ? "shown" : "changed");

export type StepId = "you" | "skills" | "jobs" | "about" | "training" | "people";
/** The way to a finished portfolio. We can't read it before the first three are done. */
export const stepsOf = (t: Trade): { id: StepId; title: string; why: string; need: boolean; done: boolean }[] => [
  { id: "you", title: "Who you are", why: "Your name, your trade, your town and a phone number.", need: true, done: !!t.name && !!t.town && !!t.phone },
  { id: "skills", title: "The work you do", why: "Tick what you can do well. Leave out what you are still learning.", need: true, done: t.skills.length > 0 },
  { id: "jobs", title: "Work you have finished", why: "One finished job with a photo is enough to start. No paying customers yet? Show work you did while training, for family or at home.", need: true, done: t.jobs.some((j) => j.photos.length > 0) },
  { id: "about", title: "In your own words", why: "Two or three sentences. We can write a first version for you.", need: false, done: !!t.about },
  { id: "training", title: "Training and certificates", why: "Courses, trade tests and colleges. If you learned on the job, say so.", need: false, done: t.training.length > 0 },
  { id: "people", title: "People we can call", why: "Someone you worked for. Only we see this. We call them to ask about your work, and visitors then see that we did.", need: false, done: t.people.length > 0 },
];
export const canSend = (t: Trade) => stepsOf(t).every((s) => s.done || !s.need);

const PARTS: [string, (keyof TradeContent)[]][] = [["name, trade or town", ["name", "trade", "town", "travel", "since"]], ["the work they do", ["skills"]], ["finished work", ["jobs"]], ["their own words", ["about"]], ["training", ["training"]]];
/** What is different from the version on the website, so that we only need to read that again */
export const changedParts = (t: Trade) => (t.shown ? PARTS.filter(([, keys]) => keys.some((k) => JSON.stringify(steady(t[k])) !== JSON.stringify(steady(t.shown![k])))).map(([name]) => name) : []);

/** They wrote last, so the next word is ours */
export const waitsForUs = (t: Trade) => t.notes.at(-1)?.from === "them";
/** What we last asked of them, while they haven't answered or sent it again */
export const ourWord = (t: Trade) => { const last = t.notes.at(-1); return last?.from === "us" && !t.sent ? last : undefined; };

const listed = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** A first version of "In your own words", only from what they told us */
export const firstWords = (t: TradeContent, day = today()) => {
  const years = t.since ? Number(day.slice(0, 4)) - t.since : 0;
  return [
    `I am ${aTrade(t.trade)} in ${t.town}${t.travel ? `. I also work in ${t.travel}` : ""}.`,
    t.since ? (years > 1 ? `I have done this work for ${years} years.` : `I started in ${t.since}.`) : "",
    t.skills.length ? `I do ${listed(t.skills.slice(0, 5).map(small))}.` : "",
    t.training[0] ? `My training: ${t.training[0].replace(/\.$/, "")}.` : "",
  ].filter(Boolean).join(" ");
};

/** Used in the address of their page: the name, and four signs so that two people can have the same one */
export const newTradeId = (name: string) => {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "") || "provider";
  return `${base}-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => "23456789abcdefghjkmnpqrstuvwxyz"[b % 31]).join("")}`;
};
export const emptyTrade = (id: string): Trade => ({ id, email: "", name: "", trade: "electrician", town: "", travel: "", about: "", since: null, skills: [], training: [], jobs: [], phone: "", people: [], notes: [], sent: null, agreed: null, shown: null, checks: {}, created: today() });

/** "Electrician in Harare. Also Norton, Ruwa. Since 2022." */
export const tradeLine = (t: TradeContent) => `${TRADES[t.trade].label} in ${t.town}.${t.travel ? ` Also ${t.travel}.` : ""}${t.since ? ` Doing this work since ${t.since}.` : ""}`;
/** For the same conversation box as between owners and tenants: "manager" is us, "tenant" is the provider */
export const asMessages = (t: Trade): Message[] => t.notes.map((n, i) => ({ id: `${t.id}-${i}`, leaseId: "", sender: n.from === "us" ? "manager" : "tenant", body: n.body, sent: n.at }));

/* ---------- The same steps as the database takes, for the demo ---------- */

const change = (p: Portfolio, id: string, part: (t: Trade) => Partial<Trade>): Portfolio => ({ ...p, trades: p.trades.map((t) => (t.id === id ? { ...t, ...part(t) } : t)) });
/** Saved by its owner. Something new to read means it has to be sent again. */
export const withTrade = (p: Portfolio, t: Trade): Portfolio =>
  (p.trades.some((x) => x.id === t.id) ? change(p, t.id, (old) => ({ ...t, sent: sameContent(old, t) ? old.sent : null })) : { ...p, trades: [t, ...p.trades] });
export const withSent = (p: Portfolio, id: string, percent: number) => change(p, id, (t) => (canSend(t) ? { sent: today(), agreed: t.agreed ?? { percent, on: today() } } : {}));
export const withHidden = (p: Portfolio, id: string) => change(p, id, () => ({ shown: null, sent: null }));
export const withNote = (p: Portfolio, id: string, body: string, from: Note["from"]) => change(p, id, (t) => ({ notes: [...t.notes, { from, body, at: new Date().toISOString() }] }));

/** Most checked first, then by name */
export const publicTrades = (trades: Trade[]): PublicTrade[] =>
  inOrder(trades.flatMap((t) => (t.shown ? [{ ...t.shown, id: t.id, checks: t.checks }] : [])));
export const inOrder = (list: PublicTrade[]) => [...list].sort((a, b) => tradeChecks(b.checks).done - tradeChecks(a.checks).done || a.name.localeCompare(b.name));
/** Trades that suit a repair, for an owner who needs someone */
export const FOR_REPAIR: Record<string, TradeKind[]> = { plumbing: ["plumber"], electrical: ["electrician"], heating: ["plumber", "electrician", "solar"], appliance: ["electrician"], general: ["builder", "carpenter", "painter", "tiler", "welder", "roofer", "contractor"] };
