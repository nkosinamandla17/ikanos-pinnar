import { useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Balance, Ledger } from "@/components/Ledger";
import LiveStatus from "@/components/LiveStatus";
import { readPhoto } from "@/components/TicketDialog";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { percentOf, share } from "@/lib/commission";
import { today } from "@/lib/dates";
import { newId, type Photo } from "@/lib/property";
import { PURPOSES, STAGES, cash, entriesOf, funds, total, type ClientAccount, type Entry, type Purpose } from "@/lib/sales";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const EntryDialog = ({ account, kind, onClose }: { account: ClientAccount; kind: Entry["kind"]; onClose: () => void }) => {
  const { data, add } = usePortfolio();
  const percent = percentOf(data, "account");
  const [amount, setAmount] = useState("");
  const [ownFee, setOwnFee] = useState<string | null>(null); // until someone types one, the usual share
  const fee = kind === "out" ? ownFee ?? String(share(Number(amount), percent)) : "0";
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto({ src: await readPhoto(file), pin: null });
    } catch {
      toast.error("That file couldn't be read as a photo. Try a JPG or PNG.");
    }
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = kind === "in" ? text(f, "date") : today();
    setBusy(true);
    const saved = await add("entries", {
      id: newId("n"), accountId: account.id, kind, label: text(f, "label"), detail: text(f, "detail"), amount: Number(amount), fee: Number(fee), date,
      status: kind === "in" ? "confirmed" : "requested", settled: kind === "in" ? date : null, photo,
    });
    setBusy(false);
    if (!saved) return;
    toast(kind === "in" ? "Money recorded." : `Request ready for ${account.client} to approve.`);
    onClose();
  };
  return (
    <Modal title={kind === "in" ? "Record money received" : "Ask to spend"} note={kind === "in" ? "Only record money you can see in the trust account. A recorded line can't be changed or deleted." : `${account.client} has to approve this before it can be paid.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="label" name="label" label={kind === "in" ? "What is it?" : "What is it for?"} placeholder={kind === "in" ? "Deposit, or rent collected" : ""} required pattern=".*\S.*" maxLength={100} />
        <Field id="detail" name="detail" label={kind === "in" ? "Bank reference" : "Who will be paid?"} required pattern=".*\S.*" maxLength={120} />
        <div className="grid grid-cols-2 gap-4">
          <Field id="amount" name="amount" label="Amount (US$)" type="number" min={0.01} max={10000000} step={0.01} required value={amount} onChange={(e) => setAmount(e.target.value)} />
          {kind === "out" && <Field id="fee" name="fee" label="Our fee (US$)" type="number" min={0} max={Number(amount) || 0} step={0.01} required value={fee} onChange={(e) => setOwnFee(e.target.value)} />}
          {kind === "in" && <Field id="date" name="date" label="Date received" type="date" max={today()} defaultValue={today()} required />}
        </div>
        {kind === "out" && <p className="text-muted-foreground">{account.client} is asked for {cash(total({ amount: Number(amount), fee: Number(fee) }))} in all. The fee is {percent}% unless you change it. Put 0 for council charges, lawyers and our own fees.</p>}
        {photo
          ? <div className="space-y-2"><img src={photo.src} alt="Chosen file" className="max-h-60 rounded-xl" /><Button type="button" variant="outline" className="h-11" onClick={() => setPhoto(null)}>Remove photo</Button></div>
          : <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm font-medium hover:bg-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"><Camera className="h-4 w-4" aria-hidden /> {kind === "in" ? "Add a photo of the slip (optional)" : "Add a photo of the quote or the work (optional)"}<input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>{kind === "in" ? "Record money" : "Send for approval"}</Button></div>
      </form>
    </Modal>
  );
};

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
              {STAGES[account.purpose].length > 0 && <SelectField id="stage" label="Stage" className="w-full max-w-60" value={String(account.stage)} onChange={(v) => update("accounts", account.id, { stage: Number(v) })}>{STAGES[account.purpose].map((s, i) => <option key={s} value={i}>{s}</option>)}</SelectField>}
              <Button variant="outline" className="h-11" onClick={() => setEntering("in")}>Money received</Button>
              <Button variant="secondary" className="h-11" onClick={() => setEntering("out")}>Ask to spend</Button>
            </div>
            <Section title={`${account.title}, ${account.place}`} note={<>{account.client} lives in {account.country}. {account.email}</>}><Balance account={account} entries={data.entries} /></Section>
            <Ledger account={account} entries={data.entries} action={(e) =>
              e.status === "reported" ? <Button variant="secondary" className="h-11" disabled={busy} onClick={() => settle(e, "confirmed")}>Confirm received</Button>
                : e.status === "approved" ? (total(e) <= balance ? <Button variant="secondary" className="h-11" disabled={busy} onClick={() => settle(e, "paid")}>Record as paid</Button> : <Tag tone="bad">Not enough money held</Tag>) : null} />
          </>
        ) : <p className="rounded-3xl bg-card p-6 text-lg">No open accounts yet. Open one for a client whose build or property you look after.</p>}
      </div>
      {opening && <AccountDialog onClose={(id) => { if (id) setChosen(id); setOpening(false); }} />}
      {entering && account && <EntryDialog account={account} kind={entering} onClose={() => setEntering(null)} />}
    </>
  );
};

export default Funds;
