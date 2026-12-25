import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { samplePortfolio } from "@/data/seed";
import { useStored } from "@/hooks/use-stored";
import { today } from "@/lib/dates";
import { acceptOffer, isPortfolio, leaseFor, newId, withRent, type Application, type Portfolio, type Ticket, type Unit } from "@/lib/property";
import { EMPTY, LISTS, fromRow, toPortfolio, toRow } from "@/lib/rows";
import { supabase } from "@/lib/supabase";

type ListKey = keyof Portfolio;
export type Applicant = Pick<Application, "unitId" | "name" | "email" | "income" | "credit" | "late">;

/** Every change answers true once it is saved, or false after telling the person what went wrong. */
interface Store {
  live: boolean;
  /** False until we know who is signed in and have their data */
  ready: boolean;
  user: User | null;
  /** What the manager works with */
  data: Portfolio;
  /** What the tenant sees. The demo shows every tenant; a real account sees only its own home. */
  home: Portfolio;
  /** Advertised empty homes, visible to everyone */
  listings: Unit[];
  add: <K extends ListKey>(key: K, row: Portfolio[K][number]) => Promise<boolean>;
  update: <K extends ListKey>(key: K, id: string, change: Partial<Portfolio[K][number]>) => Promise<boolean>;
  apply: (a: Applicant) => Promise<boolean>;
  reportPaid: (leaseId: string) => Promise<boolean>;
  reportTicket: (leaseId: string, t: Pick<Ticket, "title" | "category" | "priority" | "photo">) => Promise<boolean>;
  answerOffer: (leaseId: string, accept: boolean) => Promise<boolean>;
  writeToManager: (leaseId: string, body: string) => Promise<boolean>;
  /** Demo only: swap all data */
  replace: (data: Portfolio) => void;
}

const Context = createContext<Store | null>(null);

/* ---------- Demo: made-up data in this browser ---------- */

/** Demo data saved before messages existed is carried over */
const firstData = () => {
  try {
    const old: unknown = { messages: [], ...JSON.parse(localStorage.getItem("ikainos-portfolio") ?? "null") };
    if (isPortfolio(old)) return { ...old, units: old.units.map((u) => ({ listed: true, ...u })) };
  } catch {
    // Unreadable: start from the sample.
  }
  return samplePortfolio();
};

const DemoProvider = ({ children }: { children: ReactNode }) => {
  const [sample] = useState(firstData);
  const [stored, setData] = useStored<Portfolio>("ikainos-portfolio-3", sample, isPortfolio);
  const data = useMemo(() => withRent(stored), [stored]);

  // Keep changes made in another tab, such as the tenant view beside the manager's
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "ikainos-portfolio-3" || !e.newValue) return;
      try {
        const next: unknown = JSON.parse(e.newValue);
        if (isPortfolio(next)) setData((old) => (JSON.stringify(old) === e.newValue ? old : next));
      } catch {
        // Not our data: ignore it.
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setData]);

  const store = useMemo<Store>(() => {
    const change = async (edit: (p: Portfolio) => Portfolio) => { setData((d) => edit(withRent(d))); return true; };
    const add: Store["add"] = (key, row) => change((p) => ({ ...p, [key]: [row, ...p[key]] }));
    return {
      live: false, ready: true, user: null, data, home: data, add,
      listings: data.units.filter((u) => u.listed && !leaseFor(data, u.id)),
      update: (key, id, part) => change((p) => ({ ...p, [key]: (p[key] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...part } : r)) })),
      apply: (a) => add("applications", { ...a, id: newId("a"), created: today(), status: "new", done: [], signature: null }),
      reportPaid: (leaseId) => change((p) => ({ ...p, payments: p.payments.map((x) => (x.leaseId === leaseId && !x.paidOn && !x.reportedOn ? { ...x, reportedOn: today() } : x)) })),
      reportTicket: (leaseId, t) => change((p) => {
        const unitId = p.leases.find((l) => l.id === leaseId)!.unitId;
        return { ...p, tickets: [{ ...t, id: newId("t"), unitId, status: "new", source: "tenant", created: today(), vendor: "", visit: null, closed: null, cost: 0 }, ...p.tickets] };
      }),
      answerOffer: (leaseId, accept) => change((p) => ({
        ...p, leases: p.leases.map((l) => (l.id !== leaseId || !l.offer ? l : accept ? acceptOffer(l) : { ...l, offer: { ...l.offer, status: "declined" } })),
      })),
      writeToManager: (leaseId, body) => add("messages", { id: newId("m"), leaseId, sender: "tenant", body, sent: new Date().toISOString() }),
      replace: setData,
    };
  }, [data, setData]);

  return <Context.Provider value={store}>{children}</Context.Provider>;
};

/* ---------- Live: shared database with logins ---------- */

const db = supabase!; // LiveProvider is only used when this exists
const PAGE = 1000; // the most rows Supabase returns at once

const readAll = async (table: string) => {
  const rows: Record<string, unknown>[] = [];
  for (;;) {
    const { data, error } = await db.from(table).select("*").order("id").range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
};
const call = async (name: string, args?: object) => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
};

/** Messages written in our own database functions are safe to show. Anything else gets plain advice. */
const explain = (error: unknown) => {
  const e = error as { code?: string; message?: string };
  toast.error(e?.code === "P0001" && e.message ? `${e.message}.` : "That didn't save. Check your connection and try again.");
  return false;
};

const LiveProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [state, setState] = useState<{ owner: string | null | undefined; data: Portfolio; home: Portfolio; listings: Unit[] }>({ owner: undefined, data: EMPTY, home: EMPTY, listings: [] });
  const version = useRef(0);
  const warned = useRef(false);
  const userId = user === undefined ? undefined : user?.id ?? null;

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, session) => setUser((old) => (old && old.id === session?.user.id ? old : session?.user ?? null)));
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (userId === undefined) return;
    const mine = ++version.current;
    try {
      const listings = (await call("listings") as Record<string, unknown>[]).map((r) => ({ ...fromRow(r), listed: true }) as unknown as Unit);
      let [data, home] = [EMPTY, EMPTY];
      if (userId) {
        await call("charge_rent");
        const [tables, own] = await Promise.all([Promise.all(LISTS.map(readAll)), call("tenant_home")]);
        data = toPortfolio(Object.fromEntries(LISTS.map((k, i) => [k, tables[i]])));
        home = toPortfolio(own);
      }
      // A newer load or a change made meanwhile wins over this one
      if (mine === version.current) setState({ owner: userId, data, home, listings });
      warned.current = false;
    } catch {
      if (!warned.current) toast.error("Couldn't load the latest data. Trying again shortly.");
      warned.current = true;
    }
  }, [userId]);

  useEffect(() => {
    refresh();
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(visible, 20000);
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);

  const store = useMemo<Store>(() => {
    // Never show one account's data to the next person who signs in
    const current = state.owner === userId ? state : { ...state, data: EMPTY, home: EMPTY };
    const save = async (work: () => Promise<unknown>) => {
      try {
        await work();
      } catch (error) {
        refresh();
        return explain(error);
      }
      await refresh();
      return true;
    };
    const done = async (query: PromiseLike<{ error: unknown }>) => { const { error } = await query; if (error) throw error; };
    return {
      live: true, ready: userId !== undefined && state.owner === userId, user: user ?? null, data: current.data, home: current.home, listings: state.listings,
      add: (key, row) => save(() => done(db.from(key).insert(toRow(row)))),
      update: (key, id, change) => save(async () => {
        const { data, error } = await db.from(key).update(toRow(change)).eq("id", id).select("id");
        if (error) throw error;
        if (!data.length) throw new Error("Nothing was changed");
      }),
      apply: (a) => save(() => call("apply_for_unit", { p_unit: a.unitId, p_name: a.name, p_email: a.email, p_income: a.income, p_credit: a.credit, p_late: a.late })),
      reportPaid: (lease) => save(() => call("tenant_report_payment", { p_lease: lease })),
      reportTicket: (lease, t) => save(() => call("tenant_report_ticket", { p_lease: lease, p_title: t.title, p_category: t.category, p_priority: t.priority, p_photo: t.photo })),
      answerOffer: (lease, accept) => save(() => call("tenant_answer_offer", { p_lease: lease, p_accept: accept })),
      writeToManager: (lease, body) => save(() => call("tenant_send_message", { p_lease: lease, p_body: body })),
      replace: () => undefined,
    };
  }, [state, user, userId, refresh]);

  return <Context.Provider value={store}>{children}</Context.Provider>;
};

export const PortfolioProvider = supabase ? LiveProvider : DemoProvider;

// eslint-disable-next-line react-refresh/only-export-components
export const usePortfolio = () => {
  const store = useContext(Context);
  if (!store) throw new Error("usePortfolio needs a PortfolioProvider around it");
  return store;
};
