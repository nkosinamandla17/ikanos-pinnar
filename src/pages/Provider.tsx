import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckedTag } from "@/components/BuilderChecks";
import PortfolioView from "@/components/PortfolioView";
import ServiceRequest from "@/components/ServiceRequest";
import { PageHead, Tag } from "@/components/kit";
import { usePageHead } from "@/hooks/use-page-head";
import { usePortfolio } from "@/hooks/use-portfolio";
import { TRADES, TRADE_CHECKS, tradeLine } from "@/lib/trades";

/** One service provider's page. They can send its link to anyone. */
const Provider = () => {
  const { tradeId } = useParams();
  const { ready, live, trades, partners } = usePortfolio();
  const [asking, setAsking] = useState(false);
  const t = trades.find((x) => x.id === tradeId);
  usePageHead(t ? { title: `${t.name} | ${TRADES[t.trade].label} in ${t.town}`, description: `See the work ${t.name} has finished and which checks we have done, then send a request.` } : undefined);
  if (!t) return ready ? <PageHead title="This page is gone">This portfolio isn't on the website any more. <Link to="/service-providers" className="inline-block font-semibold text-foreground underline underline-offset-4 max-lg:py-2">See everyone else</Link></PageHead> : <p className="wrap py-20 text-lg" role="status">Loading…</p>;
  const partner = partners.includes(t.id);
  return (
    <div className="wrap pb-14 pt-6 lg:pt-10">
      <Link to="/service-providers" className="inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4"><ArrowLeft className="h-4 w-4" aria-hidden /> Service providers</Link>
      <div className="mb-10 mt-4 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none">{t.name}</h1>
          <p className="mt-3 text-lg text-muted-foreground">{tradeLine(t)}{!live && " This one is made up."}</p>
          <p className="mt-3 flex flex-wrap gap-2"><CheckedTag checks={t.checks} kinds={TRADE_CHECKS} />{partner && <Tag>Pays us commission</Tag>}</p>
        </div>
        <div className="dock"><Button size="lg" onClick={() => setAsking(true)}><Send /> Send a request</Button></div>
      </div>
      <PortfolioView t={t} />
      {asking && <ServiceRequest company={t} partner={partner} direct={false} onClose={() => setAsking(false)} />}
    </div>
  );
};

export default Provider;
