import { useState } from "react";
import { showMonth } from "@/lib/dates";
import { money } from "@/lib/plan";
import type { byMonth } from "@/lib/property";

// Told apart by lightness, so they work without colour vision
const SERIES = [["collected", "Rent collected", "#1c1c1c"], ["expenses", "Expenses", "#7d8e95"]] as const;

const MoneyChart = ({ months }: { months: ReturnType<typeof byMonth> }) => {
  const [active, setActive] = useState<number | null>(null);
  const peak = Math.max(1, ...months.flatMap((m) => [m.collected, m.expenses]));
  const unit = 10 ** Math.floor(Math.log10(peak));
  const step = [0.5, 1, 2, 2.5, 5].map((s) => s * unit).find((s) => peak / s <= 4) ?? unit * 5;
  const top = Math.ceil(peak / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const shown = months[active ?? months.length - 1];

  if (months.every((m) => !m.collected && !m.expenses)) return <p className="rounded-3xl bg-card p-6">Nothing recorded yet. Rent you record and costs you add appear here month by month.</p>;

  return (
    <div className="rounded-3xl bg-card p-6">
      <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1">
        {SERIES.map(([key, label, color]) => (
          <span key={key} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: color }} />{label}</span>
        ))}
      </div>
      <div className="relative ml-12 h-56" onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-border/70" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute -left-12 -top-2.5 w-10 text-right text-sm tabular-nums text-muted-foreground">${t >= 1000 ? `${t / 1000}k` : t}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {months.map((m, i) => (
            <button
              key={m.month} type="button" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}
              aria-label={`${showMonth(m.month)}: ${money(m.collected)} collected, ${money(m.expenses)} expenses`}
              className={`flex h-full flex-1 items-end justify-center gap-0.5 ${active === i ? "bg-foreground/5" : ""}`}
            >
              {SERIES.map(([key, , color]) => <span key={key} className="w-[22%] max-w-6 rounded-t" style={{ height: `${(m[key] / top) * 100}%`, background: color }} />)}
            </button>
          ))}
        </div>
      </div>
      <div className="ml-12 mt-1.5 flex text-sm text-muted-foreground" aria-hidden>
        {months.map((m) => <span key={m.month} className="flex-1 text-center">{showMonth(m.month, "short")}</span>)}
      </div>
      <p className="mt-4 min-h-12">
        <strong>{showMonth(shown.month)}:</strong> {money(shown.collected)} collected, {money(shown.expenses)} spent, {money(shown.noi)} net operating income.
      </p>
      <details>
        <summary className="min-h-8 cursor-pointer text-sm underline underline-offset-4">Show as a table</summary>
        <table className="mt-2 w-full text-right text-sm tabular-nums">
          <thead><tr className="border-b border-border"><th className="py-1.5 text-left">Month</th><th>Collected</th><th>Expenses</th><th>Net</th></tr></thead>
          <tbody>{months.map((m) => <tr key={m.month} className="border-b border-border"><td className="py-1.5 text-left">{showMonth(m.month)}</td><td>{money(m.collected)}</td><td>{money(m.expenses)}</td><td>{money(m.noi)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
};

export default MoneyChart;
