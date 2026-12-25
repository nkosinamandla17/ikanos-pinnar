import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ProviderRow } from "@/components/Directory";
import { Field, PageHead, Section, SelectField } from "@/components/kit";
import { PROVIDERS, PROVIDERS_CHECKED } from "@/data/providers";
import { usePortfolio } from "@/hooks/use-portfolio";
import { showDate } from "@/lib/dates";
import { money } from "@/lib/plan";
import { TENURES } from "@/lib/sales";

const TOPICS = {
  buy: ["Buying a house", "Please act for me in buying this property. I would like a search of the ownership record before I pay anything."],
  stand: ["Checking a stand", "Please check who owns this stand, whether it has a Certificate of Compliance, and whether any order or debt is registered against it."],
  agreement: ["Reading an agreement of sale", "Please read an agreement of sale before I sign it."],
  build: ["Papers for building", "Please advise which papers and approvals I need before I start building."],
  change: ["Changing ownership", "Please advise on changing the ownership of a property into a new name: the papers needed, the taxes and how long it takes."],
  power: ["Power of attorney from abroad", "I live outside Zimbabwe. Please prepare a power of attorney, and tell me how it must be signed and authenticated so the Deeds Registry accepts it."],
  dispute: ["A dispute or suspected fraud", "I need advice about a property dispute."],
} as const;
type Topic = keyof typeof TOPICS;
const LAWYERS = PROVIDERS.filter((p) => p.category === "lawyer");

const Lawyers = () => {
  const { forSale } = usePortfolio();
  const [params] = useSearchParams();
  const [about, setAbout] = useState(params.get("property") ?? "");
  const sale = forSale.find((s) => s.id === about);
  const [topic, setTopic] = useState<Topic | null>(() => { const t = params.get("topic"); return t && Object.hasOwn(TOPICS, t) ? t as Topic : null; });
  const [name, setName] = useState("");
  const [more, setMore] = useState("");
  const chosen = topic ?? (sale?.kind === "stand" ? "stand" : "buy");
  const body = [
    "Good day,", TOPICS[chosen][1],
    sale && `Property: ${sale.name}, ${sale.address}. Asking price ${money(sale.price)}. ${TENURES[sale.tenure]}.`,
    more.trim(), "Please send me your fees in writing, and the name of the conveyancer who would handle this.",
    `Regards,${name.trim() ? `\n${name.trim()}` : ""}`,
  ].filter(Boolean).join("\n\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast("Message copied. Paste it into an email or WhatsApp to the firm.");
    } catch {
      toast.error("Your browser blocked copying. Select the message and copy it yourself.");
    }
  };

  return (
    <>
      <PageHead title="Speak to a property lawyer">
        Law firms in Zimbabwe that handle property transfers. You contact them directly, and what you tell them stays between you and the firm.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <Section title="Prepare your message" note="A clear first message gets a quicker answer and a firmer quote.">
          <div className="grid gap-x-12 gap-y-6 rounded-3xl bg-card p-5 sm:p-8 lg:grid-cols-2">
            <div className="space-y-4">
              <SelectField id="topic" label="What do you need help with?" value={chosen} onChange={(v) => setTopic(v as Topic)}>{(Object.keys(TOPICS) as Topic[]).map((t) => <option key={t} value={t}>{TOPICS[t][0]}</option>)}</SelectField>
              {forSale.length > 0 && <SelectField id="about" label="Property" value={sale ? about : ""} onChange={setAbout}><option value="">Not one listed here</option>{forSale.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>}
              <Field id="lawyer-name" label="Your name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
              <div className="space-y-1.5"><Label htmlFor="more">Anything else they should know</Label><Textarea id="more" className="min-h-24 bg-card text-base" maxLength={1000} value={more} onChange={(e) => setMore(e.target.value)} /></div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex-1">
                <p className="mb-1.5 text-sm font-semibold">Your message</p>
                <p className="whitespace-pre-line rounded-xl bg-muted p-5" aria-live="polite">{body}</p>
              </div>
              <Button className="h-11 self-start" onClick={copy}><Copy /> Copy message</Button>
            </div>
          </div>
        </Section>
        <Section title="Law firms" note={`We don't work with these firms, rate them or earn from them. Details last checked on ${showDate(PROVIDERS_CHECKED)}.`}>
          <ul className="border-t-2 border-secondary">{LAWYERS.map((p) => <ProviderRow key={p.id} p={p} question={{ subject: TOPICS[chosen][0], body }} />)}</ul>
        </Section>
        <Section title="Before you hire one">
          <ul className="max-w-[70ch] list-disc space-y-2 pl-5 text-lg">
            <li>Find the lawyer by name in the <a className="font-semibold underline underline-offset-4" href="https://lawsociety.org.zw/directory/" target="_blank" rel="noreferrer">Law Society's 2026 directory <ExternalLink className="inline h-4 w-4" aria-hidden /></a>. Licences are renewed every year, and only someone listed as a conveyancer may transfer property.</li>
            <li>See if they are on the list of <a className="font-semibold underline underline-offset-4" href="https://lawsociety.org.zw/de-registered-lawyers/" target="_blank" rel="noreferrer">suspended and de-registered lawyers <ExternalLink className="inline h-4 w-4" aria-hidden /></a>.</li>
            <li>Use your own lawyer, not the seller's or the agent's.</li>
            <li>Pay only into the firm's trust account. Confirm its details by phoning the office.</li>
          </ul>
        </Section>
      </div>
    </>
  );
};

export default Lawyers;
