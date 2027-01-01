import { useState } from "react";
import { ChevronDown, Download, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tag } from "@/components/kit";
import { ACCURACY, type Bill as BillType, type Line } from "@/lib/bill";
import { showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { PRICES, PRICES_CHECKED, SOURCES, type OwnPrices, type PriceId, type SourceId } from "@/lib/prices";
import { saveSheet } from "@/lib/save";

const cents = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const count = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** What a house could cost, in one line under the total */
export const Between = ({ bill, className = "" }: { bill: BillType; className?: string }) => (
  <p className={className}>Expect between <strong className="tabular-nums">{money(bill.low)}</strong> and <strong className="tabular-nums">{money(bill.high)}</strong>. Prices checked {showDate(PRICES_CHECKED)}.</p>
);

const PriceRow = ({ line, onPrice }: { line: Line; onPrice: (price: number | undefined) => void }) => {
  const { label, unit } = PRICES[line.id];
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-border py-3 lg:grid-cols-[minmax(0,1fr)_9rem_11rem_6rem]">
      <span className="max-lg:col-span-2"><span className="font-semibold">{label}</span> {line.own && <Tag>Your price</Tag>}</span>
      <span className="text-muted-foreground"><span className="tabular-nums text-foreground">{count(line.amount)}</span> × {unit}</span>
      <span className="flex items-center justify-end gap-2 lg:justify-start">
        <span aria-hidden>$</span>
        <Input
          type="number" inputMode="decimal" min={0} step="any" aria-label={`Price of ${label.toLowerCase()}, each ${unit}, in US dollars`} className="h-12 w-28 bg-background text-right text-base lg:h-11"
          value={typed ?? String(line.price)} onChange={(e) => { setTyped(e.target.value); const n = Number(e.target.value); onPrice(e.target.value === "" || !(n >= 0 && n < 1e6) ? undefined : n); }} onBlur={() => setTyped(null)}
        />
      </span>
      <span className="text-right font-semibold tabular-nums max-lg:col-span-2">{money(line.total)}</span>
    </li>
  );
};

/** Everything the house needs, part by part, with prices people can replace by their own supplier's */
const Bill = ({ bill, title, own, onOwn, quoted }: { bill: BillType; /** Names the house in the file, such as "White house, 243 m²" */ title: string; own: OwnPrices; onOwn: (own: OwnPrices) => void; /** The total at a builder's own price per square metre */ quoted?: number }) => {
  const most = Math.max(...bill.parts.map((p) => p.total));
  const used = [...new Set(bill.parts.flatMap((p) => p.lines.map((l): SourceId => PRICES[l.id].from)))];
  const mine = Object.keys(own).length;
  const setPrice = (id: PriceId, price: number | undefined) => { const { [id]: _, ...rest } = own; onOwn(price === undefined ? rest : { ...rest, [id]: price }); };
  const save = () => saveSheet(`House cost ${title}`, [
    ["Part", "Item", "Amount", "Unit", "Price (US$)", "Total (US$)", "Where the price is from"],
    ...bill.parts.flatMap((p) => [
      ...p.lines.map((l) => { const s = SOURCES[PRICES[l.id].from]; return [p.name, PRICES[l.id].label, l.amount, PRICES[l.id].unit, l.price, Math.round(l.total), l.own ? "Your own price" : `${s.name}, ${s.on}`]; }),
      ...(p.work ? [[p.name, "Labour, tools, transport and the builder's margin", "", "", "", Math.round(p.work), "Worked out from published prices of finished work"]] : []),
    ]),
    ["", "Total", "", "", "", bill.total, `Expect between ${bill.low} and ${bill.high}`],
    ["", `Made on ${today()}. Preliminary until a registered architect has signed the plan. Land, council fees, architect, boundary wall, borehole and solar are extra.`],
  ]);

  return (
    <section id="cost" aria-labelledby="cost-title" className="wrap">
      <div className="rounded-[2rem] bg-card p-5 sm:p-10">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div>
            <h2 id="cost-title" className="font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none">What it takes to build</h2>
            <p className="mt-4 font-display text-4xl leading-none tabular-nums">{money(bill.total)}</p>
            <Between bill={bill} className="mt-2 text-lg" />
            {quoted !== undefined && <p className="mt-1">At your builder's price it comes to <strong>{money(quoted)}</strong>. Compare it with this list.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {mine > 0 && <Button variant="outline" className="h-11" onClick={() => { onOwn({}); toast("Back to our prices.", { action: { label: "Undo", onClick: () => onOwn(own) } }); }}><RotateCcw /> Use our prices</Button>}
            <Button variant="outline" className="h-11" onClick={save}><Download /> Download for Excel</Button>
          </div>
        </div>
        <p className="mt-4 max-w-[74ch] text-muted-foreground">The list follows your plan: move a wall, add a room or change a finish and it counts again. Open a part to see what goes into it. If your supplier gave you another price, type it in.</p>

        <ul className="mt-6 border-t-2 border-secondary">
          {bill.parts.map((p) => (
            <li key={p.name} className="border-b border-border">
              <details className="group">
                <summary className="grid min-h-14 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_1.5rem] items-center gap-x-4 py-2 lg:grid-cols-[17rem_minmax(0,1fr)_6rem_1.5rem] [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold">{p.name}</span>
                  <span aria-hidden className="h-4 rounded-sm bg-muted max-lg:order-last max-lg:col-span-3 max-lg:mb-1 max-lg:h-2"><span className="block h-full rounded-sm bg-steel" style={{ width: `${(p.total / most) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums">{money(p.total)}</span>
                  <ChevronDown aria-hidden className="h-5 w-5 transition-transform group-open:rotate-180" />
                </summary>
                <ul className="pb-4 lg:pl-6">
                  {p.lines.map((l) => <PriceRow key={l.id} line={l} onPrice={(price) => setPrice(l.id, price)} />)}
                  {p.work > 0 && <li className="flex items-center justify-between gap-4 border-t border-border py-3"><span className="font-semibold">Labour, tools, transport and the builder's margin</span><span className="font-semibold tabular-nums">{money(p.work)}</span></li>}
                </ul>
              </details>
            </li>
          ))}
        </ul>

        <div className="mt-6 grid gap-x-12 gap-y-4 lg:grid-cols-2">
          <div className="max-w-[62ch] space-y-3">
            <p><strong>This is preliminary</strong> until an architect registered in Zimbabwe has signed your plan and a builder has given you a quote.</p>
            <p className="text-muted-foreground">Land, council fees, the architect, a boundary wall, a borehole and solar are extra.</p>
          </div>
          <details className="max-w-[62ch]">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold underline underline-offset-4 lg:min-h-0 lg:py-0">Where the prices come from</summary>
            <ul className="mt-2 space-y-2">
              {used.map((id) => { const s = SOURCES[id]; return <li key={id}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 max-lg:inline-block max-lg:py-2">{s.name}</a> : s.name}, {showDate(s.on)}.{"note" in s && ` ${s.note}`}</li>; })}
            </ul>
            <p className="mt-3 text-muted-foreground">Labour isn't published in Zimbabwe. We worked it out from published prices for finished work. The {ACCURACY * 100}% either way is how far those published prices are apart, and a little for prices that moved since. We haven't compared the list with a finished house yet.</p>
          </details>
        </div>
      </div>
    </section>
  );
};

export default Bill;
