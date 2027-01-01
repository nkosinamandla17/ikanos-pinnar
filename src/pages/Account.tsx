import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ClientBuild from "@/components/ClientBuild";
import { Balance, Ledger, Stages } from "@/components/Ledger";
import LiveStatus from "@/components/LiveStatus";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { GUIDES, type CaseId } from "@/data/papers";
import { usePortfolio } from "@/hooks/use-portfolio";
import { percentOf } from "@/lib/commission";
import { showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { BUY_STEPS, PURPOSES, STAGES, cash, total, type ClientAccount, type Entry, type Purpose } from "@/lib/sales";
import { RESULTS, stageOf, stagesOf } from "@/lib/works";

const REASONS = GUIDES.find((g) => g.id === "change")!.cases!;

const RequestDialog = ({ start, how, onClose }: { start: Purpose; how: string | null; onClose: () => void }) => {
  const { live, user, data, requestAccount } = usePortfolio();
  const fee = percentOf(data, "account");
  const [busy, setBusy] = useState(false);
  const [purpose, setPurpose] = useState<Purpose>(start);
  const [reason, setReason] = useState<CaseId>(REASONS.find((r) => r.id === how)?.id ?? "sale");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    const sent = await requestAccount({ client: str("client"), email: user?.email ?? str("email").toLowerCase(), country: str("country"), purpose, title: purpose === "transfer" ? `${str("title")} (${REASONS.find((r) => r.id === reason)!.label.toLowerCase()})` : str("title"), place: str("place"), budget: purpose === "build" ? Number(str("budget")) : 0 });
    setBusy(false);
    if (!sent) return;
    toast("Request sent. We'll contact you before the account opens.");
    onClose();
  };
  return (
    <Modal title="Ask for an account" note={live ? "We'll contact you to agree the terms before any money moves." : "Demo form: use made-up details. They're saved in this browser only."} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <SelectField id="purpose" label="What should we do for you?" value={purpose} onChange={(v) => setPurpose(v as Purpose)}>{(Object.keys(PURPOSES) as Purpose[]).map((p) => <option key={p} value={p}>{PURPOSES[p]}</option>)}</SelectField>
        {purpose === "transfer" && <SelectField id="reason" label="Why is it changing?" value={reason} onChange={(v) => setReason(v as CaseId)}>{REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</SelectField>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="client" name="client" label="Full name" autoComplete="name" required pattern=".*\S.*" maxLength={80} />
          {!live && <Field id="client-email" name="email" label="Email" type="email" required maxLength={120} />}
          <Field id="country" name="country" label="Country you live in" autoComplete="country-name" required pattern=".*\S.*" maxLength={60} />
          <Field id="title" name="title" label={purpose === "build" ? "What you want to build" : "Name of the property"} required pattern=".*\S.*" maxLength={60} />
          <Field id="place" name="place" label="Where in Zimbabwe" required pattern=".*\S.*" maxLength={120} />
          {purpose === "build" && <Field id="budget" name="budget" label="Budget (US$)" type="number" min={1} max={100000000} required />}
        </div>
        {fee > 0 && <p className="rounded-xl bg-muted px-4 py-3">Our fee is usually {fee}% on top of each payment we make for you. You see it, and approve it, before any money leaves your account.</p>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Send request</Button></div>
      </form>
    </Modal>
  );
};

const DepositDialog = ({ account, onClose }: { account: ClientAccount; onClose: () => void }) => {
  const { reportDeposit } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const sent = await reportDeposit(account.id, { amount: Number(f.get("amount")), date: String(f.get("date")), detail: String(f.get("detail")).trim() });
    setBusy(false);
    if (!sent) return;
    toast("Noted. It counts towards your balance once we see it in the bank.");
    onClose();
  };
  return (
    <Modal title="Tell us about a deposit" note="This page doesn't move money. Send it from your bank first, then record it here so we can match it." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4"><Field id="amount" name="amount" label="Amount sent (US$)" type="number" min={0.01} max={10000000} step={0.01} required /><Field id="date" name="date" label="Date sent" type="date" max={today()} defaultValue={today()} required /></div>
        <Field id="detail" name="detail" label="Bank reference" required pattern=".*\S.*" maxLength={120} />
        <p className="rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">Check our trust account details by phone before you send money. If someone messages you new bank details, don't pay until you've called us.</p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Record deposit</Button></div>
      </form>
    </Modal>
  );
};

const Account = () => {
  const { live, home, answerSpending } = usePortfolio();
  const [chosen, setChosen] = useState("");
  const [params] = useSearchParams();
  // The change of ownership guide links straight to the form
  const [asking, setAsking] = useState(params.get("ask") === "transfer");
  const [depositing, setDepositing] = useState(false);
  const [busy, setBusy] = useState(false);
  const account = home.accounts.find((a) => a.id === chosen) ?? home.accounts.find((a) => a.status === "open") ?? home.accounts[0];
  // The demo has every client's data, so it shows one client at a time
  const purchases = live ? home.purchases : home.purchases.filter((p) => !account || p.email === account.email);
  const waiting = account ? home.entries.filter((e) => e.accountId === account.id && e.status === "requested") : [];
  const stages = account ? stagesOf(home, account.id) : [];
  /** What the money is for, as far as the inspections can tell */
  const about = (e: Entry) => {
    const m = stages.find((x) => x.id === e.milestoneId);
    if (!m) return stages.length ? { hold: false, tone: "warn" as const, tag: "Not for a finished stage", text: "Nobody has inspected this. Ask what you get for it, and how you'll see that it arrived." } : null;
    const s = stageOf(m, home);
    return s.open ? { hold: false, tone: "good" as const, tag: "Finished and inspected", text: `${RESULTS[s.latest!.result!]} on ${showDate(s.latest!.day)}, by ${s.latest!.inspector}.${s.latest!.result === "conditional" ? ` To put right: ${s.latest!.notes}` : ""}` } : { hold: true, tone: "bad" as const, tag: "On hold", text: "You can approve it after your objection is closed." };
  };
  const answer = async (id: string, accept: boolean) => {
    setBusy(true);
    if (await answerSpending(id, accept)) toast(accept ? "Approved. We can pay it now." : "Declined. Nothing will be paid.");
    setBusy(false);
  };

  return (
    <>
      <PageHead title="My building and property money" action={<>
        {account?.status === "open" && <Button size="lg" onClick={() => setDepositing(true)}><Plus /> Record a deposit</Button>}
        <Button size="lg" variant={account ? "outline" : "default"} onClick={() => setAsking(true)}>{account ? "New account" : "Ask for an account"}</Button>
      </>}>
        We build, look after or transfer your property while you're away. You see every dollar, and we don't pay for anything until you approve it.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        {home.accounts.length > 1 && (
          <SelectField id="account" label={live ? "Account" : "View the demo as"} className="max-w-md" value={account.id} onChange={setChosen}>
            {home.accounts.map((a) => <option key={a.id} value={a.id}>{live ? `${a.title}, ${a.place}` : `${a.client}: ${a.title}`}</option>)}
          </SelectField>
        )}
        {account?.status === "requested" && <p className="rounded-3xl bg-card p-6 text-lg"><strong>{account.title}, {account.place}.</strong> We've received your request and will contact you to agree the terms. Don't send money yet.</p>}
        {account?.status === "open" && (
          <>
            <Section title={`${account.title}, ${account.place}`}><Balance account={account} entries={home.entries} /></Section>
            {waiting.length > 0 && (
              <Section title="Waiting for your approval">
                <Rows>
                  {waiting.map((e) => { const a = about(e); return (
                    <Row key={e.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                      <div>
                        <p className="text-lg"><strong>{cash(total(e))}</strong> for {e.label}</p>
                        <p className="text-muted-foreground">{e.fee ? `${cash(e.amount)} to ${e.detail || "a supplier we'll confirm"}, and our fee of ${cash(e.fee)}` : `To ${e.detail || "a supplier we'll confirm"}`}</p>
                        {e.photo && <img src={e.photo.src} alt={`Quote or photo for ${e.label}`} className="mt-3 max-h-80 rounded-xl" />}
                        {a && <p className="mt-2 flex flex-wrap items-center gap-2"><Tag tone={a.tone}>{a.tag}</Tag><span>{a.text}</span></p>}
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" className="h-11" disabled={busy} aria-label={`Decline ${e.label}`} onClick={() => answer(e.id, false)}>Decline</Button>
                        <Button className="h-11" disabled={busy || a?.hold} aria-label={`Approve ${e.label}`} onClick={() => answer(e.id, true)}><Check /> Approve</Button>
                      </div>
                    </Row>
                  ); })}
                </Rows>
              </Section>
            )}
            {stages.length > 0 ? <ClientBuild key={account.id} account={account} /> : STAGES[account.purpose].length > 0 && <Section title="Progress"><Stages account={account} /></Section>}
            <Ledger account={account} entries={home.entries} action={() => null} />
          </>
        )}
        <Section title="Property I'm buying" action={<Button asChild variant="outline" className="h-11"><Link to="/buy">See what's for sale</Link></Button>}>
          <Rows>
            {purchases.map((p) => {
              const sale = home.sales.find((s) => s.id === p.saleId);
              const next = BUY_STEPS.find(([id]) => !p.done.includes(id));
              return (
                <Row key={p.id} className="md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
                  <div>
                    <h3 className="font-display text-2xl leading-tight">{sale?.name ?? "Property"}</h3>
                    <p className="text-muted-foreground">You offered {money(p.amount)}</p>
                    <p className="mt-2"><Tag tone={p.status === "accepted" ? "good" : p.status === "declined" ? "bad" : "neutral"}>{p.status === "new" ? "Waiting for our reply" : p.status === "accepted" ? "Accepted" : "Declined"}</Tag></p>
                  </div>
                  {p.status === "accepted" && (
                    <div>
                      <ol className="space-y-1">{BUY_STEPS.map(([id, label]) => <li key={id} className={p.done.includes(id) ? "" : "text-muted-foreground"}>{p.done.includes(id) ? "✓" : "○"} {label}<span className="sr-only">{p.done.includes(id) ? ", done" : ", not done"}</span></li>)}</ol>
                      <p className="mt-3 font-semibold">{next ? `Next: ${next[1].toLowerCase()}` : "Finished. The property is yours."}</p>
                    </div>
                  )}
                </Row>
              );
            })}
            {!purchases.length && <Row>{live ? "No offers yet. Offers show here when you use this account's email." : "No offers yet for this client."}</Row>}
          </Rows>
        </Section>
      </div>
      {asking && <RequestDialog start={params.get("ask") === "transfer" ? "transfer" : "build"} how={params.get("how")} onClose={() => setAsking(false)} />}
      {depositing && account && <DepositDialog account={account} onClose={() => setDepositing(false)} />}
    </>
  );
};

export default Account;
