import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { showMonth } from "@/lib/dates";
import { money } from "@/lib/plan";
import type { byMonth } from "@/lib/property";
import { cn } from "@/lib/utils";

type Months = ReturnType<typeof byMonth>;
const monthName = (month: string) => showMonth(month).split(" ")[0];

/** A big amount with the dollar sign in colour */
export const Amount = ({ value, className }: { value: number; className?: string }) => (
  <span className={cn("whitespace-nowrap font-display text-3xl leading-none tabular-nums", className)}>{value < 0 && "− "}<span className="text-flame">$</span>{money(Math.abs(value)).slice(1)}</span>
);

export const CardIcon = ({ icon: Icon }: { icon: LucideIcon }) => <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border"><Icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.75} aria-hidden /></span>;

const Pill = ({ children }: { children: string }) => <span className="whitespace-nowrap rounded-full border border-border px-3 py-1 text-sm">{children}</span>;

/** What one dot is worth and how many rows of two are needed, the same on every card so they can be compared */
export const dotScale = (months: Months) => {
  const peak = Math.max(1, ...months.flatMap((m) => [m.collected, m.expenses]));
  const unit = 10 ** Math.floor(Math.log10(peak / 16));
  const worth = [1, 2, 2.5, 5, 10].map((s) => s * unit).find((s) => peak / s <= 18) ?? unit * 10;
  return { worth: Math.max(worth, 10), rows: Math.max(5, Math.ceil(peak / Math.max(worth, 10) / 2)) };
};

/** Six months as columns of dots. Point at a month, or press it, to see its amount. */
export const DotCard = ({ title, icon, months, of, scale: { worth, rows }, className }: { title: string; icon: LucideIcon; months: Months; of: "collected" | "expenses"; scale: ReturnType<typeof dotScale>; className?: string }) => {
  const last = months.length - 1;
  const [at, setAt] = useState(last);
  return (
    <section className={cn("flex flex-col rounded-3xl bg-card p-5", className)}>
      <div className="flex items-center justify-between gap-2"><CardIcon icon={icon} /><Pill>{monthName(months[at].month)}</Pill></div>
      <div className="mt-4 flex justify-between gap-0.5" onMouseLeave={() => setAt(last)}>
        {months.map((m, i) => {
          const full = m[of] > 0 ? Math.max(1, Math.round(m[of] / worth)) : 0;
          return (
            <button key={m.month} type="button" aria-pressed={at === i} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} className="group flex min-w-6 max-w-11 flex-1 flex-col items-center rounded-lg pt-1 aria-pressed:bg-background">
              <svg viewBox={`0 0 28 ${rows * 14}`} className="w-full max-w-8" aria-hidden>
                {Array.from({ length: rows * 2 }, (_, d) => <circle key={d} cx={7 + (d % 2) * 14} cy={rows * 14 - 7 - Math.floor(d / 2) * 14} r={5.4} className={d < full ? "fill-flame" : "fill-[#d9d9d9]"} />)}
              </svg>
              <span className="py-1 text-xs text-muted-foreground group-aria-pressed:font-bold group-aria-pressed:text-foreground">{showMonth(m.month, "short").slice(0, 3)}<span className="sr-only"> {money(m[of])}</span></span>
            </button>
          );
        })}
      </div>
      <div className="mt-auto pt-4">
        <h2 className="text-muted-foreground">{title}</h2>
        <p className="mt-1.5"><Amount value={months[at][of]} /></p>
        <p className="mt-2 text-sm text-muted-foreground">{months.some((m) => m[of]) ? `Each dot is ${money(worth)}` : "Nothing recorded yet"}</p>
      </div>
    </section>
  );
};

const TALL = 100;

/** What was left each month, as a line above or below zero */
export const LeftOver = ({ months, icon, className }: { months: Months; icon: LucideIcon; className?: string }) => {
  const last = months.length - 1;
  const [at, setAt] = useState(last);
  const values = months.map((m) => m.noi);
  const [low, high] = [Math.min(0, ...values), Math.max(1, ...values)];
  const x = (i: number) => ((i + 0.5) / months.length) * 100;
  const y = (v: number) => 6 + ((high - v) / (high - low)) * (TALL - 12);
  const known = values.filter((v, i) => v || months[i].collected || months[i].expenses);
  return (
    <section className={cn("flex flex-col rounded-3xl bg-card p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <CardIcon icon={icon} />
        <p className="text-right"><Amount value={values[at]} /><span className="mt-1 block text-sm text-muted-foreground">{showMonth(months[at].month)}</span></p>
      </div>
      <div className="relative mt-3 min-h-32 flex-1" onMouseLeave={() => setAt(last)}>
        <svg viewBox={`0 0 100 ${TALL}`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[calc(100%-1.75rem)] w-full" aria-hidden>
          <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="stroke-border" vectorEffect="non-scaling-stroke" />
          <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" className="stroke-flame" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%-1.75rem)]" aria-hidden>
          <span className="absolute inset-y-0 w-px bg-foreground/25" style={{ left: `${x(at)}%` }} />
          <span className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-flame" style={{ left: `${x(at)}%`, top: `${y(values[at])}%` }} />
        </div>
        <div className="absolute inset-0 flex">
          {months.map((m, i) => (
            <button key={m.month} type="button" aria-pressed={at === i} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} className="flex flex-1 items-end justify-center rounded-lg pb-1 text-xs text-muted-foreground aria-pressed:font-bold aria-pressed:text-foreground">{showMonth(m.month, "short").slice(0, 3)}<span className="sr-only"> {money(m.noi)}</span></button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div><h2 className="font-display text-xl leading-tight">Left over for you</h2><p className="text-sm text-muted-foreground">Rent that came in, less costs and repairs</p></div>
        {known.length > 1 && <Pill>{`${money(known.reduce((s, v) => s + v, 0) / known.length)} a month on average`}</Pill>}
      </div>
    </section>
  );
};
