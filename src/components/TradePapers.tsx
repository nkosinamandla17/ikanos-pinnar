import { Tag } from "@/components/kit";
import { TRADE_PAPERS, TRADE_PAPERS_CHECKED } from "@/data/trade-papers";
import { showDate } from "@/lib/dates";
import type { TradeKind } from "@/lib/trades";

/** Papers that help someone in this trade to get work */
const TradePapers = ({ trade }: { trade: TradeKind }) => (
  <>
    <ul className="grid gap-5 lg:grid-cols-2">
      {TRADE_PAPERS.filter((p) => !p.trades || p.trades.includes(trade)).map((p) => (
        <li key={p.title} className="rounded-3xl bg-card p-5 sm:p-7">
          <h3 className="flex flex-wrap items-center gap-2 font-display text-2xl leading-tight">{p.title}{p.ask && <Tag tone="warn">Ask first</Tag>}</h3>
          <p className="mt-2">{p.text}</p>
          {p.bring && <><p className="mt-3 font-semibold">Take along</p><ul className="list-disc pl-5">{p.bring.map((b) => <li key={b}>{b}</li>)}</ul></>}
          {p.source && <p className="mt-3 text-sm text-muted-foreground">From <a href={p.source.url} target="_blank" rel="noreferrer" className="inline-block underline underline-offset-4 max-lg:py-3">{p.source.name}</a></p>}
        </li>
      ))}
    </ul>
    <p className="mt-4 text-muted-foreground">Last read on {showDate(TRADE_PAPERS_CHECKED)}. “Ask first” means we found no rule we could confirm.</p>
  </>
);

export default TradePapers;
