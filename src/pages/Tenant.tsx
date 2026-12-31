import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, SendHorizontal, Wrench } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CopyCode } from "@/components/Code";
import Thread from "@/components/Thread";
import TicketDialog from "@/components/TicketDialog";
import { Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useTenantHome } from "@/hooks/use-tenant-home";
import { showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { answer, isOverdue, leaseEnd, rentOn, threadOf, type AssistantAction, type Lease } from "@/lib/property";
import { showArea } from "@/lib/units";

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

const PARTS = ["home", "rent", "repairs", "messages"] as const;
const more = "inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4";
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-border py-3 last:border-b-0"><dt className="text-muted-foreground">{name}</dt><dd className="font-semibold">{children}</dd></div>;

/** The tenant's side: their home, and a page each for its rent, repairs and messages */
const Tenant = () => {
  const { live, home: data, reportPaid, answerOffer, writeToOwner } = usePortfolio();
  const { part: asked = "home" } = useParams();
  const part = PARTS.find((p) => p === asked);
  const { leases, lease, unit, choose } = useTenantHome();
  const [dialog, setDialog] = useState<{ kind: AssistantAction; text?: string } | null>(null);
  if (!part) return <Navigate to="/tenant" replace />;
  if (!lease || !unit) return live
    ? <PageHead title="No home linked yet">Your home shows here once you open the invitation link from your property owner. Ask them for a link if you don't have one, or for a new one if yours has run out.</PageHead>
    : <PageHead title="No tenant has joined yet" action={<Button asChild size="lg"><Link to="/units">Open the owner's homes</Link></Button>}>Go to the property owner's side, invite a tenant, and open the link they would get.</PageHead>;

  const day = today();
  const mine = data.payments.filter((p) => p.leaseId === lease.id).sort((a, b) => (a.due < b.due ? 1 : -1));
  const unpaid = mine.filter((p) => !p.paidOn);
  const checking = unpaid.filter((p) => p.reportedOn).reduce((s, p) => s + p.amount, 0);
  const total = unpaid.filter((p) => !p.reportedOn).reduce((s, p) => s + p.amount, 0);
  const tickets = data.tickets.filter((t) => t.unitId === unit.id);
  const repairs = tickets.filter((t) => t.status !== "done");
  const fixed = tickets.filter((t) => t.status === "done" && t.created >= lease.terms[0].start).sort((a, b) => ((a.closed ?? "") < (b.closed ?? "") ? 1 : -1));
  const thread = threadOf(data, lease.id);
  const latest = thread.at(-1);
  const offer = lease.offer?.status === "sent" ? lease.offer : null;

  const pay = async () => {
    if (!await reportPaid(lease.id)) return;
    toast("Thanks. The property owner will confirm when it arrives.");
    setDialog(null);
  };
  const accept = async () => {
    if (!await answerOffer(lease.id, true)) return;
    toast("Your lease is renewed.");
    setDialog(null);
  };
  const decline = async () => {
    if (!await answerOffer(lease.id, false)) return;
    toast("Offer declined. The property owner can see that.");
    setDialog(null);
  };

  const payButton = total > 0 && <Button size="lg" onClick={() => setDialog({ kind: "pay" })}>Pay rent</Button>;
  const reportButton = <Button size="lg" variant={part === "home" && total > 0 ? "outline" : "default"} onClick={() => setDialog({ kind: "report" })}><Wrench /> Report a repair</Button>;
  const rentTitle = total ? `${money(total)} rent to pay` : checking ? "Waiting for confirmation" : "Your rent is paid";
  const said = checking > 0 && `You told the property owner that ${money(checking)} is paid. `;
  const open = (
    <Rows>
      {repairs.map((t) => <Row key={t.id} className="sm:grid-cols-[minmax(0,1fr)_auto]"><span>{t.title}</span><span><Tag tone={t.status === "scheduled" ? "good" : "neutral"}>{t.status === "scheduled" && t.visit ? `Visit ${showDate(t.visit)}` : "Received"}</Tag></span></Row>)}
      {!repairs.length && <Row>Nothing is waiting to be fixed.</Row>}
    </Rows>
  );

  return (
    <>
      {part === "home" && <PageHead title={rentTitle} action={<>{reportButton}{payButton}</>}>{said}{unit.name}, {unit.address}.</PageHead>}
      {part === "rent" && <PageHead title={rentTitle} action={payButton}>{said}Rent is {money(rentOn(lease, day))} a month, due on the 1st.</PageHead>}
      {part === "repairs" && <PageHead title={repairs.length ? `${repairs.length} ${repairs.length === 1 ? "repair" : "repairs"} on the way` : "Nothing to repair"} action={reportButton}>Tell the property owner when something breaks. You can see here when someone is coming.</PageHead>}
      {part === "messages" && <PageHead title="Messages">Only you and the property owner can read these.</PageHead>}
      <div className="wrap pb-14">
        {(!live || leases.length > 1) && <div className="mb-10 max-w-xs"><SelectField id="viewer" label={live ? "Home" : "Demo: view as"} value={lease.id} onChange={choose}>{leases.map((l) => <option key={l.id} value={l.id}>{live ? data.units.find((u) => u.id === l.unitId)?.name : l.tenant}</option>)}</SelectField></div>}

        {part === "home" && (
          <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
            <div className="space-y-12">
              {offer && (
                <div className="rounded-3xl bg-secondary p-6 text-secondary-foreground">
                  <h2 className="font-display text-3xl leading-none">Stay another {offer.months} months?</h2>
                  <p className="mt-2">{money(offer.rent)} a month, starting when this lease ends.</p>
                  <Button className="mt-4 h-11" onClick={() => setDialog({ kind: "renew" })}>See the offer</Button>
                </div>
              )}
              <Section title="Your home">
                <dl className="rounded-3xl bg-card px-5 py-1 sm:px-7">
                  <Fact name="Property code"><CopyCode code={unit.code} home={unit.name} /></Fact>
                  <Fact name="Rent a month">{money(rentOn(lease, day))}</Fact>
                  <Fact name="Lease ends">{showDate(leaseEnd(lease))}</Fact>
                  <Fact name="Size">{unit.beds} bed, {unit.baths} bath, {showArea(unit.sqft)}</Fact>
                </dl>
              </Section>
              <Section title="Repairs">{open}</Section>
            </div>
            <div className="space-y-12">
              <Section title="Latest message">
                <div className="rounded-3xl bg-card px-5 py-5 sm:px-7">
                  {latest ? <><p className="line-clamp-3 break-words text-lg">{latest.body}</p><p className="mt-1 text-muted-foreground">{latest.sender === "tenant" ? "From you" : "From the property owner"}, {showDate(latest.sent.slice(0, 10))}</p></> : <p>No messages yet.</p>}
                  <Link to="/tenant/messages" className={`mt-2 ${more}`}>{latest?.sender === "manager" ? "Answer" : "Write to the property owner"}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
                </div>
              </Section>
              <Section title="Ask the assistant" note="Quick answers from your own records.">
                <Chat key={lease.id} lease={lease} onAction={(kind, text) => setDialog({ kind, text })} />
              </Section>
            </div>
          </div>
        )}

        {part === "rent" && (
          <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Section title="Your payments">
              <Rows>
                {mine.map((p) => (
                  <Row key={p.id} className="grid-cols-[minmax(0,1fr)_auto] items-center">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">Due {showDate(p.due)}
                      {p.paidOn ? <Tag tone="good">Paid {showDate(p.paidOn)}</Tag> : p.reportedOn ? <Tag>You said paid {showDate(p.reportedOn)}</Tag> : <Tag tone={isOverdue(p) ? "bad" : "warn"}>{isOverdue(p) ? "Late" : "To pay"}</Tag>}
                    </span>
                    <span className="font-semibold tabular-nums">{money(p.amount)}</span>
                  </Row>
                ))}
                {!mine.length && <Row>No rent has been asked for yet.</Row>}
              </Rows>
            </Section>
            <Section title="How to pay">
              <div className="space-y-3 rounded-3xl bg-card px-5 py-5 sm:px-7">
                <p>Pay the property owner directly, the way you agreed, for example by bank transfer.</p>
                <p>Use your property code as the reference, so they can see which home the money is for:</p>
                <CopyCode code={unit.code} home={unit.name} />
                <p>Then press Pay rent and tell them it's paid. This site doesn't take card details or move money.</p>
              </div>
            </Section>
          </div>
        )}

        {part === "repairs" && (
          <div className="space-y-12">
            <Section title="Waiting">{open}</Section>
            {fixed.length > 0 && <Section title="Finished"><Rows>{fixed.map((t) => <Row key={t.id} className="sm:grid-cols-[minmax(0,1fr)_auto]"><span>{t.title}</span><span className="text-muted-foreground">{t.closed && showDate(t.closed)}</span></Row>)}</Rows></Section>}
          </div>
        )}

        {part === "messages" && <div className="max-w-3xl"><Thread key={lease.id} me="tenant" to="the property owner" messages={thread} onSend={(body) => writeToOwner(lease.id, body)} /></div>}
      </div>
      {dialog?.kind === "report" && <TicketDialog leaseId={lease.id} source="tenant" text={dialog.text} onClose={() => setDialog(null)} />}
      {dialog?.kind === "pay" && (
        <Modal title={total ? `Pay ${money(total)}` : "Nothing to pay"} note="Pay the property owner directly, the way you agreed, for example by bank transfer. Then tell them here. This page doesn't take card details or move money." onClose={() => setDialog(null)}>
          {total > 0 && <p className="flex flex-wrap items-center gap-x-3">Use this as the payment reference: <CopyCode code={unit.code} home={unit.name} /></p>}
          <div className="actions"><Button variant="outline" className="h-11" onClick={() => setDialog(null)}>Close</Button>{total > 0 && <Button className="h-11" onClick={pay}>I've paid this</Button>}</div>
        </Modal>
      )}
      {dialog?.kind === "renew" && (
        <Modal title="Your renewal offer" onClose={() => setDialog(null)} note={offer ? `${money(offer.rent)} a month for ${offer.months} months. You pay ${money(rentOn(lease, day))} now. To discuss other terms, write to the property owner before you answer.` : "You've already answered this offer."}>
          {offer && <div className="actions"><Button variant="outline" className="h-11" onClick={decline}>Decline</Button><Button className="h-11" onClick={accept}>Accept and renew</Button></div>}
        </Modal>
      )}
    </>
  );
};

export default Tenant;
