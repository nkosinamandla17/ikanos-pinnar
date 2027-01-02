import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Phone, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckList, CheckedTag } from "@/components/BuilderChecks";
import ServiceRequest from "@/components/ServiceRequest";
import { PageHead, Section, Tag } from "@/components/kit";
import { PROVIDERS, PROVIDERS_CHECKED } from "@/data/providers";
import { usePageHead } from "@/hooks/use-page-head";
import { usePortfolio } from "@/hooks/use-portfolio";
import { showDate } from "@/lib/dates";
import { builderChecks } from "@/lib/works";

const link = "inline-block font-semibold underline underline-offset-4 max-lg:py-3";

/** What we know about one builder, and what we have checked ourselves. The badge in the directory opens this page. */
const BuilderProfile = () => {
  const { builderId } = useParams();
  const { ready, builders, partners } = usePortfolio();
  const [asking, setAsking] = useState(false);
  const listed = PROVIDERS.find((p) => p.id === builderId && p.category === "builder");
  const own = builders.find((b) => b.id === builderId);
  const name = listed?.name ?? own?.name;
  usePageHead(name ? { title: `${name} | Builder in Zimbabwe`, description: `Which checks we have done on ${name}, and how to check a builder yourself.` } : undefined);
  if (!name) return ready ? <PageHead title="This page is gone">This builder isn't listed any more. <Link to="/directory" className={`${link} text-foreground`}>See all builders</Link></PageHead> : <p className="wrap py-20 text-lg" role="status">Loading…</p>;

  const checks = own?.checks ?? {};
  const c = builderChecks(checks);
  const partner = partners.includes(builderId!);
  const phone = listed?.phone || own?.phone;
  return (
    <div className="wrap space-y-14 pb-14 pt-6 lg:pt-10">
      <div>
        <Link to="/directory" className="inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4"><ArrowLeft className="h-4 w-4" aria-hidden /> Builders and agents</Link>
        <h1 className="mt-4 font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none">{name}</h1>
        <p className="mt-3 text-lg text-muted-foreground">{listed ? `${listed.type}, ${listed.location}` : `Builder, ${own!.town}`}</p>
        <p className="mt-3 flex flex-wrap gap-2"><CheckedTag checks={checks} />{partner && <Tag>Partner, pays us commission</Tag>}</p>
        <p className="mt-5 max-w-[65ch] text-lg">{own?.about || listed?.why}</p>
        {listed && <p className="mt-2 text-muted-foreground">Details from their own website, last read on {showDate(PROVIDERS_CHECKED)}.</p>}
        <div className="dock mt-6">
          {!partner && phone && <Button asChild size="lg" variant="outline"><a href={`tel:${phone.replace(/[^+\d]/g, "")}`}><Phone /> {phone}</a></Button>}
          {listed && <Button asChild size="lg" variant="outline"><a href={listed.site} target="_blank" rel="noreferrer"><ExternalLink /> Website</a></Button>}
          <Button size="lg" onClick={() => setAsking(true)}><Send /> Send a request</Button>
        </div>
      </div>

      <Section title="What we have checked" note={c.all ? "We did every check ourselves. They show what was true on that day, and don't promise how the next house turns out." : c.done ? "Some checks aren't done. Ask about them before you pay anything." : "We haven't checked this builder. They're listed because the company exists and can be found, not because we recommend it."}>
        <CheckList checks={checks} />
      </Section>

      <Section title="Past work you can visit">
        {own?.works.length ? <ul className="list-disc space-y-1 pl-5 text-lg">{own.works.map((w) => <li key={w}>{w}</li>)}</ul> : <p className="max-w-[65ch]">None recorded here. Ask for the address of two houses they finished, and go there or send someone you trust.</p>}
      </Section>

      <Section title="Check for yourself">
        <ul className="max-w-[70ch] space-y-3">
          <li>Ask for their membership number, then look them up in the <a className={link} href="https://www.cifoz.co.zw" target="_blank" rel="noreferrer">Construction Industry Federation of Zimbabwe</a>'s list, or call the Zimbabwe Building Contractors Association.</li>
          <li>Ask for the company's registration number, and have it searched at the Companies and Intellectual Property Office of Zimbabwe in Harare.</li>
          <li>Pay for finished stages only, after someone who isn't the builder has inspected them. <Link className={link} to="/build">How that works here</Link></li>
        </ul>
      </Section>
      {asking && <ServiceRequest company={{ id: builderId!, name }} partner={partner} onClose={() => setAsking(false)} />}
    </div>
  );
};

export default BuilderProfile;
