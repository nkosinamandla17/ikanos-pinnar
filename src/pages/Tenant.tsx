import { useEffect, useRef, useState, type FormEvent } from "react";
import { SendHorizontal, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Thread from "@/components/Thread";
import TicketDialog from "@/components/TicketDialog";
import { Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { answer, leaseEnd, leaseFor, rentOn, threadOf, type AssistantAction, type Lease } from "@/lib/property";

interface Message { from: "you" | "assistant"; text: string; action?: AssistantAction; about?: string }
const ACTION_LABEL = { pay: "Pay now", report: "Report it", renew: "See the offer" };
const PROMPTS = ["How much do I owe?", "When is my repair visit?", "My sink is leaking"];

const Chat = ({ lease, onAction }: { lease: Lease; onAction: (a: AssistantAction, text?: string) => void }) => {
  const { home: data } = usePortfolio();
  const [messages, setMessages] = useState<Message[]>([{ from: "assistant", text: "Ask me about rent, repairs or your lease, at any time." }]);
  const [text, setText] = useState("");
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages]);

  const ask = (question: string) => {
    if (!question.trim()) return;
    setMessages((m) => [...m, { from: "you", text: question.trim() }, { from: "assistant", about: question.trim(), ...answer(question, data, lease) }]);
    setText("");
  };
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text); };

  return (
    <div className="flex h-[26rem] flex-col rounded-3xl bg-card p-5">
      <ul ref={list} className="flex-1 space-y-3 overflow-y-auto" aria-live="polite" tabIndex={0} aria-label="Conversation">
        {messages.map((m, i) => (
          <li key={i} className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 ${m.from === "you" ? "ml-auto bg-secondary text-secondary-foreground" : "bg-muted"}`}>
            <p className="break-words">{m.text}</p>
            {m.action && <Button className="mt-2 h-10" onClick={() => onAction(m.action!, m.about)}>{ACTION_LABEL[m.action]}</Button>}
          </li>
        ))}
      </ul>
      <div className="my-3 flex flex-wrap gap-2">
        {PROMPTS.map((p) => <button key={p} type="button" onClick={() => ask(p)} className="min-h-12 rounded-md lg:min-h-9 border border-input bg-card px-3 text-sm hover:bg-accent">{p}</button>)}
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input className="h-11 bg-card text-base" aria-label="Your question" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        <Button className="h-11 w-11 shrink-0 px-0" aria-label="Send" onMouseDown={(e) => e.preventDefault()}><SendHorizontal /></Button>
      </form>
    </div>
  );
};

const Tenant = () => {
  const { live, user, home: data, reportPaid, answerOffer, writeToManager } = usePortfolio();
  const leases = data.units.flatMap((u) => leaseFor(data, u.id) ?? []);
  const [id, setId] = useState(live ? "" : "l2");
  const [dialog, setDialog] = useState<{ kind: AssistantAction; text?: string } | null>(null);
  const lease = leases.find((l) => l.id === id) ?? leases[0];
  if (!lease && live) return <PageHead title="No home linked yet">No current lease uses {user?.email}. Ask your property manager to add you with this exact address.</PageHead>;
  if (!lease) return <PageHead title="No tenants yet">Approve an application and move someone in to see their side.</PageHead>;

  const unit = data.units.find((u) => u.id === lease.unitId)!;
  const day = today();
  const owed = data.payments.filter((p) => p.leaseId === lease.id && !p.paidOn && !p.reportedOn);
  const checking = data.payments.filter((p) => p.leaseId === lease.id && !p.paidOn && p.reportedOn).reduce((s, p) => s + p.amount, 0);
  const total = owed.reduce((s, p) => s + p.amount, 0);
  const history = data.payments.filter((p) => p.leaseId === lease.id && p.paidOn).sort((a, b) => (a.due < b.due ? 1 : -1));
  const repairs = data.tickets.filter((t) => t.unitId === unit.id && t.status !== "done");
  const offer = lease.offer?.status === "sent" ? lease.offer : null;

  const pay = async () => {
    if (!await reportPaid(lease.id)) return;
    toast("Thanks. Your manager will confirm when it arrives.");
    setDialog(null);
  };
  const accept = async () => {
    if (!await answerOffer(lease.id, true)) return;
    toast("Your lease is renewed.");
    setDialog(null);
  };
  const decline = async () => {
    if (!await answerOffer(lease.id, false)) return;
    toast("Offer declined. Your property manager can see that.");
    setDialog(null);
  };

  return (
    <>
      <PageHead
        title={total ? `${money(total)} rent to pay` : checking ? "Waiting for confirmation" : "Your rent is paid"}
        action={total > 0 && <Button size="lg" onClick={() => setDialog({ kind: "pay" })}>Pay rent</Button>}
      >
        {checking > 0 && `You told your manager ${money(checking)} is paid. `}{unit.name}, {unit.address}. {money(rentOn(lease, day))} a month, lease until {showDate(leaseEnd(lease))}.
      </PageHead>
      <div className="wrap pb-14">
        {(!live || leases.length > 1) && <div className="mb-10 max-w-xs"><SelectField id="viewer" label={live ? "Home" : "Demo: view as"} value={lease.id} onChange={setId}>{leases.map((l) => <option key={l.id} value={l.id}>{live ? data.units.find((u) => u.id === l.unitId)?.name : l.tenant}</option>)}</SelectField></div>}
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
          <div className="space-y-12">
            {offer && (
              <div className="rounded-3xl bg-secondary p-6 text-secondary-foreground">
                <h2 className="font-display text-3xl leading-none">Stay another {offer.months} months?</h2>
                <p className="mt-2">{money(offer.rent)} a month, starting when this lease ends.</p>
                <Button className="mt-4 h-11" onClick={() => setDialog({ kind: "renew" })}>See the offer</Button>
              </div>
            )}
            <Section title="Repairs" action={<Button variant="outline" className="h-11" onClick={() => setDialog({ kind: "report" })}><Wrench /> Report a repair</Button>}>
              <Rows>
                {repairs.map((t) => <Row key={t.id} className="sm:grid-cols-[minmax(0,1fr)_auto]"><span>{t.title}</span><span><Tag tone={t.status === "scheduled" ? "good" : "neutral"}>{t.status === "scheduled" && t.visit ? `Visit ${showDate(t.visit)}` : "Received"}</Tag></span></Row>)}
                {!repairs.length && <Row>Nothing open.</Row>}
              </Rows>
            </Section>
            <Section title="Rent paid">
              <Rows>
                {history.map((p) => <Row key={p.id} className="grid-cols-[minmax(0,1fr)_auto]"><span>Due {showDate(p.due)}, paid {showDate(p.paidOn!)}</span><span className="tabular-nums">{money(p.amount)}</span></Row>)}
                {!history.length && <Row>No payments yet.</Row>}
              </Rows>
            </Section>
          </div>
          <div className="space-y-12">
            <Section title="Messages"><Thread key={lease.id} me="tenant" to="your property manager" messages={threadOf(data, lease.id)} onSend={(body) => writeToManager(lease.id, body)} /></Section>
            <Section title="Ask the assistant" note="Quick answers from your own records.">
              <Chat key={lease.id} lease={lease} onAction={(kind, text) => setDialog({ kind, text })} />
            </Section>
          </div>
        </div>
      </div>
      {dialog?.kind === "report" && <TicketDialog leaseId={lease.id} source="tenant" text={dialog.text} onClose={() => setDialog(null)} />}
      {dialog?.kind === "pay" && (
        <Modal title={total ? `Pay ${money(total)}` : "Nothing to pay"} note="Pay your property manager directly, the way you agreed, for example by bank transfer. Then tell them here. This page doesn't take card details or move money." onClose={() => setDialog(null)}>
          <div className="actions"><Button variant="outline" className="h-11" onClick={() => setDialog(null)}>Close</Button>{total > 0 && <Button className="h-11" onClick={pay}>I've paid this</Button>}</div>
        </Modal>
      )}
      {dialog?.kind === "renew" && (
        <Modal title="Your renewal offer" onClose={() => setDialog(null)} note={offer ? `${money(offer.rent)} a month for ${offer.months} months. You pay ${money(rentOn(lease, day))} now. To discuss other terms, contact your property manager before you answer.` : "You've already answered this offer."}>
          {offer && <div className="actions"><Button variant="outline" className="h-11" onClick={decline}>Decline</Button><Button className="h-11" onClick={accept}>Accept and renew</Button></div>}
        </Modal>
      )}
    </>
  );
};

export default Tenant;
