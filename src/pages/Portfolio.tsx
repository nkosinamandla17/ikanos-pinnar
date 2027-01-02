import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, MessageSquare, Phone, Send, Share2 } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import PortfolioEditor, { YouFields, youOf } from "@/components/PortfolioEditor";
import PortfolioView from "@/components/PortfolioView";
import SendButtons from "@/components/SendButtons";
import Thread from "@/components/Thread";
import { TRADE_ICONS, TradeTiles } from "@/components/TradeIcon";
import TradePapers from "@/components/TradePapers";
import { Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { isTradeKind, useMyTrade, viewAs } from "@/hooks/use-my-trade";
import { usePortfolio } from "@/hooks/use-portfolio";
import { percentOf, share, type Job } from "@/lib/commission";
import { showDate } from "@/lib/dates";
import { cash } from "@/lib/sales";
import { TRADES, TRADE_STATES, aTrade, asMessages, canSend, emptyTrade, newTradeId, ourWord, stepsOf, tradeLine, tradeState, tradePeople, type Trade, type TradeKind } from "@/lib/trades";

const PARTS = ["requests", "help"] as const;
const link = "inline-flex min-h-12 items-center font-semibold underline underline-offset-4 lg:min-h-0";
const linkOf = (t: Trade) => `${location.origin}/service-providers/${t.id}`;

/** The first question, because every trade has its own kind of account */
const ChooseTrade = () => (
  <>
    <PageHead title="What work do you do?">Your account is made for your trade, with the jobs, photos and papers that go with it. Choose the one you do most.</PageHead>
    <div className="wrap pb-14"><TradeTiles className="bg-card hover:outline hover:outline-2 hover:outline-foreground" /></div>
  </>
);

/** Someone who has chosen their trade, but has no portfolio yet */
const Start = ({ kind }: { kind: TradeKind }) => {
  const Icon = TRADE_ICONS[kind];
  const { data, savePortfolio } = usePortfolio();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const you = youOf(new FormData(e.currentTarget));
    const id = newTradeId(you.name);
    setBusy(true);
    const saved = await savePortfolio({ ...emptyTrade(id), ...you });
    setBusy(false);
    if (!saved) return;
    viewAs(id);
    navigate("/portfolio", { replace: true });
    window.scrollTo(0, 0);
    toast("Your portfolio is started. Next, tick the work you do.");
  };
  return (
    <>
      <PageHead title={`Your ${TRADES[kind].label.toLowerCase()} account`}>Show your finished work, and get requests from people who need {aTrade(kind)}. We help you with every step.</PageHead>
      <div className="wrap grid items-start gap-8 pb-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <form onSubmit={submit} className="space-y-4 rounded-3xl bg-card p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3"><span className="grid h-12 w-12 place-items-center rounded-full bg-secondary text-secondary-foreground"><Icon className="h-6 w-6" aria-hidden /></span><h2 className="font-display text-3xl leading-none">First, who are you?</h2></div>
          <YouFields kind={kind} staff={false} />
          <div className="dock pt-2"><Button size="lg" disabled={busy}>Start my portfolio</Button></div>
          <p><Link to="/portfolio?trade=other" className={link}>I do other work</Link></p>
        </form>
        <div>
          <h2 className="font-display text-2xl leading-none">Then</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-lg">
            <li>Tick the work you do, and add photos of jobs you finished.</li>
            <li>Send it to us. We read it, and help you with anything that is missing.</li>
            <li>We put it on the website, and pass on requests from customers.</li>
          </ol>
          <p className="mt-5">Making a portfolio is free. When a customer hires you through us, you pay us {percentOf(data, "service")}% of the agreed price. You see this again before you send anything.</p>
          <h2 className="mt-8 font-display text-2xl leading-none">Photos customers want to see from {tradePeople(kind)}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">{TRADES[kind].photos.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
    </>
  );
};

const SendDialog = ({ t, onClose }: { t: Trade; onClose: () => void }) => {
  const { data, sendPortfolio } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const percent = percentOf(data, "service");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const sent = await sendPortfolio(t.id, percent);
    setBusy(false);
    if (!sent) return;
    toast("Sent. We'll read it and write to you under Help.");
    onClose();
  };
  return (
    <Modal title="Send it to us" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p>We read it first. If something is missing, we write to you under Help. Once it is on the website, everyone can see your name, town, words and photos. Your phone number goes only to customers whose request we pass on.</p>
        {t.agreed ? <p className="rounded-xl bg-muted px-4 py-3">On {showDate(t.agreed.on)} you agreed to a commission of {t.agreed.percent}% of the price when a customer hires you through us. That stays the same.</p>
          : <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted px-4 py-3"><input type="checkbox" required className="mt-0.5 h-6 w-6 shrink-0 accent-black" /><span>When a customer hires me through this website, I pay Ikanós Pinnâh <strong>{percent}% of the agreed price</strong>. On a job of {cash(200)} that is {cash(share(200, percent))}. I agree to this.</span></label>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>{t.agreed ? "Send" : "Agree and send"}</Button></div>
      </form>
    </Modal>
  );
};

const HideDialog = ({ t, onClose }: { t: Trade; onClose: () => void }) => {
  const { hidePortfolio } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const hide = async () => {
    setBusy(true);
    const done = await hidePortfolio(t.id);
    setBusy(false);
    if (!done) return;
    toast("Your page is off the website. Your portfolio is still here.");
    onClose();
  };
  return (
    <Modal title="Take your page off the website?" note="Customers can't find you any more, and the link stops working. Nothing is deleted. To come back, send it to us again." onClose={onClose}>
      <div className="actions"><Button variant="outline" className="h-11" onClick={onClose}>Keep it</Button><Button className="h-11" disabled={busy} onClick={hide}>Take it off</Button></div>
    </Modal>
  );
};

const Mine = ({ t }: { t: Trade }) => {
  const { data, savePortfolio } = usePortfolio();
  const [params] = useSearchParams();
  const [open, setOpen] = useState<"send" | "share" | "hide" | null>(null);
  const state = tradeState(t);
  const steps = stepsOf(t);
  const ready = canSend(t);
  const word = ourWord(t);
  const commission = t.agreed?.percent ?? percentOf(data, "service");

  if (params.has("look")) return (
    <div className="wrap pb-14 pt-6 lg:pt-10">
      <p className="mb-8 rounded-2xl bg-card px-5 py-4">This is how customers see it{state === "shown" ? "" : " once it is on the website"}.</p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none">{t.name}</h1>
      <p className="mb-10 mt-3 text-lg text-muted-foreground">{tradeLine(t)}</p>
      <PortfolioView t={t} />
      <div className="dock mt-10"><Button asChild size="lg" variant="outline"><Link to="/portfolio"><ArrowLeft /> Back to my portfolio</Link></Button></div>
    </div>
  );
  return (
    <>
      <PageHead title={t.name} action={<>
        <Button asChild size="lg" variant="outline"><Link to="?look=1"><Eye /> See how it looks</Link></Button>
        {state === "shown" ? <Button size="lg" onClick={() => setOpen("share")}><Share2 /> Share my page</Button> : state !== "sent" && ready && <Button size="lg" onClick={() => setOpen("send")}><Send /> Send it to us</Button>}
      </>}>
        <span className="mb-2 block"><Tag>{TRADES[t.trade].label} account</Tag> <Tag tone={TRADE_STATES[state].tone}>{TRADE_STATES[state].theirs}</Tag></span>
        {state === "sent" ? `You sent it on ${showDate(t.sent!)}. You can still change things, but then you have to send it again.`
          : state === "shown" ? "Send the link to people you have worked for, and add new jobs as you finish them."
            : state === "changed" ? "Customers see your changes after you send them to us."
              : ready ? "You have done enough to send it. More steps help customers to choose you."
                : `${steps.filter((s) => s.done).length} of ${steps.length} steps done. Finish the ones marked Needed, then send it to us.`}
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        {word && state !== "shown" && <div className="rounded-3xl bg-[#fde9c4] px-5 py-4 text-[#6b3d00] sm:px-7"><p className="font-semibold">We wrote to you</p><p className="mt-1 whitespace-pre-line">{word.body}</p><Link to="/portfolio/help" className={link}>Answer</Link></div>}
        <Section title="Your portfolio" note="Every step is saved on its own, so you can stop and come back."><PortfolioEditor t={t} save={(change) => savePortfolio({ ...t, ...change })} /></Section>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-3xl bg-card p-5 sm:p-7"><h2 className="font-display text-2xl leading-none">Stuck on a step?</h2><p className="mt-2">Write to us. We can write the text with you, choose photos, or fill in a step for you.</p><Link to="/portfolio/help" className={`${link} mt-2`}>Ask for help</Link></section>
          <section className="rounded-3xl bg-card p-5 sm:p-7"><h2 className="font-display text-2xl leading-none">What it costs</h2><p className="mt-2">Nothing until you are hired. Then you pay us {commission}% of the agreed price.{t.agreed ? ` You agreed to this on ${showDate(t.agreed.on)}.` : ""}</p>{t.shown && <button type="button" className={`${link} mt-2`} onClick={() => setOpen("hide")}>Take my page off the website</button>}</section>
        </div>
      </div>
      {open === "send" && <SendDialog t={t} onClose={() => setOpen(null)} />}
      {open === "hide" && <HideDialog t={t} onClose={() => setOpen(null)} />}
      {open === "share" && <Modal title="Share my page" note="Anyone with this link can see it, without an account." onClose={() => setOpen(null)}><p className="break-all rounded-xl bg-muted px-4 py-3">{linkOf(t)}</p><SendButtons subject={`The work of ${t.name}`} text={`See the work I have finished, and ask for me here:\n${linkOf(t)}`} /></Modal>}
    </>
  );
};

const STATUS = { new: ["warn", "We're looking at it"], passed: ["good", "Yours to answer"], hired: ["good", "They hired you"], closed: ["neutral", "Closed"] } as const;

const Requests = ({ t }: { t: Trade }) => {
  const { home } = usePortfolio();
  const order: Job["status"][] = ["passed", "new", "hired"];
  const jobs = home.jobs.filter((j) => j.providerId === t.id && j.status !== "closed").sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.created.localeCompare(a.created));
  return (
    <>
      <PageHead title="Requests from customers">When we pass a request on, you get the customer's name and number here. Call them the same day if you can.</PageHead>
      <div className="wrap space-y-14 pb-14">
        <Rows>
          {jobs.map((j) => (
            <Row key={j.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <p className="mb-1"><Tag tone={STATUS[j.status][0]}>{STATUS[j.status][1]}</Tag></p>
                <h2 className="text-lg font-semibold">{j.need}</h2>
                <p className="text-muted-foreground">{j.place}, asked on {showDate(j.created)}</p>
                {j.status === "new" ? <p className="mt-1">You get their number once we pass this on.</p> : <p className="mt-1">{j.name}, {j.phone}, <span className="break-all">{j.email}</span></p>}
                {j.status === "hired" && j.price !== null && <p className="mt-1">Agreed price: {cash(j.price)}</p>}
              </div>
              {j.status === "passed" && (
                <div className="flex flex-wrap gap-2 max-md:[&>*]:flex-auto">
                  <Button asChild className="h-11"><a href={`tel:${j.phone.replace(/[^+\d]/g, "")}`} aria-label={`Call ${j.name}`}><Phone /> Call</a></Button>
                  <Button asChild variant="outline" className="h-11"><Link to="/portfolio/help" state={{ text: `${j.name} in ${j.place} hired me. The price we agreed is US$ ` }}>They hired me</Link></Button>
                </div>
              )}
            </Row>
          ))}
          {!jobs.length && <Row>{t.shown ? "No requests yet. Share your page with people you have worked for. Their friends need work done too." : "Requests come once your portfolio is on the website."}</Row>}
        </Rows>
        <Section title="A good first job">
          <ul className="max-w-[70ch] list-disc space-y-2 pl-5 text-lg">
            <li>Look at the work before you give a price.</li>
            <li>Agree on the work, the price, who buys the materials and the day, in writing. A WhatsApp message will do.</li>
            <li>Ask for money for materials, not the whole price, before you start. Keep the receipts.</li>
            <li>Take photos before and after, and add them to your portfolio.</li>
            <li>Ask the customer if we may call them. Two calls give you a check on your page.</li>
          </ul>
        </Section>
      </div>
    </>
  );
};

const TOPICS: [string, string][] = [
  ["Write my text", "Please help me to write about my work. I started in this trade because "],
  ["Choose photos", "Please look at my photos and tell me which ones to use."],
  ["Fill it in for me", "Please fill in my portfolio for me. You can call me on "],
  ["Get a certificate", "I would like to take a trade test. What do I need first? "],
  ["First customers", "My portfolio is ready. How do I find my first customers?"],
];

const Help = ({ t }: { t: Trade }) => {
  const { writeNote } = usePortfolio();
  const [params, setParams] = useSearchParams();
  const topic = TOPICS.find(([name]) => name === params.get("about"));
  const sent = (useLocation().state as { text?: string } | null)?.text;
  return (
    <>
      <PageHead title="Ask us for help">Write here as you would on WhatsApp. We answer on this page.</PageHead>
      <div className="wrap space-y-14 pb-14">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Thread key={topic?.[0]} start={topic?.[1] ?? sent} me="tenant" to="Ikanós Pinnâh" messages={asMessages(t)} onSend={async (body) => { const done = await writeNote(t.id, body, "them"); if (done && topic) setParams({}, { replace: true }); return done; }} />
          <div>
            <h2 className="font-display text-2xl leading-none">What we can help with</h2>
            <p className="mt-2 text-muted-foreground">Choose one to start your message.</p>
            <ul className="mt-3 flex flex-wrap gap-2 lg:flex-col">{TOPICS.map(([name]) => <li key={name}><Button variant="outline" className="h-11" aria-pressed={topic?.[0] === name} onClick={() => setParams({ about: name }, { replace: true })}><MessageSquare /> {name}</Button></li>)}</ul>
          </div>
        </div>
        <Section title={`Papers that help ${tradePeople(t.trade)} get work`} note="You can start without them. Customers choose people who have them more easily."><TradePapers trade={t.trade} /></Section>
      </div>
    </>
  );
};

/** A service provider's own side: their portfolio, requests from customers, and help from us */
const Portfolio = () => {
  const { live, home } = usePortfolio();
  const { mine, kind } = useMyTrade();
  const { part } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  if (part && !PARTS.some((p) => p === part)) return <Navigate to="/portfolio" replace />;
  // A trade in the address starts a new account for it, for anyone who doesn't have one
  const wanted = params.get("trade");
  const t = wanted && (!live || !mine) ? undefined : mine;
  const starting = isTradeKind(wanted) ? wanted : wanted ? undefined : kind;
  const show = (id: string) => { viewAs(id); navigate("/portfolio", { replace: true }); };
  const Part = part === "requests" ? Requests : part === "help" ? Help : Mine;
  return (
    <>
      {t ? <Part key={t.id} t={t} /> : starting ? <Start key={starting} kind={starting} /> : <ChooseTrade />}
      {!live && (
        <div className="wrap pb-10"><div className="max-w-md rounded-3xl border border-input p-5"><SelectField id="as-provider" label="View the demo as" value={t?.id ?? "new"} onChange={show}>{home.trades.map((x) => <option key={x.id} value={x.id}>{x.name}, {TRADES[x.trade].label.toLowerCase()} ({TRADE_STATES[tradeState(x)].ours.toLowerCase()})</option>)}<option value="new">Someone new</option></SelectField></div></div>
      )}
    </>
  );
};

export default Portfolio;
