import { useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field, Modal, Section, SelectField, Tag } from "@/components/kit";
import { CheckList, VerifiedTag } from "@/components/Verified";
import { usePageHead } from "@/hooks/use-page-head";
import { usePortfolio } from "@/hooks/use-portfolio";
import { money } from "@/lib/plan";
import { saleFacts, salePicture } from "@/lib/sale-view";
import { BUY_STEPS, FUNDING, TENURES, verification, type Funding, type Sale } from "@/lib/sales";

const OfferDialog = ({ sale, onClose }: { sale: Sale; onClose: () => void }) => {
  const { live, user, makeOffer } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [funding, setFunding] = useState<Funding>("cash");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    const sent = await makeOffer({ saleId: sale.id, name: str("name"), email: str("email").toLowerCase(), phone: str("phone"), amount: Number(str("amount")), funding, message: str("message") });
    setBusy(false);
    if (!sent) return;
    toast("Offer sent. Follow it under My account.");
    onClose();
  };
  return (
    <Modal title="Make an offer" note={live ? "Our sales staff will reply. To follow the sale online, create an account with the same email." : "Demo form: use made-up details. They're saved in this browser only."} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="offer-name" name="name" label="Full name" autoComplete="name" required pattern=".*\S.*" maxLength={80} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="offer-email" name="email" label="Email" type="email" autoComplete="email" required maxLength={120} defaultValue={user?.email} />
          <Field id="offer-phone" name="phone" label="Phone, with country code" type="tel" autoComplete="tel" required minLength={5} maxLength={40} />
          <Field id="offer-amount" name="amount" label="Your offer (US$)" type="number" min={1} max={100000000} required defaultValue={sale.price} />
          <SelectField id="offer-funding" label="How you'll pay" value={funding} onChange={(v) => setFunding(v as Funding)}>{(Object.keys(FUNDING) as Funding[]).map((k) => <option key={k} value={k}>{FUNDING[k]}</option>)}</SelectField>
        </div>
        <div className="space-y-1.5"><Label htmlFor="offer-message">Message (optional)</Label><Textarea id="offer-message" name="message" className="bg-card text-base" maxLength={1000} /></div>
        <p>This doesn't commit you to buying, and there's nothing to pay now. Pay only after you've signed an agreement of sale, into your conveyancer's trust account.</p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Send offer</Button></div>
      </form>
    </Modal>
  );
};

const Property = () => {
  const { saleId } = useParams();
  const { forSale, ready, live } = usePortfolio();
  const [offering, setOffering] = useState(false);
  const sale = forSale.find((s) => s.id === saleId);
  const search = (useLocation().state as { search?: string } | null)?.search ?? "";
  usePageHead(sale ? { title: `${sale.name}, ${sale.address} | Ikanós Pinnâh`, description: sale.about || saleFacts(sale) } : ready ? { index: false } : undefined);
  const back = <Link to={{ pathname: "/buy", search }} className="inline-flex min-h-12 items-center gap-2 underline underline-offset-4"><ArrowLeft className="h-4 w-4" aria-hidden />All properties</Link>;
  if (!sale) return <div className="wrap py-14">{ready ? <h1 className="mb-4 font-display text-4xl leading-tight">This property is no longer for sale</h1> : <p className="mb-4 text-lg" role="status">Loading…</p>}{back}</div>;
  const facts = [["Price", money(sale.price)], ["Size", saleFacts(sale)], ["Ownership", TENURES[sale.tenure]], ["Place", sale.address]];

  return (
    <div className="wrap pb-14 pt-2">
      {back}
      <div className="mt-3 grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <figure>
          <img {...salePicture(sale)} sizes="(min-width: 1024px) 40rem, 100vw" alt="" className="h-72 w-full rounded-[2rem] object-cover sm:h-[28rem]" />
          <figcaption className="mt-2 text-sm text-muted-foreground">{live ? "Example picture. Visit before you decide." : "Sample property with an example picture. It isn't really for sale."}</figcaption>
        </figure>
        <div className="self-center">
          <p className="flex flex-wrap gap-2"><VerifiedTag sale={sale} />{sale.status === "offer" && <Tag>Under offer</Tag>}</p>
          <h1 className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.5rem)] leading-none">{sale.name}</h1>
          <p className="mt-4 max-w-[56ch] text-lg">{sale.about}</p>
          <dl className="mt-6 border-t border-border">
            {facts.map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_minmax(0,1fr)] border-b border-border py-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
          {sale.tenure === "cession" && <p className="mt-4 rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">A cession is a contract with the council, not registered ownership. Ask a lawyer what it lets you do, and when a title deed will follow.</p>}
          <div className="dock mt-6">
            <Button className="h-12 px-6 text-base" disabled={sale.status !== "available"} onClick={() => setOffering(true)}>{sale.status === "available" ? "Make an offer" : "Under offer"}</Button>
            <Button asChild variant="outline" className="h-12 px-6 text-base"><Link to={`/lawyers?property=${sale.id}`}>Ask a lawyer</Link></Button>
          </div>
        </div>
      </div>
      <div className="mt-14 space-y-14">
        <Section title={verification(sale).verified ? "What we checked" : "Checks so far"}><CheckList sale={sale} /></Section>
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
          <Section title="How the sale works">
            <ol className="list-decimal space-y-2 pl-5 text-lg marker:font-semibold">
              <li>You make an offer and we reply.</li>
              {BUY_STEPS.map(([id, label]) => <li key={id}>{label}</li>)}
            </ol>
          </Section>
          <Section title="Budget for more than the price">
            <p className="max-w-[60ch] text-lg">Buyers also pay stamp duty and the conveyancer's fee. Rates differ by price and change, so ask your conveyancer for a written quote before you agree a price. Our commission comes from the seller, not from you.</p>
            <p className="mt-5 flex flex-wrap gap-2">
              <Button asChild variant="outline" className="h-11"><Link to={`/papers?for=${sale.kind}`}>Papers you need</Link></Button>
              {sale.kind === "stand" && <Button asChild variant="outline" className="h-11"><Link to="/planner">Plan a house for it</Link></Button>}
            </p>
          </Section>
        </div>
      </div>
      {offering && <OfferDialog sale={sale} onClose={() => setOffering(false)} />}
    </div>
  );
};

export default Property;
