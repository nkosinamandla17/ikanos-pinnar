import type { Portfolio } from "@/lib/property";

type Row = Record<string, unknown>;
export const LISTS = ["units", "leases", "invites", "payments", "tickets", "applications", "sensors", "expenses", "messages", "sales", "purchases", "accounts", "entries", "posts", "rates", "partners", "jobs", "commissions", "milestones", "inspections", "objections", "updates", "builders", "trades"] as const satisfies (keyof Portfolio)[];
export const EMPTY: Portfolio = { units: [], leases: [], invites: [], payments: [], tickets: [], applications: [], sensors: [], expenses: [], messages: [], sales: [], purchases: [], accounts: [], entries: [], posts: [], rates: [], partners: [], jobs: [], commissions: [], milestones: [], inspections: [], objections: [], updates: [], builders: [], trades: [] };

const rename = (row: Row, name: (k: string) => string): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [name(k), v]));

/** unitId in the app is unit_id in the database. Only column names change, not what is inside them. */
export const toRow = (item: object) => rename(item as Row, (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
export const fromRow = (row: Row) => {
  const { owner, created_at, tenant_id, ...rest } = row;
  return rename(rest, (k) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()));
};

export const toPortfolio = (source: Partial<Record<keyof Portfolio, Row[]>>): Portfolio =>
  Object.fromEntries(LISTS.map((k) => [k, (source[k] ?? []).map(fromRow)])) as unknown as Portfolio;
