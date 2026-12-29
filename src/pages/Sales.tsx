import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { VerifiedTag } from "@/components/Verified";
import { usePortfolio } from "@/hooks/use-portfolio";
import { percentOf } from "@/lib/commission";
import { today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { newId } from "@/lib/property";
import { saleFacts } from "@/lib/sale-view";
import { BUY_STEPS, CHECK_DAYS, FUNDING, TENURES, checksFor, type BuyStep, type CheckId, type Checks, type Purchase, type Sale, type SaleKind, type Tenure } from "@/lib/sales";

const PropertyDialog = ({ sale, onClose }: { sale?: Sale; onClose: () => void }) => {
  const { data, add, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<SaleKind>(sale?.kind ?? "stand");
  const [tenure, setTenure] = useState<Tenure>(sale?.tenure ?? "title");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const n = (k: string) => Number(f.get(k) ?? 0);
    const details = { kind, tenure, name: str("name"), address: str("address"), price: n("price"), beds: n("beds"), baths: n("baths"), area: n("area"), land: n("land"), about: str("about"), commission: str("commission") ? n("commission") : null };
    setBusy(true);
    const saved = sale ? await update("sales", sale.id, details) : await add("sales", { ...details, id: newId("s"), checks: {}, status: "available", listed: false });
    setBusy(false);
    if (!saved) return;
    toast(sale ? "Changes saved." : `${details.name} added. Record its checks, then advertise it.`);
    onClose();
  };
  return (
    <Modal title={sale ? `Edit ${sale.name}` : "Add a property for sale"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {/* Houses and stands need different checks, so the kind is fixed once they've started */}
          {!sale && <SelectField id="kind" label="What is it?" value={kind} onChange={(v) => setKind(v as SaleKind)}><option value="stand">Stand</option><option value="house">House or flat</option></SelectField>}
          <SelectField id="tenure" label="Ownership" value={tenure} onChange={(v) => setTenure(v as Tenure)}>{(Object.keys(TENURES) as Tenure[]).map((t) => <option key={t} value={t}>{TENURES[t]}</option>)}</SelectField>
        </div>
        <Field id="name" name="name" label="Name" required pattern=".*\S.*" maxLength={80} defaultValue={sale?.name} />
        <Field id="address" name="address" label="Suburb and town" required pattern=".*\S.*" maxLength={120} defaultValue={sale?.address} />
        <div className="grid grid-cols-2 gap-4">
          <Field id="price" name="price" label="Price (US$)" type="number" min={1} max={100000000} required defaultValue={sale?.price} />
          <Field id="land" name="land" label="Land (m²)" type="number" min={kind === "stand" ? 1 : 0} max={100000000} required defaultValue={sale?.land} />
          <Field id="commission" name="commission" label="Seller's commission (%)" type="number" min={0} max={50} step={0.01} placeholder={`${percentOf(data, "sale")}, as usual`} defaultValue={sale?.commission ?? undefined} />
          {kind === "house" && <>
            <Field id="area" name="area" label="Floor area (m²)" type="number" min={1} max={100000} required defaultValue={sale?.area} />
            <Field id="beds" name="beds" label="Bedrooms" type="number" min={0} max={30} required defaultValue={sale?.beds} />
            <Field id="baths" name="baths" label="Bathrooms" type="number" min={0} max={30} step={0.5} required defaultValue={sale?.baths} />
          </>}
        </div>
        <div className="space-y-1.5"><Label htmlFor="about">Description</Label><Textarea id="about" name="about" className="bg-card text-base" maxLength={1000} defaultValue={sale?.about} /></div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save</Button></div>
      </form>
    </Modal>
  );
};

const ChecksDialog = ({ sale, onClose }: { sale: Sale; onClose: () => void }) => {
  const { update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [checks, setChecks] = useState<Checks>(sale.checks);
  const change = (id: CheckId, part: { on?: string; ref?: string }) => setChecks((all) => ({ ...all, [id]: { on: "", ...all[id], ...part } }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    // A check without a date hasn't been done
    const saved = await update("sales", sale.id, { checks: Object.fromEntries(Object.entries(checks).filter(([, c]) => c.on)) });
    setBusy(false);
    if (!saved) return;
    toast("Checks saved.");
    onClose();
  };
  return (
    <Modal title={`Checks on ${sale.name}`} note={`Enter a date only for what you've seen yourself. Buyers see the dates, not your notes. After ${CHECK_DAYS} days a check has to be done again.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        {checksFor(sale.kind).map((c) => (
          <fieldset key={c.id} className="border-t border-border pt-4">
            <legend className="float-left font-semibold">{c.label}</legend>
            <p className="clear-both text-muted-foreground">{c.how}</p>
            <div className="mt-2 grid grid-cols-[10rem_minmax(0,1fr)] gap-3">
              <Field id={`${c.id}-on`} label="Date checked" type="date" max={today()} value={checks[c.id]?.on ?? ""} onChange={(e) => change(c.id, { on: e.target.value })} />
              <Field id={`${c.id}-ref`} label="Private note" maxLength={200} value={checks[c.id]?.ref ?? ""} onChange={(e) => change(c.id, { ref: e.target.value })} />
            </div>
          </fieldset>
        ))}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save checks</Button></div>
      </form>
    </Modal>
  );
};

const Sales = () => {
  const { data, update } = usePortfolio();
  const [editing, setEditing] = useState<Sale | "new" | null>(null);
  const [checking, setChecking] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const offers = [...data.purchases].sort((a, b) => Number(a.status === "declined") - Number(b.status === "declined") || (a.created < b.created ? 1 : -1));
  const run = async (work: () => Promise<boolean>) => { setBusy(true); const ok = await work(); setBusy(false); return ok; };

  const answer = (p: Purchase, status: "accepted" | "declined") => run(async () => {
    if (!await update("purchases", p.id, { status })) return false;
    // An accepted offer that falls through puts the property back on the market
    if (status === "accepted" || p.status === "accepted") await update("sales", p.saleId, { status: status === "accepted" ? "offer" : "available" });
    toast(status === "accepted" ? `Offer from ${p.name} accepted.` : `Offer from ${p.name} declined.`);
    return true;
  });
  const step = (p: Purchase, id: BuyStep, on: boolean) => run(async () => {
    const done = on ? [...p.done, id] : p.done.filter((x) => x !== id);
    if (!await update("purchases", p.id, { done })) return false;
    const sold = BUY_STEPS.every(([s]) => done.includes(s));
    if (data.sales.find((s) => s.id === p.saleId)?.status !== (sold ? "sold" : "offer")) await update("sales", p.saleId, { status: sold ? "sold" : "offer" });
    return true;
  });

  return (
    <>
      <PageHead title="Property for sale" action={<Button size="lg" onClick={() => setEditing("new")}><Plus /> Add property</Button>}>
        Record what you've checked on each one. A property shows as verified only when every check is done and recent.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <Section title="Offers">
          <Rows>
            {offers.map((p) => {
              const sale = data.sales.find((s) => s.id === p.saleId);
              const taken = data.purchases.some((x) => x.saleId === p.saleId && x.status === "accepted");
              const finished = p.done.length === BUY_STEPS.length;
              return (
                <Row key={p.id} className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start">
                  <div>
                    <p className="text-lg"><strong>{p.name}</strong> offers <strong>{money(p.amount)}</strong> for {sale?.name ?? "a removed property"}</p>
                    <p className="text-muted-foreground">Asking {money(sale?.price ?? 0)}. {FUNDING[p.funding]}. <a className="underline underline-offset-4" href={`mailto:${p.email}`}>{p.email}</a>, {p.phone}</p>
                    {p.message && <p className="mt-1">“{p.message}”</p>}
                    {p.status !== "new" && <p className="mt-2"><Tag tone={p.status === "accepted" ? "good" : "bad"}>{finished ? "Sold" : p.status === "accepted" ? "Accepted" : "Declined"}</Tag></p>}
                  </div>
                  <div>
                    {p.status === "accepted" && BUY_STEPS.map(([id, label]) => (
                      <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9"><input type="checkbox" className="h-5 w-5 shrink-0 accent-secondary" disabled={busy} checked={p.done.includes(id)} onChange={(e) => step(p, id, e.target.checked)} />{label}</label>
                    ))}
                  </div>
                  <div className="flex gap-2 lg:justify-end">
                    {p.status === "new" && <><Button variant="outline" className="h-11" disabled={busy} onClick={() => answer(p, "declined")}>Decline</Button><Button variant="secondary" className="h-11" disabled={busy || taken} title={taken ? "Another offer is already accepted" : undefined} onClick={() => answer(p, "accepted")}>Accept</Button></>}
                    {p.status === "accepted" && !finished && <Button variant="outline" className="h-11" disabled={busy} onClick={() => answer(p, "declined")}>Sale fell through</Button>}
                  </div>
                </Row>
              );
            })}
            {!offers.length && <Row>No offers yet.</Row>}
          </Rows>
        </Section>
        <Section title="Properties">
          <Rows>
            {data.sales.map((s) => (
              <Row key={s.id} className="md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <div>
                  <h3 className="font-display text-2xl leading-tight">{s.name}</h3>
                  <p className="text-muted-foreground">{s.address}. {saleFacts(s)}</p>
                </div>
                <div>
                  <p>{money(s.price)}, {TENURES[s.tenure].toLowerCase()}</p>
                  <p className="mt-1 flex flex-wrap gap-2"><VerifiedTag sale={s} />{s.status !== "available" && <Tag>{s.status === "sold" ? "Sold" : "Under offer"}</Tag>}</p>
                  {s.status !== "sold" && <label className="mt-1 inline-flex min-h-12 cursor-pointer items-center gap-2 lg:min-h-9"><input type="checkbox" className="h-5 w-5 accent-secondary" checked={s.listed} onChange={(e) => update("sales", s.id, { listed: e.target.checked })} />Advertised to buyers</label>}
                </div>
                <div className="flex flex-wrap gap-2 md:justify-end">
                  <Button variant="outline" className="h-11" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>Edit</Button>
                  {s.listed && s.status !== "sold" && <Button asChild variant="outline" className="h-11"><Link to={`/buy/${s.id}`} aria-label={`See the advert for ${s.name}`}>Advert</Link></Button>}
                  <Button variant="secondary" className="h-11" aria-label={`Checks on ${s.name}`} onClick={() => setChecking(s)}>Checks</Button>
                </div>
              </Row>
            ))}
            {!data.sales.length && <Row>Nothing for sale yet. Add the first house or stand.</Row>}
          </Rows>
        </Section>
      </div>
      {editing && <PropertyDialog sale={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {checking && <ChecksDialog sale={checking} onClose={() => setChecking(null)} />}
    </>
  );
};

export default Sales;
