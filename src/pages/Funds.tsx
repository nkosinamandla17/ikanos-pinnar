import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import EntryDialog from "@/components/EntryDialog";
import { Balance, Ledger } from "@/components/Ledger";
import LiveStatus from "@/components/LiveStatus";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { today } from "@/lib/dates";
import { newId } from "@/lib/property";
import { PURPOSES, STAGES, cash, entriesOf, funds, total, type ClientAccount, type Entry, type Purpose } from "@/lib/sales";
import { stageOf, stagesOf } from "@/lib/works";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const AccountDialog = ({ onClose }: { onClose: (id?: string) => void }) => {
  const { add } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [purpose, setPurpose] = useState<Purpose>("build");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = newId("c");
    setBusy(true);
    const saved = await add("accounts", { id, client: text(f, "client"), email: text(f, "email").toLowerCase(), country: text(f, "country"), purpose, title: text(f, "title"), place: text(f, "place"), budget: Number(f.get("budget") ?? 0), stage: 0, status: "open", created: today() });
    setBusy(false);
    if (!saved) return;
    toast("Account opened.");
    onClose(id);
  };
  return (
    <Modal title="Open a client account" note="The client sees it by signing in with this email. It decides who can approve spending, so it can't be changed later." onClose={() => onClose()}>
      <form onSubmit={submit} className="space-y-4">
        <SelectField id="purpose" label="What for?" value={purpose} onChange={(v) => setPurpose(v as Purpose)}>{(Object.keys(PURPOSES) as Purpose[]).map((p) => <option key={p} value={p}>{PURPOSES[p]}</option>)}</SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="client" name="client" label="Client's name" required pattern=".*\S.*" maxLength={80} />
          <Field id="email" name="email" label="Client's email" type="email" required maxLength={120} />
          <Field id="country" name="country" label="Country they live in" required pattern=".*\S.*" maxLength={60} />
          <Field id="title" name="title" label={purpose === "build" ? "What is being built" : "Name of the property"} required pattern=".*\S.*" maxLength={80} />
          <Field id="place" name="place" label="Where" required pattern=".*\S.*" maxLength={120} />
          {purpose === "build" && <Field id="budget" name="budget" label="Budget (US$)" type="number" min={1} max={100000000} required />}
        </div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={() => onClose()}>Cancel</Button><Button className="h-11" disabled={busy}>Open account</Button></div>
      </form>
    </Modal>
  );
};

const Funds = () => {
  const { data, update } = usePortfolio();
  const [chosen, setChosen] = useState("");
  const [opening, setOpening] = useState(false);
  const [entering, setEntering] = useState<Entry["kind"] | null>(null);
  const [busy, setBusy] = useState(false);
  const open = data.accounts.filter((a) => a.status === "open");
  const requests = data.accounts.filter((a) => a.status === "requested");
  useArrival((sent) => { const about = open.find((a) => a.client === sent.find); if (about) setChosen(about.id); });
  const account = open.find((a) => a.id === chosen) ?? open[0];
  const held = funds(data.entries).held;
  const balance = account ? funds(entriesOf(data.entries, account.id)).held : 0;
  /** Nothing is paid for a stage while the client's objection to it is open */
  const onHold = (e: Entry) => { const m = data.milestones.find((x) => x.id === e.milestoneId); return !!m && !stageOf(m, data).open; };
  const run = async (work: () => Promise<boolean>, done: string) => { setBusy(true); if (await work()) toast(done); setBusy(false); };
  const settle = (e: Entry, status: "confirmed" | "paid") => run(() => update("entries", e.id, { status, settled: today() }), status === "paid" ? "Payment recorded." : "Deposit confirmed.");

  return (
    <>
      <PageHead title={`${cash(held)} held for clients`} action={<Button size="lg" onClick={() => setOpening(true)}><Plus /> Open an account</Button>}>
        This is a record of the money, not a bank. Keep the money itself in your trust account, and check that its balance matches this figure.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        {requests.length > 0 && (
          <Section title="New requests">
            <Rows>
              {requests.map((a) => (
                <Row key={a.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                  <div><p><strong>{a.client}</strong>, {a.country}. <a className="underline underline-offset-4" href={`mailto:${a.email}`}>{a.email}</a></p><p className="text-muted-foreground">{PURPOSES[a.purpose]}: {a.title}, {a.place}{a.budget > 0 && `. Budget ${cash(a.budget)}`}</p></div>
                  <Button variant="secondary" className="h-11" disabled={busy} onClick={() => run(async () => { const ok = await update("accounts", a.id, { status: "open" }); if (ok) setChosen(a.id); return ok; }, `Account opened for ${a.client}.`)}>Open account</Button>
                </Row>
              ))}
            </Rows>
          </Section>
        )}
        {account ? (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <SelectField id="account" label="Client" className="w-full max-w-md" value={account.id} onChange={setChosen}>{open.map((a) => <option key={a.id} value={a.id}>{a.client}: {a.title}</option>)}</SelectField>
              {STAGES[account.purpose].length > 0 && !stagesOf(data, account.id).length && <SelectField id="stage" label="Stage" className="w-full max-w-60" value={String(account.stage)} onChange={(v) => update("accounts", account.id, { stage: Number(v) })}>{STAGES[account.purpose].map((s, i) => <option key={s} value={i}>{s}</option>)}</SelectField>}
              <Button variant="outline" className="h-11" onClick={() => setEntering("in")}>Money received</Button>
              <Button variant="secondary" className="h-11" onClick={() => setEntering("out")}>Ask to spend</Button>
            </div>
            <Section title={`${account.title}, ${account.place}`} note={<>{account.client} lives in {account.country}. {account.email}</>} action={account.purpose === "build" && <Button asChild variant="outline" className="h-11"><Link to="/builds" state={{ find: account.client }}>See the building work</Link></Button>}><Balance account={account} entries={data.entries} /></Section>
            <Ledger account={account} entries={data.entries} action={(e) =>
              e.status === "reported" ? <Button variant="secondary" className="h-11" disabled={busy} onClick={() => settle(e, "confirmed")}>Confirm received</Button>
                : e.status === "approved" ? (onHold(e) ? <Tag tone="bad">On hold, client objected</Tag> : total(e) <= balance ? <Button variant="secondary" className="h-11" disabled={busy} onClick={() => settle(e, "paid")}>Record as paid</Button> : <Tag tone="bad">Not enough money held</Tag>) : null} />
          </>
        ) : <p className="rounded-3xl bg-card p-6 text-lg">No open accounts yet. Open one for a client whose build or property you look after.</p>}
      </div>
      {opening && <AccountDialog onClose={(id) => { if (id) setChosen(id); setOpening(false); }} />}
      {entering && account && <EntryDialog account={account} kind={entering} onClose={() => setEntering(null)} />}
    </>
  );
};

export default Funds;
