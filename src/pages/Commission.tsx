import { useState, type FormEvent } from "react";
import { Copy, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import LiveStatus from "@/components/LiveStatus";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { PROVIDERS } from "@/data/providers";
import { usePortfolio } from "@/hooks/use-portfolio";
import { SOURCES, SOURCE_IDS, percentOf, share, sumOf, type Commission as Line, type Job, type Partner, type Source } from "@/lib/commission";
import { showDate, today } from "@/lib/dates";
import { saveSheet } from "@/lib/save";
import { cash } from "@/lib/sales";

/** Lawyers may not pay commission, so they can't be chosen */
const COMPANIES = PROVIDERS.filter((p) => p.category !== "lawyer");
const STATUS = { due: "To collect", received: "Received", waived: "Not charged" } as const;
const JOB = { new: ["warn", "New"], passed: ["neutral", "Passed on"], hired: ["good", "Hired"], closed: ["neutral", "Closed"] } as const;

const copy = async (text: string, done: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
    return true;
  } catch {
    toast.error("Your browser blocked copying. Check its clipboard permission and try again.");
    return false;
  }
};

const RatesForm = () => {
  const { data, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    let saved = true;
    for (const id of SOURCE_IDS) {
      const percent = Number(f.get(id));
      if (percent !== percentOf(data, id)) saved = await update("rates", id, { percent }) && saved;
    }
    setBusy(false);
    if (saved) toast("Rates saved. Commission already recorded stays as it was.");
  };
  return (
    <form onSubmit={submit} className="rounded-3xl bg-card p-5 sm:p-7">
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {SOURCE_IDS.map((id) => (
          <div key={id} className="flex flex-col justify-between gap-2">
            <Field key={percentOf(data, id)} id={`rate-${id}`} name={id} label={`${SOURCES[id].label} (%)`} type="number" min={0} max={50} step={0.01} required defaultValue={percentOf(data, id)} aria-describedby={`rate-${id}-note`} />
            <p id={`rate-${id}-note`} className="flex-1 text-sm text-muted-foreground">{SOURCES[id].note}</p>
          </div>
        ))}
      </div>
      <Button variant="secondary" className="mt-6 h-11" disabled={busy}>Save rates</Button>
    </form>
  );
};

const AgreementDialog = ({ company, onClose }: { company?: string; onClose: () => void }) => {
  const { data, add, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState(company ?? "");
  const old = data.partners.find((p) => p.id === id);
  const companies = [...data.trades.map((t) => ({ id: t.id, name: t.name, category: "builder" as const })), ...data.builders.filter((b) => !PROVIDERS.some((p) => p.id === b.id)).map((b) => ({ id: b.id, name: b.name, category: "builder" as const })), ...COMPANIES];
  const chosen = companies.find((p) => p.id === id);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const terms = { percent: Number(f.get("percent")), since: String(f.get("since")), active: true };
    setBusy(true);
    const saved = old ? await update("partners", id, terms) : await add("partners", { id, name: chosen!.name, category: chosen!.category as Partner["category"], ...terms });
    setBusy(false);
    if (!saved) return;
    toast(`Agreement with ${old?.name ?? chosen!.name} recorded.`);
    onClose();
  };
  return (
    <Modal title="Record an agreement" note="Only record what the company has agreed to in writing. Visitors then see that it pays you commission." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="company" className="text-sm font-medium">Company</label>
          <select id="company" required disabled={!!company} value={id} onChange={(e) => setId(e.target.value)} className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground lg:h-11">
            <option value="">Choose a company</option>
            {old && !chosen && <option value={old.id}>{old.name}</option>}
            {companies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className="text-sm text-muted-foreground">Lawyers aren't in this list. Their professional rules don't let them share fees with you.</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field key={id} id="percent" name="percent" label="Commission (%)" type="number" min={0.01} max={50} step={0.01} required defaultValue={old?.percent ?? (percentOf(data, "service") || undefined)} />
          <Field id="since" name="since" label="Date agreed" type="date" max={today()} defaultValue={today()} required />
        </div>
        {(chosen ?? old)?.category === "agent" && <p className="rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">Ask the Estate Agents Council first whether this agent may share commission with you.</p>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save agreement</Button></div>
      </form>
    </Modal>
  );
};

const HiredDialog = ({ job, partner, onClose }: { job: Job; partner: Partner; onClose: () => void }) => {
  const { update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const saved = await update("jobs", job.id, { status: "hired", price: Number(price) });
    setBusy(false);
    if (!saved) return;
    toast(`${cash(share(Number(price), partner.percent))} commission added.`);
    onClose();
  };
  return (
    <Modal title={`${job.name} hired ${partner.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="price" label="Price they agreed (US$)" type="number" min={1} max={100000000} step={0.01} required value={price} onChange={(e) => setPrice(e.target.value)} />
        <p aria-live="polite">Your commission at {partner.percent}%: <strong>{cash(share(Number(price), partner.percent))}</strong></p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Add commission</Button></div>
      </form>
    </Modal>
  );
};

const Commission = () => {
  const { data, update } = usePortfolio();
  const [status, setStatus] = useState<Line["status"]>("due");
  const [source, setSource] = useState<Source | "all">("all");
  const [agreeing, setAgreeing] = useState<{ company?: string } | null>(null);
  const [hiring, setHiring] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const year = today().slice(0, 4);
  const received = sumOf(data.commissions.filter((c) => c.settled?.startsWith(year)), "received");
  const lines = data.commissions.filter((c) => c.status === status && (source === "all" || c.source === source)).sort((a, b) => (b.settled ?? b.date).localeCompare(a.settled ?? a.date));
  const order: Job["status"][] = ["new", "passed", "hired", "closed"];
  const jobs = [...data.jobs].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.created.localeCompare(a.created));
  const partnerOf = (id: string) => data.partners.find((p) => p.id === id && p.active);
  const nameOf = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? data.partners.find((p) => p.id === id)?.name ?? data.builders.find((b) => b.id === id)?.name ?? data.trades.find((t) => t.id === id)?.name ?? id;
  const run = async (work: () => Promise<boolean>) => { setBusy(true); const ok = await work(); setBusy(false); return ok; };

  // Until a company has agreed, it isn't told who the customer is
  const askAgreement = (j: Job) => copy([
    "Good day,", `A customer of Ikanós Pinnâh asked for ${nameOf(j.providerId)}.`, `Place: ${j.place}\nWork: ${j.need}`,
    `We ask for a commission of ${percentOf(data, "service")}% of the agreed price if they hire you. If you accept, please confirm it in writing and we'll send you their contact details.`, "Regards,\nIkanós Pinnâh",
  ].join("\n\n"), `Message copied. Send it to ${nameOf(j.providerId)}, then record their answer.`);
  const passOn = async (j: Job, partner: Partner) => {
    const text = ["Good day,", `A customer of Ikanós Pinnâh asked for ${partner.name}.`, `Name: ${j.name}\nPhone: ${j.phone}\nEmail: ${j.email}\nPlace: ${j.place}\nWork: ${j.need}`,
      `Please tell us the price once they hire you. As agreed, our commission is ${partner.percent}% of it.`, "Regards,\nIkanós Pinnâh"].join("\n\n");
    if (await copy(text, `Message copied. Send it to ${partner.name}.`) && j.status === "new") await run(() => update("jobs", j.id, { status: "passed" }));
  };
  const invoice = (c: Line) => copy([
    "Good day,", `Commission of ${cash(c.amount)} is due to Ikanós Pinnâh.`, `For: ${c.detail}\nAmount it is based on: ${cash(c.base)}\nRate: ${c.percent}%\nDate: ${showDate(c.date)}`,
    "Please phone us to confirm our bank details before you pay.", "Regards,\nIkanós Pinnâh",
  ].join("\n\n"), "Payment request copied. Paste it into an email or WhatsApp.");
  const settle = async (c: Line, next: "received" | "waived") => {
    if (!await run(() => update("commissions", c.id, { status: next, settled: next === "received" ? today() : null }))) return;
    toast(next === "received" ? `${cash(c.amount)} recorded as received.` : "This commission won't be charged.", { action: { label: "Undo", onClick: () => update("commissions", c.id, { status: "due", settled: null }) } });
  };
  const save = () => {
    const rows = [["Date", "From", "Paid by", "For", "Based on (US$)", "Rate (%)", "Commission (US$)", "Status", "Received on"],
      ...lines.map((c) => [c.date, SOURCES[c.source].label, c.payer, c.detail, c.base, c.percent, c.amount, STATUS[c.status], c.settled ?? ""])];
    saveSheet(`ikanos-pinnah-commission-${today()}`, rows);
  };

  return (
    <>
      <PageHead title={`${cash(sumOf(data.commissions, "due"))} commission to collect`} action={<Button size="lg" onClick={() => setAgreeing({})}><Plus /> Record an agreement</Button>}>
        {cash(received)} received this year. This page works out what you're owed, but it doesn't take payments. Ask for the money, then record it when it reaches your bank.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        <Section title="Requests for companies" note="People who asked for a builder, supplier or agent through the site.">
          <Rows>
            {jobs.map((j) => {
              const partner = partnerOf(j.providerId);
              const open = j.status === "new" || j.status === "passed";
              const [tone, label] = JOB[j.status];
              return (
                <Row key={j.id} className="lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <p className="text-lg"><strong>{j.name}</strong> asked for <strong>{nameOf(j.providerId)}</strong></p>
                    <p>{j.need}</p>
                    <p className="text-muted-foreground">{j.place}, {showDate(j.created)}. <a className="underline underline-offset-4" href={`mailto:${j.email}`}>{j.email}</a>, {j.phone}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2"><Tag tone={tone}>{label}</Tag>{j.price !== null && <span>for {cash(j.price)}</span>}{open && !partner && <Tag tone="bad">No commission agreed yet</Tag>}</p>
                  </div>
                  {j.status === "hired" && !data.commissions.some((c) => c.id === `service-${j.id}` && c.status === "received") && (
                    <Button variant="outline" className="h-11" disabled={busy} onClick={() => run(() => update("jobs", j.id, { status: "passed", price: null }))}>Undo hire</Button>
                  )}
                  {open && (
                    <div className="flex flex-wrap gap-2 max-lg:[&>*]:flex-auto lg:justify-end">
                      <Button variant="outline" className="h-11" disabled={busy} onClick={() => run(() => update("jobs", j.id, { status: "closed" }))}>Close</Button>
                      {partner ? <>
                        <Button variant={j.status === "new" ? "secondary" : "outline"} className="h-11" disabled={busy} onClick={() => passOn(j, partner)}><Copy /> {j.status === "new" ? "Pass on" : "Copy again"}</Button>
                        {j.status === "passed" && <Button variant="secondary" className="h-11" disabled={busy} onClick={() => setHiring(j)}>They were hired</Button>}
                      </> : <>
                        <Button variant="outline" className="h-11" onClick={() => askAgreement(j)}><Copy /> Ask for commission</Button>
                        <Button variant="secondary" className="h-11" onClick={() => setAgreeing({ company: j.providerId })}>They agreed</Button>
                      </>}
                    </div>
                  )}
                </Row>
              );
            })}
            {!jobs.length && <Row>No requests yet. They come from the “Send a request” buttons on Builders and agents, and on the pages of service providers.</Row>}
          </Rows>
        </Section>
        <Section title="Commission" note="Added automatically when a sale is finished, rent is recorded, a company is hired or a client's payment is made. Fees on client accounts are taken from the client's trust money, so move them to your own business account." action={lines.length > 0 && <Button variant="outline" className="h-11" onClick={save}><Download /> Download (CSV)</Button>}>
          <div className="mb-5 grid max-w-xl gap-4 sm:grid-cols-2">
            <SelectField id="line-status" label="Show" value={status} onChange={(v) => setStatus(v as Line["status"])}>{(Object.keys(STATUS) as Line["status"][]).map((s) => <option key={s} value={s}>{STATUS[s]} ({cash(sumOf(data.commissions, s))})</option>)}</SelectField>
            <SelectField id="line-source" label="From" value={source} onChange={(v) => setSource(v as Source | "all")}><option value="all">Everything</option>{SOURCE_IDS.map((s) => <option key={s} value={s}>{SOURCES[s].label}</option>)}</SelectField>
          </div>
          <Rows>
            {lines.map((c) => (
              <Row key={c.id} className="md:grid-cols-[minmax(0,1fr)_auto_auto]">
                <div>
                  <p className="font-semibold">{c.detail}</p>
                  <p className="text-muted-foreground">{c.percent}% of {cash(c.base)}, from {c.payer === "The seller" || c.payer === "The landlord" ? c.payer.toLowerCase() : c.payer}. {c.settled ? `Received ${showDate(c.settled)}` : showDate(c.date)}</p>
                </div>
                <p className="text-xl font-semibold tabular-nums">{cash(c.amount)}</p>
                {c.status === "due" && (
                  <div className="flex flex-wrap gap-2 max-md:[&>*]:flex-auto md:justify-end">
                    <Button variant="ghost" className="h-11" disabled={busy} aria-label={`Don't charge for ${c.detail}`} onClick={() => settle(c, "waived")}>Don't charge</Button>
                    <Button variant="outline" className="h-11" aria-label={`Copy payment request for ${c.detail}`} onClick={() => invoice(c)}><Copy /> Payment request</Button>
                    <Button variant="secondary" className="h-11" disabled={busy} aria-label={`Received commission for ${c.detail}`} onClick={() => settle(c, "received")}>Received</Button>
                  </div>
                )}
              </Row>
            ))}
            {!lines.length && <Row>Nothing here.</Row>}
          </Rows>
        </Section>
        <Section title="Usual rates" note="Used unless you agree something else with a seller, a company or a client. A change applies from now on."><RatesForm /></Section>
        <Section title="Companies that pay commission" note="Visitors see that these companies pay you, but not how much.">
          <Rows>
            {data.partners.map((p) => (
              <Row key={p.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-muted-foreground">{p.active ? `${p.percent}% since ${showDate(p.since)}` : "Agreement ended"}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="h-11" aria-label={`Change the agreement with ${p.name}`} onClick={() => setAgreeing({ company: p.id })}>{p.active ? "Change" : "Start again"}</Button>
                  {p.active && <Button variant="outline" className="h-11" disabled={busy} aria-label={`End the agreement with ${p.name}`} onClick={() => run(() => update("partners", p.id, { active: false }))}>End</Button>}
                </div>
              </Row>
            ))}
            {!data.partners.length && <Row>None yet. Ask a company to agree in writing, then record it here.</Row>}
          </Rows>
        </Section>
      </div>
      {agreeing && <AgreementDialog company={agreeing.company} onClose={() => setAgreeing(null)} />}
      {hiring && partnerOf(hiring.providerId) && <HiredDialog job={hiring} partner={partnerOf(hiring.providerId)!} onClose={() => setHiring(null)} />}
    </>
  );
};

export default Commission;
