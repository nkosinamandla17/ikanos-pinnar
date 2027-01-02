import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bookmark, ExternalLink, Mail, Phone, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckedTag } from "@/components/BuilderChecks";
import Choice from "@/components/Choice";
import Filters from "@/components/Filters";
import ServiceRequest from "@/components/ServiceRequest";
import { Tag } from "@/components/kit";
import { PROVIDERS, PROVIDERS_CHECKED, type Provider, type ProviderKind } from "@/data/providers";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useStored } from "@/hooks/use-stored";
import { showDate } from "@/lib/dates";

type Filter = "all" | ProviderKind | "saved";
const link = "font-semibold underline underline-offset-4";
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** One company, with its ways of getting in touch. `question` fills in the email. `onRequest` asks for it through us. */
export const ProviderRow = ({ p, saved, partner = false, badge, onSave, onRequest, question }: { p: Provider; saved?: boolean; partner?: boolean; badge?: ReactNode; onSave?: () => void; onRequest?: () => void; question?: { subject: string; body: string } }) => (
  <li className="grid gap-x-8 gap-y-3 border-b border-border py-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_auto] md:items-center">
    <div>
      <h3 className="font-display text-2xl leading-tight">{p.name}</h3>
      {badge && <p className="my-1">{badge}</p>}
      {partner && <p className="my-1"><Tag tone="good">Partner, pays us commission</Tag></p>}
      <p className="text-muted-foreground">{p.type}, {p.location}</p>
    </div>
    <div>
      <p>{p.why}</p>
      {p.caution && <p className="font-semibold">{p.caution}</p>}
      <p className="text-muted-foreground">{p.specialties.join(", ")}</p>
    </div>
    <div className="flex flex-wrap gap-2 md:max-w-md md:justify-end">
      {onRequest && <Button className="h-11" aria-label={`Send a request for ${p.name}`} onClick={onRequest}><Send /> Send a request</Button>}
      {!partner && p.phone && (
        <Button asChild variant="outline" className="h-11">
          <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`} aria-label={`Call ${p.name}, ${p.phone}`}><Phone /> {p.phone}</a>
        </Button>
      )}
      {!partner && p.email && (
        <Button asChild variant="outline" className="h-11">
          <a href={`mailto:${p.email}${question ? `?subject=${encodeURIComponent(question.subject)}&body=${encodeURIComponent(question.body)}` : ""}`} aria-label={`Email ${p.name}`}><Mail /> Email</a>
        </Button>
      )}
      {p.site && (
        <Button asChild variant={onRequest ? "outline" : "secondary"} className="h-11">
          <a href={p.site} target="_blank" rel="noreferrer" aria-label={`${p.name}, website`}><ExternalLink /> Website</a>
        </Button>
      )}
      {onSave && (
        <Button variant="outline" className="h-11 w-11 px-0" aria-pressed={saved} aria-label={`Save ${p.name}`} title={saved ? "Remove from saved" : "Save"} onClick={onSave}>
          <Bookmark className={saved ? "fill-current" : ""} />
        </Button>
      )}
    </div>
  </li>
);

/** Real companies, on the planner page and on a page of its own */
const Directory = ({ title: Title = "h2" }: { title?: "h1" | "h2" }) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const { partners, builders } = usePortfolio();
  const [asking, setAsking] = useState<Provider | null>(null);
  const [saved, setSaved] = useStored<string[]>("ikainos-saved-providers", [], isIds);

  // Builders we work with come first. Those that aren't in our own list of companies have no website here.
  const all: Provider[] = [
    ...builders.filter((b) => !PROVIDERS.some((p) => p.id === b.id)).map((b): Provider => ({ id: b.id, category: "builder", name: b.name, type: "Builder", location: b.town, specialties: b.works, why: b.about, site: "", phone: b.phone || undefined })),
    ...PROVIDERS,
  ];
  const badgeOf = (p: Provider) => (p.category === "builder" ? <Link to={`/directory/${p.id}`} className="inline-flex min-h-12 items-center gap-2 lg:min-h-9"><CheckedTag checks={builders.find((b) => b.id === p.id)?.checks} /><span className="text-sm underline underline-offset-4">See the checks<span className="sr-only"> on {p.name}</span></span></Link> : undefined);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((p) => {
    const text = [p.name, p.type, p.location, ...p.specialties].join(" ").toLowerCase();
    const inFilter = filter === "all" || (filter === "saved" ? saved.includes(p.id) : p.category === filter);
    return inFilter && words.every((w) => text.includes(w));
  });
  const toggle = (id: string) => setSaved(saved.includes(id) ? saved.filter((s) => s !== id) : [...saved, id]);

  return (
    <section id="directory" aria-labelledby="directory-title" className="bg-background">
      <div className="wrap py-14 lg:py-20">
        <Title id="directory-title" className="font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none">Builders, suppliers, agents and lawyers in Zimbabwe</Title>
        <p className="mt-3 max-w-[68ch] text-lg">
          Established companies, with the reason each one is listed. We don't rate them, and details were last checked on {showDate(PROVIDERS_CHECKED)}.
        </p>
        <p className="mt-3 max-w-[68ch] text-muted-foreground">
          Every builder shows which checks we have done on them ourselves. "Not checked by us" means just that.
        </p>
        <p className="mt-3 max-w-[68ch] text-muted-foreground">
          Send a request here and we pass it on. A company that has agreed to pay us commission when you hire it is marked as a partner. Lawyers never pay us, because their professional rules don't allow it.
        </p>
        <p className="mt-3 max-w-[68ch] text-muted-foreground">
          Before you pay anyone, check that a builder is a member of the <a className={link} href="https://www.cifoz.co.zw" target="_blank" rel="noreferrer">Construction Industry Federation</a>, and that an estate agent is registered with the <a className={link} href="https://www.eac.co.zw" target="_blank" rel="noreferrer">Estate Agents Council</a>. Check a lawyer in the <a className={link} href="https://lawsociety.org.zw/directory/" target="_blank" rel="noreferrer">Law Society directory</a>.
        </p>
        <p className="mt-3 max-w-[68ch] text-muted-foreground">
          Need one person for a smaller job, such as an electrician or a plumber? <Link to="/service-providers" className={`${link} inline-block max-lg:py-2`}>See service providers and the work they have finished</Link>
        </p>
        <Filters className="mt-8 grid grid-cols-[minmax(0,1fr)_34rem] items-end gap-4" label="Search and filter" set={Number(filter !== "all") + Number(!!query.trim())} result={`${shown.length} ${shown.length === 1 ? "company" : "companies"}`} onClear={() => { setQuery(""); setFilter("all"); }}>{(id) => <>
          <div>
            <label htmlFor={`${id}directory-search`} className="mb-1.5 block text-sm font-semibold">Search by name, town or product</label>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id={`${id}directory-search`} type="search" className="h-12 pl-11 text-base" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <Choice legend="Show" name={`${id}directory-filter`} value={filter} onChange={(next) => setFilter(next)} options={[{ value: "all", label: "All" }, { value: "builder", label: "Builders" }, { value: "supplier", label: "Suppliers" }, { value: "agent", label: "Agents" }, { value: "lawyer", label: "Lawyers" }, { value: "saved", label: `Saved (${saved.length})` }]} />
        </>}</Filters>

        {Title === "h1" && <h2 className="sr-only">Listings</h2>}
        <ul className="mt-8 border-t-2 border-secondary" aria-live="polite">
          {shown.map((p) => <ProviderRow key={p.id} p={p} saved={saved.includes(p.id)} partner={partners.includes(p.id)} badge={badgeOf(p)} onSave={() => toggle(p.id)} onRequest={p.category === "lawyer" ? undefined : () => setAsking(p)} />)}
          {shown.length === 0 && (
            <li className="flex flex-wrap items-center justify-between gap-4 py-8 text-lg">
              {filter === "saved" && !query ? "Nothing saved yet. Use the bookmark beside a listing to keep it here." : "No listings match your search."}
              <Button variant="outline" className="h-11" onClick={() => { setQuery(""); setFilter("all"); }}>Show all listings</Button>
            </li>
          )}
        </ul>
      </div>
      {asking && <ServiceRequest company={asking} partner={partners.includes(asking.id)} onClose={() => setAsking(null)} />}
    </section>
  );
};

export default Directory;
