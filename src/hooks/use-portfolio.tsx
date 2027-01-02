import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { STARTER_POSTS } from "@/data/news";
import { samplePortfolio } from "@/data/seed";
import { useStored } from "@/hooks/use-stored";
import { newCode } from "@/lib/codes";
import { withCommissions, withHistory, type Job } from "@/lib/commission";
import { today } from "@/lib/dates";
import { viewInvite, withInvite, withTenant, withoutTenant, type InviteView } from "@/lib/invites";
import { demoPicture, keepPicture } from "@/lib/pictures";
import { newestFirst, type Post } from "@/lib/posts";
import { acceptOffer, isPortfolio, leaseFor, newId, withRent, type Application, type Lease, type Portfolio, type Ticket, type Unit } from "@/lib/property";
import type { Role } from "@/lib/role";
import { EMPTY, LISTS, fromRow, toPortfolio, toRow } from "@/lib/rows";
import type { ClientAccount, Entry, Purchase, Sale } from "@/lib/sales";
import { supabase } from "@/lib/supabase";
import { inOrder, publicTrades, withHidden, withNote, withSent, withTrade, type Note, type PublicTrade, type Trade, type TradeContent } from "@/lib/trades";
import { agreeTo, keepRules, termsOf, withAnswer, withObjection, type Builder, type Milestone } from "@/lib/works";

type ListKey = keyof Portfolio;
export type Applicant = Pick<Application, "unitId" | "name" | "email" | "income" | "credit" | "late">;
export type Buyer = Pick<Purchase, "saleId" | "name" | "email" | "phone" | "amount" | "funding" | "message">;
export type AccountRequest = Pick<ClientAccount, "client" | "country" | "purpose" | "title" | "place" | "budget"> & { email: string };
export type ServiceRequest = Pick<Job, "providerId" | "name" | "email" | "phone" | "place" | "need">;
export type Deposit = Pick<Entry, "amount" | "date" | "detail">;

/** Every change answers true once it is saved, or false after telling the person what went wrong. */
interface Store {
  live: boolean;
  /** False until we know who is signed in and have their data */
  ready: boolean;
  user: User | null;
  /** Changes made by others show at once, instead of at the next check */
  instant: boolean;
  /** What the property owner works with */
  data: Portfolio;
  /** What the tenant sees. The demo shows every tenant who has joined; a real account sees only its own home. */
  home: Portfolio;
  /** Advertised empty homes, visible to everyone */
  listings: Unit[];
  /** Advertised homes and stands for sale, visible to everyone */
  forSale: Sale[];
  /** News, videos and posts from X, newest first */
  posts: Post[];
  /** Ids of the companies that pay us commission, so visitors can be told */
  partners: string[];
  /** Builders with a public profile, and which checks we have done on them */
  builders: Builder[];
  /** Portfolios of service providers that are on the website */
  trades: PublicTrade[];
  /** Works for the company: may sell property and look after client money */
  staff: boolean;
  add: <K extends ListKey>(key: K, row: Portfolio[K][number] | Portfolio[K][number][]) => Promise<boolean>;
  update: <K extends ListKey>(key: K, id: string, change: Partial<Portfolio[K][number]>) => Promise<boolean>;
  /** Only for a stage nobody has agreed to yet, an inspection that is only booked, or a portfolio with all its photos */
  remove: (key: "milestones" | "inspections" | "trades", id: string) => Promise<boolean>;
  /** Keeps a photo of a client's building work or for a portfolio, and answers with its id, or null after telling the person what went wrong */
  addPicture: (of: { account: string } | { trade: string }, src: string) => Promise<string | null>;
  /** Photos are fetched one by one when they come into view, so that a page stays light. Null when it can't be loaded. */
  picture: (id: string) => Promise<string | null>;
  /** The client agrees to a stage as they see it */
  agree: (m: Milestone) => Promise<boolean>;
  objectTo: (milestoneId: string, reason: string) => Promise<boolean>;
  answerObjection: (id: string, next: "mediation" | "settled") => Promise<boolean>;
  /** A service provider's own portfolio. Saving the first time starts it. */
  savePortfolio: (t: Trade) => Promise<boolean>;
  /** Asks us to read it. `percent` is the commission they saw and agreed to. */
  sendPortfolio: (id: string, percent: number) => Promise<boolean>;
  hidePortfolio: (id: string) => Promise<boolean>;
  /** A message between a provider and us */
  writeNote: (id: string, body: string, from: Note["from"]) => Promise<boolean>;
  apply: (a: Applicant) => Promise<boolean>;
  reportPaid: (leaseId: string) => Promise<boolean>;
  reportTicket: (leaseId: string, t: Pick<Ticket, "title" | "category" | "priority" | "photo">) => Promise<boolean>;
  answerOffer: (leaseId: string, accept: boolean) => Promise<boolean>;
  writeToOwner: (leaseId: string, body: string) => Promise<boolean>;
  /** Makes this tenant a new invitation link. An older one stops working. */
  invite: (leaseId: string) => Promise<boolean>;
  /** Cancels a tenant's link, and shuts them out if they had already joined */
  uninvite: (leaseId: string) => Promise<boolean>;
  /** Reads an invitation for whoever holds its link. Null when there is none, rejected when we couldn't ask. */
  readInvite: (token: string) => Promise<InviteView | null>;
  /** Links the home to the person who is signed in. Answers with the lease, or null after telling them what went wrong. */
  acceptInvite: (token: string) => Promise<string | null>;
  /** Adds a side to someone's account, such as a tenant who also has a home to let */
  takeSide: (side: Role) => Promise<boolean>;
  makeOffer: (b: Buyer) => Promise<boolean>;
  requestService: (r: ServiceRequest) => Promise<boolean>;
  requestAccount: (a: AccountRequest) => Promise<boolean>;
  reportDeposit: (accountId: string, d: Deposit) => Promise<boolean>;
  answerSpending: (entryId: string, accept: boolean) => Promise<boolean>;
  /** Demo only: swap all data */
  replace: (data: Portfolio) => void;
}

const Context = createContext<Store | null>(null);

/* ---------- Demo: made-up data in this browser ---------- */

/** Demo data saved by earlier versions is carried over, with samples for what they didn't have */
const firstData = () => {
  try {
    const saved = JSON.parse(localStorage.getItem("ikainos-portfolio-5") ?? localStorage.getItem("ikainos-portfolio-4") ?? localStorage.getItem("ikainos-portfolio-3") ?? localStorage.getItem("ikainos-portfolio") ?? "null");
    const { units, leases, invites, sales, purchases, accounts, entries, rates, partners, jobs, milestones, inspections, objections, updates, builders, trades } = samplePortfolio();
    // The sample stages belong to one sample client, and to payments that may have been changed since
    const building = (own: ClientAccount[], lines: Entry[]) => (own.some((a) => a.id === "c1") && lines.some((e) => e.id === "n6") ? { milestones, inspections, objections, updates } : { milestones: [], inspections: [], objections: [], updates: [] });
    const linked = (own: ClientAccount[], lines: Entry[]) => ({
      accounts: own.map((a) => ({ builder: accounts.find((s) => s.id === a.id)?.builder ?? null, house: accounts.find((s) => s.id === a.id)?.house ?? "", ...a })),
      entries: lines.map((e) => ({ milestoneId: building(own, lines).milestones.length ? entries.find((s) => s.id === e.id)?.milestoneId ?? null : null, ...e })),
    });
    const taken: string[] = units.map((u) => u.code);
    const code = (u: Unit) => { const c = u.code ?? units.find((s) => s.id === u.id)?.code ?? newCode(u.name, taken); taken.push(c); return c; };
    const old: unknown = {
      messages: [], posts: [], sales, purchases, accounts, entries, rates, partners, jobs, commissions: [],
      invites: invites.filter((i) => saved.leases.some((l: Lease) => l.id === i.leaseId)), ...building(saved.accounts ?? accounts, saved.entries ?? entries), builders, trades, ...saved,
      ...(saved.milestones ? {} : linked(saved.accounts ?? accounts, saved.entries ?? entries)),
      units: saved.units.map((u: Unit) => ({ listed: true, ...u, code: code(u) })),
      leases: saved.leases.map((l: Lease) => ({ joined: leases.find((s) => s.id === l.id)?.joined ?? null, ...l })),
    };
    if (isPortfolio(old)) return withHistory(old);
  } catch {
    // Unreadable: start from the sample.
  }
  return samplePortfolio();
};

const DemoProvider = ({ children }: { children: ReactNode }) => {
  const [sample] = useState(firstData);
  const [stored, setData] = useStored<Portfolio>("ikainos-portfolio-5", sample, isPortfolio);
  const data = useMemo(() => withRent(stored), [stored]);

  // Keep changes made in another tab, such as the tenant's side beside the owner's
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "ikainos-portfolio-5" || !e.newValue) return;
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
    const change = async (edit: (p: Portfolio) => Portfolio) => { setData((d) => { const before = withRent(d); return withCommissions(keepRules(before, edit(before))); }); return true; };
    const add: Store["add"] = (key, row) => change((p) => ({ ...p, [key]: [...(Array.isArray(row) ? row : [row]), ...p[key]] }));
    return {
      live: false, ready: true, user: null, instant: true, staff: true, data, home: data, add,
      partners: data.partners.filter((c) => c.active).map((c) => c.id),
      builders: data.builders.filter((b) => b.listed),
      trades: publicTrades(data.trades),
      forSale: data.sales.filter((s) => s.listed && s.status !== "sold"),
      posts: newestFirst([...data.posts.filter((p) => p.published), ...STARTER_POSTS]),
      listings: data.units.filter((u) => u.listed && !leaseFor(data, u.id)),
      update: (key, id, part) => change((p) => ({ ...p, [key]: (p[key] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...part } : r)) })),
      remove: (key, id) => change((p) => ({ ...p, [key]: (p[key] as { id: string }[]).filter((r) => r.id !== id) })),
      addPicture: async (_, src) => {
        const id = newId("f");
        try {
          keepPicture(id, src);
          return id;
        } catch {
          toast.error("This browser has no room for more photos. Restore the sample data to make some.");
          return null;
        }
      },
      picture: async (id) => demoPicture(id),
      agree: (m) => change((p) => agreeTo(p, m.id)),
      objectTo: (id, reason) => change((p) => withObjection(p, newId("o"), id, reason)),
      answerObjection: (id, next) => change((p) => withAnswer(p, id, next)),
      savePortfolio: (t) => change((p) => withTrade(p, t)),
      sendPortfolio: (id, percent) => change((p) => withSent(p, id, percent)),
      hidePortfolio: (id) => change((p) => withHidden(p, id)),
      writeNote: (id, body, from) => change((p) => withNote(p, id, body, from)),
      apply: (a) => add("applications", { ...a, id: newId("a"), created: today(), status: "new", done: [], signature: null }),
      reportPaid: (leaseId) => change((p) => ({ ...p, payments: p.payments.map((x) => (x.leaseId === leaseId && !x.paidOn && !x.reportedOn ? { ...x, reportedOn: today() } : x)) })),
      reportTicket: (leaseId, t) => change((p) => {
        const unitId = p.leases.find((l) => l.id === leaseId)!.unitId;
        return { ...p, tickets: [{ ...t, id: newId("t"), unitId, status: "new", source: "tenant", created: today(), vendor: "", visit: null, closed: null, cost: 0 }, ...p.tickets] };
      }),
      answerOffer: (leaseId, accept) => change((p) => ({
        ...p, leases: p.leases.map((l) => (l.id !== leaseId || !l.offer ? l : accept ? acceptOffer(l) : { ...l, offer: { ...l.offer, status: "declined" } })),
      })),
      writeToOwner: (leaseId, body) => add("messages", { id: newId("m"), leaseId, sender: "tenant", body, sent: new Date().toISOString() }),
      invite: (leaseId) => change((p) => withInvite(p, leaseId)),
      uninvite: (leaseId) => change((p) => withoutTenant(p, leaseId)),
      readInvite: async (token) => viewInvite(data, token),
      acceptInvite: async (token) => { await change((p) => withTenant(p, token)); return data.invites.find((i) => i.token === token)?.leaseId ?? null; },
      takeSide: async () => true,
      makeOffer: (b) => add("purchases", { ...b, id: newId("p"), created: today(), status: "new", done: [] }),
      requestService: (r) => add("jobs", { ...r, id: newId("j"), created: today(), status: "new", price: null }),
      requestAccount: (a) => add("accounts", { ...a, id: newId("c"), stage: 0, status: "requested", created: today() }),
      reportDeposit: (accountId, d) => add("entries", { ...d, id: newId("n"), accountId, kind: "in", label: "Deposit", status: "reported", settled: null, photo: null }),
      answerSpending: (id, accept) => change((p) => ({ ...p, entries: p.entries.map((e) => (e.id === id && e.status === "requested" ? { ...e, status: accept ? "approved" : "declined" } : e)) })),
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
  const [state, setState] = useState<{ owner: string | null | undefined; data: Portfolio; home: Portfolio; listings: Unit[]; forSale: Sale[]; posts: Post[]; partners: string[]; builders: Builder[]; trades: PublicTrade[]; staff: boolean }>({ owner: undefined, data: EMPTY, home: EMPTY, listings: [], forSale: [], posts: STARTER_POSTS, partners: [], builders: [], trades: [], staff: false });
  const version = useRef(0);
  const warned = useRef(false);
  const again = useRef<ReturnType<typeof setTimeout>>();
  const userId = user === undefined ? undefined : user?.id ?? null;

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, session) => setUser((old) => (old && old.id === session?.user.id && JSON.stringify(old.user_metadata) === JSON.stringify(session.user.user_metadata) ? old : session?.user ?? null)));
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (userId === undefined) return;
    const mine = ++version.current;
    clearTimeout(again.current);
    try {
      const listings = (await call("listings") as Record<string, unknown>[]).map((r) => ({ ...fromRow(r), listed: true }) as unknown as Unit);
      const forSale = (await call("sale_listings") as Record<string, unknown>[]).map((r) => ({ ...fromRow(r), listed: true }) as unknown as Sale);
      const posts = newestFirst([...(await call("news_posts") as Record<string, unknown>[]).map((r) => ({ ...fromRow(r), published: true }) as unknown as Post), ...STARTER_POSTS]);
      const partners = (await call("partner_list") as { id: string }[]).map((c) => c.id);
      const builders = (await call("builder_list") as Record<string, unknown>[]).map((r) => ({ ...fromRow(r), listed: true }) as unknown as Builder);
      const trades = inOrder((await call("trade_list") as { id: string; shown: TradeContent; checks: PublicTrade["checks"] }[]).map(({ id, shown, checks }) => ({ ...shown, id, checks })));
      let [data, home, staff] = [EMPTY, EMPTY, false];
      if (userId) {
        await call("charge_rent");
        const [tables, own, client, trade, isStaff] = await Promise.all([Promise.all(LISTS.map(readAll)), call("tenant_home"), call("client_home"), call("trade_home"), call("is_staff")]);
        data = toPortfolio(Object.fromEntries(LISTS.map((k, i) => [k, tables[i]])));
        home = toPortfolio({ ...own, ...client, ...trade });
        staff = isStaff === true;
      }
      // A newer load or a change made meanwhile wins over this one
      if (mine === version.current) setState({ owner: userId, data, home, listings, forSale, posts, partners, builders, trades, staff });
      warned.current = false;
    } catch {
      if (warned.current) return; // the timer below keeps trying
      warned.current = true;
      // Often a single request got lost on the way. Someone who has just joined or saved shouldn't wait for the timer.
      again.current = setTimeout(() => refresh().then(() => { if (warned.current) toast.error("Couldn't load the latest data. Trying again shortly."); }), 2000);
    }
  }, [userId]);

  useEffect(() => {
    refresh();
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(visible, 20000);
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); clearTimeout(again.current); document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);

  // The database says when something of ours changed, and we load it again. The timer above stays as a fallback.
  const isStaff = state.owner === userId && state.staff;
  const [joined, setJoined] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!userId) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    // One action can change several rows, so they are loaded together
    const soon = () => { clearTimeout(wait); wait = setTimeout(refresh, 150); };
    const topics = [`user:${userId}`, ...(isStaff ? ["staff"] : [])];
    const channels = topics.map((topic) => db.channel(topic, { config: { private: true } })
      .on("broadcast", { event: "changed" }, soon)
      .subscribe((status) => {
        setJoined((old) => ({ ...old, [topic]: status === "SUBSCRIBED" }));
        if (status === "SUBSCRIBED") soon(); // anything missed while disconnected
      }));
    return () => { clearTimeout(wait); setJoined({}); channels.forEach((c) => db.removeChannel(c)); };
  }, [userId, isStaff, refresh]);
  const instant = !!userId && !!joined[`user:${userId}`] && (!isStaff || !!joined.staff);

  const store = useMemo<Store>(() => {
    // Never show one account's data to the next person who signs in
    const current = state.owner === userId ? state : { ...state, data: EMPTY, home: EMPTY, staff: false };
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
      live: true, ready: userId !== undefined && state.owner === userId, user: user ?? null, instant, data: current.data, home: current.home, listings: state.listings, forSale: state.forSale, posts: state.posts, partners: state.partners, builders: state.builders, trades: state.trades, staff: current.staff,
      add: (key, row) => save(() => done(db.from(key).insert(Array.isArray(row) ? row.map(toRow) : toRow(row)))),
      update: (key, id, change) => save(async () => {
        const { data, error } = await db.from(key).update(toRow(change)).eq("id", id).select("id");
        if (error) throw error;
        if (!data.length) throw new Error("Nothing was changed");
      }),
      remove: (key, id) => save(async () => {
        const { data, error } = await db.from(key).delete().eq("id", id).select("id");
        if (error) throw error;
        if (!data.length) throw new Error("Nothing was removed");
      }),
      // Nothing on the page changes until the note that uses the photo is saved, so there is nothing to load again
      addPicture: async (of, src) => {
        const id = newId("f");
        try {
          if ("trade" in of) await call("add_trade_picture", { p_id: id, p_trade: of.trade, p_src: src });
          else await done(db.from("pictures").insert({ id, account_id: of.account, src }));
          return id;
        } catch (error) {
          explain(error);
          return null;
        }
      },
      picture: async (id) => (await call("picture", { p_id: id })) as string | null,
      agree: (m) => save(() => call("client_agree", { p_milestone: m.id, p_seen: termsOf(m) })),
      objectTo: (id, reason) => save(() => call("client_object", { p_milestone: id, p_reason: reason })),
      answerObjection: (id, next) => save(() => call("client_answer_objection", { p_objection: id, p_next: next })),
      savePortfolio: ({ id, name, trade, town, travel, about, since, skills, training, jobs, phone, people }) => save(() => call("save_portfolio", { p_id: id, p: { name, trade, town, travel, about, since, skills, training, jobs, phone, people } })),
      sendPortfolio: (_, percent) => save(() => call("send_portfolio", { p_percent: percent })),
      hidePortfolio: () => save(() => call("hide_portfolio")),
      writeNote: (id, body, from) => save(() => call("trade_write", { p_trade: id, p_body: body, p_staff: from === "us" })),
      apply: (a) => save(() => call("apply_for_unit", { p_unit: a.unitId, p_name: a.name, p_email: a.email, p_income: a.income, p_credit: a.credit, p_late: a.late })),
      reportPaid: (lease) => save(() => call("tenant_report_payment", { p_lease: lease })),
      reportTicket: (lease, t) => save(() => call("tenant_report_ticket", { p_lease: lease, p_title: t.title, p_category: t.category, p_priority: t.priority, p_photo: t.photo })),
      answerOffer: (lease, accept) => save(() => call("tenant_answer_offer", { p_lease: lease, p_accept: accept })),
      writeToOwner: (lease, body) => save(() => call("tenant_send_message", { p_lease: lease, p_body: body })),
      invite: (lease) => save(() => call("invite_tenant", { p_lease: lease })),
      uninvite: (lease) => save(() => call("uninvite_tenant", { p_lease: lease })),
      readInvite: (token) => call("invite_details", { p_token: token }),
      acceptInvite: async (token) => {
        let lease: string | null = null;
        await save(async () => { lease = await call("accept_invite", { p_token: token }); });
        // The invitation was kept with the account while its email was being confirmed. It has done its work.
        if (lease && user?.user_metadata.invite) await db.auth.updateUser({ data: { invite: null } });
        return lease;
      },
      takeSide: (side) => save(async () => { const { error } = await db.auth.updateUser({ data: { side } }); if (error) throw error; }),
      makeOffer: (b) => save(() => call("make_offer", { p_sale: b.saleId, p_name: b.name, p_email: b.email, p_phone: b.phone, p_amount: b.amount, p_funding: b.funding, p_message: b.message })),
      requestService: (r) => save(() => call("request_service", { p_provider: r.providerId, p_name: r.name, p_email: r.email, p_phone: r.phone, p_place: r.place, p_need: r.need })),
      requestAccount: (a) => save(() => call("client_request_account", { p_client: a.client, p_country: a.country, p_purpose: a.purpose, p_title: a.title, p_place: a.place, p_budget: a.budget })),
      reportDeposit: (account, d) => save(() => call("client_report_deposit", { p_account: account, p_amount: d.amount, p_date: d.date, p_detail: d.detail })),
      answerSpending: (entry, accept) => save(() => call("client_answer_spending", { p_entry: entry, p_accept: accept })),
      replace: () => undefined,
    };
  }, [state, user, userId, refresh, instant]);

  return <Context.Provider value={store}>{children}</Context.Provider>;
};

export const PortfolioProvider = supabase ? LiveProvider : DemoProvider;

// eslint-disable-next-line react-refresh/only-export-components
export const usePortfolio = () => {
  const store = useContext(Context);
  if (!store) throw new Error("usePortfolio needs a PortfolioProvider around it");
  return store;
};
