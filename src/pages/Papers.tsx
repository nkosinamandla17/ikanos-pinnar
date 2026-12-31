import { Link, useLocation, useNavigate } from "react-router-dom";
import { ExternalLink, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import { PageHead } from "@/components/kit";
import { GUIDES, PAPERS_CHECKED, SOURCES } from "@/data/papers";
import { useStored } from "@/hooks/use-stored";
import { showDate } from "@/lib/dates";

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

const Papers = () => {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [have, setHave] = useStored<string[]>("ikainos-papers", [], isIds);
  // In the address, so a guide can be linked to and shared
  const params = new URLSearchParams(search);
  const guide = GUIDES.find((g) => g.id === params.get("for")) ?? GUIDES[0];
  const how = guide.cases?.find((c) => c.id === params.get("how")) ?? guide.cases?.[0];
  const papers = guide.papers.filter((p) => !p.when || (how && p.when.includes(how.id)));
  const done = papers.filter((p) => have.includes(p.id)).length;
  const toggle = (id: string) => setHave(have.includes(id) ? have.filter((x) => x !== id) : [...have, id]);

  return (
    <>
      <PageHead title="Papers you need, and where to get them">
        For buying and building in Zimbabwe. Tick off what you have. Your ticks stay in this browser.
      </PageHead>
      <div className="wrap pb-14">
        <div className="max-w-2xl print:hidden">
          <Choice legend="What are you doing?" name="guide" value={guide.id} onChange={(id) => navigate(`/papers?for=${id}`, { replace: true, preventScrollReset: true })} options={GUIDES.map((g) => ({ value: g.id, label: g.label }))} />
        </div>
        <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <section aria-labelledby="guide-title">
            <h2 id="guide-title" className="font-display text-3xl leading-none">{guide.title}</h2>
            <p className="mt-3 max-w-[65ch] text-lg">{guide.intro}</p>
            {guide.cases && how && (
              <div className="mt-6">
                <div className="max-w-2xl print:hidden"><Choice legend="Why is it changing?" name="how" value={how.id} onChange={(id) => navigate(`/papers?for=${guide.id}&how=${id}`, { replace: true, preventScrollReset: true })} options={guide.cases.map((c) => ({ value: c.id, label: c.label }))} /></div>
                <p className="mt-4 max-w-[65ch]" aria-live="polite"><strong>{how.label}.</strong> {how.note}</p>
              </div>
            )}
            <p className="mt-5 font-semibold" aria-live="polite">{done} of {papers.length} ready</p>
            <ul className="mt-3 border-t-2 border-secondary">
              {papers.map((p) => (
                <li key={p.id} className="border-b border-border">
                  <label className="grid cursor-pointer grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 py-5">
                    <input type="checkbox" className="mt-1 h-6 w-6 accent-secondary" checked={have.includes(p.id)} onChange={() => toggle(p.id)} aria-describedby={`${p.id}-more`} />
                    <span className="text-xl font-semibold leading-snug">{p.name}</span>
                    <span id={`${p.id}-more`} className="col-start-2 max-w-[65ch]">
                      <span className="mt-1 block">{p.why}</span>
                      <span className="mt-1 block text-muted-foreground"><strong>Where:</strong> {p.where}</span>
                      {p.warning && <span className="mt-3 block rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">{p.warning}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <aside className="space-y-8 self-start lg:sticky lg:top-24">
            <div className="rounded-3xl bg-card p-6 print:hidden">
              {guide.id === "change" && (
                <div className="mb-6 border-b border-border pb-6">
                  <h2 className="text-xl font-semibold">Want us to handle it?</h2>
                  <p className="mt-2">We collect the papers, work with a conveyancer and show you each step.</p>
                  <Button asChild className="mt-4 h-11"><Link to={`/account?ask=transfer${how ? `&how=${how.id}` : ""}`}>Ask us to help</Link></Button>
                </div>
              )}
              <h2 className="text-xl font-semibold">Not sure about a paper?</h2>
              <p className="mt-2">Ask a lawyer who works in property before you sign or pay.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild className="h-11"><Link to={guide.id === "change" ? "/lawyers?topic=change" : "/lawyers"}>Find a lawyer</Link></Button>
                <Button variant="outline" className="h-11" onClick={() => window.print()}><Printer /> Print</Button>
              </div>
            </div>
            <div>
              <h2 className="font-semibold">Where this comes from</h2>
              <p className="mt-1 text-muted-foreground">Checked {showDate(PAPERS_CHECKED)}. This is general information, not legal advice. Rules change and councils differ, so confirm with yours.</p>
              <ul className="mt-3 lg:space-y-1">
                {SOURCES.map(([name, url]) => <li key={url}><a className="inline-flex min-h-12 items-center gap-2 py-1 underline lg:min-h-9 underline-offset-4" href={url} target="_blank" rel="noreferrer">{name}<ExternalLink className="h-4 w-4 shrink-0" aria-hidden /></a></li>)}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
};

export default Papers;
