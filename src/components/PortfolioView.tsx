import { CheckList } from "@/components/BuilderChecks";
import Picture from "@/components/Picture";
import { Section, Tag } from "@/components/kit";
import { isSamplePicture } from "@/lib/pictures";
import { TRADE_CHECKS, WHO, tradeChecks, type PublicTrade } from "@/lib/trades";

/** A service provider's portfolio as visitors see it, below the name */
const PortfolioView = ({ t }: { t: PublicTrade }) => {
  const c = tradeChecks(t.checks);
  const certified = c.list.find((x) => x.id === "training")!.state === "done";
  return (
    <div className="space-y-12">
      {(t.about || t.skills.length > 0) && (
        <div className="space-y-5">
          {t.about && <p className="max-w-[65ch] whitespace-pre-line text-lg">{t.about}</p>}
          {t.skills.length > 0 && <ul aria-label="The work they do" className="flex flex-wrap gap-2">{t.skills.map((s) => <li key={s} className="rounded-full border border-input px-4 py-1.5 font-medium">{s}</li>)}</ul>}
        </div>
      )}
      <Section title="Finished work" note={`${t.jobs.some((j) => j.photos.some(isSamplePicture)) ? "The words are made up, and the photos show other people's work." : "The photos and words are their own."} Each job says who it was for.`}>
        {t.jobs.length ? (
          <ul className="grid gap-6 lg:grid-cols-2">
            {t.jobs.map((j) => (
              <li key={j.id} className="rounded-3xl bg-card p-5 sm:p-7">
                <h3 className="font-display text-2xl leading-tight">{j.title}</h3>
                <p className="mt-1 text-muted-foreground">{[j.place, j.year].filter(Boolean).join(", ")}</p>
                <p className="mt-2"><Tag>{WHO[j.who]}</Tag></p>
                {j.about && <p className="mt-3 whitespace-pre-line">{j.about}</p>}
                {j.photos.length > 0 && <ul className={`mt-4 grid gap-2 ${j.photos.length > 1 ? "grid-cols-2" : ""}`}>{j.photos.map((id, i) => <li key={id}><Picture id={id} alt={j.photos.length > 1 ? `${j.title}, photo ${i + 1} of ${j.photos.length}` : j.title} /></li>)}</ul>}
              </li>
            ))}
          </ul>
        ) : <p>No finished work here yet.</p>}
      </Section>
      {t.training.length > 0 && (
        <Section title="Training and certificates" note={certified ? "We have seen the certificate ourselves." : "This is what they told us. We haven't seen the certificates, so ask to see them."}>
          <ul className="list-disc space-y-1 pl-5 text-lg">{t.training.map((x) => <li key={x}>{x}</li>)}</ul>
        </Section>
      )}
      <Section title="What we have checked" note={c.done ? "These show what was true on that day. They don't promise how the next job turns out." : "Nothing yet. Many people here are just starting out. Ask for the numbers of two people they worked for."}>
        <CheckList checks={t.checks} kinds={TRADE_CHECKS} />
      </Section>
      <Section title="Before you hire anyone">
        <ul className="max-w-[70ch] list-disc space-y-2 pl-5 text-lg">
          {(t.trade === "electrician" || t.trade === "solar") && !certified && <li className="font-semibold">Bad wiring can start a fire or kill. Ask to see a certificate before they touch it.</li>}
          <li>Start with a small job.</li>
          <li>Agree on the work, the price and the day in writing. A WhatsApp message will do.</li>
          <li>Buy the materials yourself, or ask for the receipts.</li>
          <li>Pay for work that is finished, and look at it together first.</li>
        </ul>
      </Section>
    </div>
  );
};

export default PortfolioView;
