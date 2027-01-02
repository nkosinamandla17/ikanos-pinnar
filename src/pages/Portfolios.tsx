import { useState, type FormEvent } from "react";
import { ArrowLeft, Copy, Eye, Globe, Plus } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CheckList, CheckedTag, ChecksDialog } from "@/components/BuilderChecks";
import LiveStatus from "@/components/LiveStatus";
import PortfolioEditor, { YouFields, youOf } from "@/components/PortfolioEditor";
import PortfolioView from "@/components/PortfolioView";
import Thread from "@/components/Thread";
import { Area, Buttons } from "@/components/WorkDialogs";
import { Field, Modal, PageHead, Row, Rows, Section, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { copyText } from "@/lib/copy";
import { showDate } from "@/lib/dates";
import { TRADE_CHECKS, TRADE_STATES, asMessages, canSend, changedParts, contentOf, emptyTrade, newTradeId, stepsOf, tradeLine, tradeState, waitsForUs, type Trade } from "@/lib/trades";

const link = "inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4";

const AddDialog = ({ onClose }: { onClose: () => void }) => {
  const { add, data } = usePortfolio();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim().toLowerCase();
    if (email && data.trades.some((t) => t.email === email)) return void toast.error("Someone with that email address already has a portfolio.");
    const you = youOf(f);
    const id = newTradeId(you.name);
    setBusy(true);
    const saved = await add("trades", { ...emptyTrade(id), ...you, email });
    setBusy(false);
    if (saved) navigate(`/portfolios/${id}`);
  };
  return (
    <Modal title="Add a provider" note="For someone who would rather tell you about their work than type it. You fill in the rest on the next page." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <YouFields staff />
        <Field id="email" name="email" label="Their email address (optional)" type="email" maxLength={120} />
        <p className="text-sm text-muted-foreground">Whoever signs in with that address can change the portfolio and answer you.</p>
        <Buttons busy={busy} save="Add" onClose={onClose} />
      </form>
    </Modal>
  );
};

const List = () => {
  const { data } = usePortfolio();
  const [adding, setAdding] = useState(false);
  const waiting = data.trades.filter((t) => t.sent || waitsForUs(t));
  const rest = data.trades.filter((t) => !waiting.includes(t));
  const groups = [["Waiting for you", waiting, "Nobody is waiting."], ["Being made", rest.filter((t) => !t.shown), "Nobody is working on one now."], ["On the website", rest.filter((t) => t.shown), "None yet."]] as const;
  return (
    <>
      <PageHead title="Service providers" action={<Button size="lg" onClick={() => setAdding(true)}><Plus /> Add a provider</Button>}>
        Help electricians, plumbers, builders and others to make a portfolio. Read it, check it, then put it on the website.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        {groups.map(([title, list, none]) => (
          <Section key={title} title={title}>
            <Rows>
              {list.map((t) => {
                const state = tradeState(t);
                const steps = stepsOf(t);
                return (
                  <Row key={t.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                    <div>
                      <h3 className="font-display text-2xl leading-tight">{t.name}</h3>
                      <p className="text-muted-foreground">{tradeLine(t)}</p>
                      <p className="mt-2 flex flex-wrap items-center gap-2"><Tag tone={TRADE_STATES[state].tone}>{TRADE_STATES[state].ours}</Tag>{waitsForUs(t) && <Tag tone="warn">Wrote to you</Tag>}{t.shown ? <CheckedTag checks={t.checks} kinds={TRADE_CHECKS} /> : <span className="text-muted-foreground">{steps.filter((s) => s.done).length} of {steps.length} steps done</span>}</p>
                    </div>
                    <Button asChild variant={title === "Waiting for you" ? "default" : "outline"} className="h-11"><Link to={`/portfolios/${t.id}`} aria-label={`Open ${t.name}`}>Open</Link></Button>
                  </Row>
                );
              })}
              {!list.length && <Row>{none}</Row>}
            </Rows>
          </Section>
        ))}
      </div>
      {adding && <AddDialog onClose={() => setAdding(false)} />}
    </>
  );
};

/** Asks for something to be changed, and gives the portfolio back to its owner */
const BackDialog = ({ t, onClose }: { t: Trade; onClose: () => void }) => {
  const { writeNote, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = String(new FormData(e.currentTarget).get("body")).trim();
    if (!body) return;
    setBusy(true);
    const done = await writeNote(t.id, body, "us") && await update("trades", t.id, { sent: null });
    setBusy(false);
    if (!done) return;
    toast(`${t.name} sees your message at the top of their portfolio.`);
    onClose();
  };
  return (
    <Modal title={`What should ${t.name} change?`} note="Say exactly what is missing, and offer to help." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4"><Area id="body" label="Your message" required maxLength={2000} /><Buttons busy={busy} save="Send" onClose={onClose} /></form>
    </Modal>
  );
};

const One = ({ t }: { t: Trade }) => {
  const { live, data, add, update, remove, writeNote } = usePortfolio();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [open, setOpen] = useState<"checks" | "back" | "hide" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const state = tradeState(t);
  const partner = data.partners.find((p) => p.id === t.id);
  const changed = changedParts(t);
  const close = () => setOpen(null);
  const publish = async () => {
    setBusy(true);
    // They agreed to the commission when they sent it, so that a request can be passed on without asking again
    const agreed = partner || !t.agreed?.percent || await add("partners", { id: t.id, name: t.name, category: "builder", percent: t.agreed.percent, since: t.agreed.on, active: true });
    const done = agreed && await update("trades", t.id, { shown: contentOf(t), sent: null });
    setBusy(false);
    if (done) toast(`${t.name} is on the website.`);
  };
  const hide = async () => { if (await update("trades", t.id, { shown: null })) { toast(`${t.name} is off the website.`); close(); } };
  const forget = async () => { if (await remove("trades", t.id)) { toast(`The portfolio of ${t.name} is deleted.`); navigate("/portfolios", { replace: true }); } };
  const invite = () => copyText(`Good day ${t.name},\n\nYour portfolio on Ikanós Pinnâh is ready for you to look at. Open this link and make an account with the address ${t.email}:\n${location.origin}/login?side=trade&new=1\n\nYou can change your portfolio there and see requests from customers.`, `Message copied. Send it to ${t.name}.`);

  if (params.has("look")) return (
    <div className="wrap pb-14 pt-6 lg:pt-10">
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none">{t.name}</h1>
      <p className="mb-10 mt-3 text-lg text-muted-foreground">{tradeLine(t)}</p>
      <PortfolioView t={t} />
      <div className="dock mt-10"><Button asChild size="lg" variant="outline"><Link to={`/portfolios/${t.id}`}><ArrowLeft /> Back</Link></Button></div>
    </div>
  );
  return (
    <>
      <div className="wrap pt-4"><Link to="/portfolios" className={link}><ArrowLeft className="h-4 w-4" aria-hidden /> Service providers</Link></div>
      <PageHead title={t.name} action={<>
        <Button asChild size="lg" variant="outline"><Link to="?look=1"><Eye /> See how it looks</Link></Button>
        {state !== "shown" && <Button size="lg" disabled={busy || !canSend(t)} onClick={publish}><Globe /> {t.shown ? "Put changes online" : "Put it online"}</Button>}
      </>}>
        <span className="mb-2 flex flex-wrap gap-2"><Tag tone={TRADE_STATES[state].tone}>{TRADE_STATES[state].ours}</Tag><CheckedTag checks={t.checks} kinds={TRADE_CHECKS} /></span>
        {tradeLine(t)}{!canSend(t) && " It can go online once the steps marked Needed are done."}{t.sent && ` Sent on ${showDate(t.sent)}.`}{changed.length > 0 && ` Changed since you last read it: ${changed.join(", ")}.`}
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <div className="flex flex-wrap gap-2">
          {t.sent && <Button variant="outline" className="h-11" onClick={() => setOpen("back")}>Ask for a change</Button>}
          {t.shown && <Button asChild variant="outline" className="h-11"><Link to={`/service-providers/${t.id}`}>Public page</Link></Button>}
          {t.shown && <Button variant="outline" className="h-11" onClick={() => setOpen("hide")}>Take it off the website</Button>}
          <Button variant="outline" className="h-11" onClick={() => setOpen("delete")}>Delete</Button>
        </div>
        <Section title="Messages" note={t.email ? undefined : "They have no email address here, so they can't read this. Add one under “Who you are”, or call them."} action={live && t.email ? <Button variant="outline" className="h-11" onClick={invite}><Copy /> Copy an invitation</Button> : undefined}>
          <Thread me="manager" to={t.name} messages={asMessages(t)} onSend={(body) => writeNote(t.id, body, "us")} />
        </Section>
        <Section title="Their portfolio" note="Fill in a step for them if they ask. They see it at once. Use only what they told you."><PortfolioEditor t={t} staff save={(change) => update("trades", t.id, change)} /></Section>
        <Section title="Checks" note="Visitors see each check with its date, and see just as clearly what isn't checked." action={<Button variant="outline" className="h-11" onClick={() => setOpen("checks")}>Record checks</Button>}><CheckList checks={t.checks} kinds={TRADE_CHECKS} /></Section>
        <Section title="Commission">
          <p className="max-w-[70ch]">{partner?.active ? `They pay you ${partner.percent}% when a customer hires them, agreed on ${showDate(partner.since)}.` : partner ? "Their agreement has ended, so you can't pass requests on to them." : t.agreed ? `They agreed to ${t.agreed.percent}% on ${showDate(t.agreed.on)}. It is recorded when you put the portfolio online.` : "No commission is agreed yet. They agree to it when they send the portfolio. If you fill it in for them, get their yes in writing and record it."}</p>
          <Link to="/commission" state={{ find: t.name }} className={link}>{partner ? "See it on the Commission page" : "Record an agreement"}</Link>
        </Section>
      </div>
      {open === "checks" && <ChecksDialog name={t.name} kinds={TRADE_CHECKS} checks={t.checks} onSave={(checks) => update("trades", t.id, { checks })} onClose={close} />}
      {open === "back" && <BackDialog t={t} onClose={close} />}
      {open === "hide" && <Modal title={`Take ${t.name} off the website?`} note="Customers can't find them any more. Their portfolio stays here." onClose={close}><div className="actions"><Button variant="outline" className="h-11" onClick={close}>Keep it</Button><Button className="h-11" onClick={hide}>Take it off</Button></div></Modal>}
      {open === "delete" && <Modal title={`Delete the portfolio of ${t.name}?`} note="Their words, photos, messages and checks are gone for good. Requests and commission stay." onClose={close}><div className="actions"><Button variant="outline" className="h-11" onClick={close}>Keep it</Button><Button className="h-11" onClick={forget}>Delete for good</Button></div></Modal>}
    </>
  );
};

/** For us: everyone who is making a portfolio, and one of them at a time */
const Portfolios = () => {
  const { data } = usePortfolio();
  const { tradeId } = useParams();
  const t = data.trades.find((x) => x.id === tradeId);
  if (!tradeId) return <List />;
  return t ? <One key={t.id} t={t} /> : <PageHead title="This portfolio is gone"><Link to="/portfolios" className="inline-block font-semibold text-foreground underline underline-offset-4 max-lg:py-2">See the others</Link></PageHead>;
};

export default Portfolios;
