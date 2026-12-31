import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import Filters from "@/components/Filters";
import { Field, PageHead, Tag } from "@/components/kit";
import { VerifiedTag } from "@/components/Verified";
import { usePortfolio } from "@/hooks/use-portfolio";
import { money } from "@/lib/plan";
import { saleFacts, salePicture } from "@/lib/sale-view";
import { TENURES, verification, type SaleKind } from "@/lib/sales";

const Buy = () => {
  const { forSale, ready, live } = usePortfolio();
  // The search is kept in the address, so Back returns to it and it can be sent to someone
  const [params, setParams] = useSearchParams();
  const set = (key: string, value: string) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const asked = params.get("kind");
  const kind: "all" | SaleKind = asked === "house" || asked === "stand" ? asked : "all";
  const place = params.get("place") ?? "";
  const most = params.get("most") ?? "";
  const only = params.has("verified");
  const words = place.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = forSale.filter((s) =>
    (kind === "all" || s.kind === kind) && (!most || s.price <= Number(most)) && (!only || verification(s).verified) &&
    words.every((w) => `${s.name} ${s.address}`.toLowerCase().includes(w)));
  const clear = () => setParams({}, { replace: true });
  const count = `${shown.length} ${shown.length === 1 ? "property" : "properties"}`;

  return (
    <>
      <PageHead title="Buy a house or a stand">
        See which checks we've done on each property, make an offer, and follow the sale until it's registered in your name.
      </PageHead>
      <div className="wrap pb-14">
        <Filters className="grid grid-cols-[20rem_minmax(0,1fr)_12rem_auto] items-end gap-4" label="Search and filter" set={Number(kind !== "all") + Number(!!place.trim()) + Number(!!most) + Number(only)} result={count} onClear={clear}>{(id) => <>
          <Choice legend="Show" name={`${id}sale-kind`} value={kind} onChange={(v) => set("kind", v === "all" ? "" : v)} options={[{ value: "all", label: "All" }, { value: "house", label: "Houses" }, { value: "stand", label: "Stands" }]} />
          <Field id={`${id}place`} label="Town or suburb" type="search" value={place} onChange={(e) => set("place", e.target.value)} />
          <Field id={`${id}most`} label="Highest price (US$)" type="number" inputMode="numeric" min={0} value={most} onChange={(e) => set("most", e.target.value)} />
          <label className="flex min-h-12 cursor-pointer lg:min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-secondary" checked={only} onChange={(e) => set("verified", e.target.checked ? "1" : "")} />Verified only</label>
        </>}</Filters>
        <p className="text-muted-foreground lg:mt-6" aria-live="polite">{ready || forSale.length ? live ? `${count}. Pictures are examples.` : `${shown.length} sample ${shown.length === 1 ? "property" : "properties"}, to show how this works. None is really for sale.` : "Loading properties…"}</p>
        <ul className="mt-4 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s, i) => (
            <li key={s.id}>
              <Link to={`/buy/${s.id}`} state={{ search: params.toString() }} className="group block rounded-3xl">
                <img {...salePicture(s)} sizes="(min-width: 1024px) 26rem, (min-width: 640px) 50vw, 100vw" alt="" loading={i < 3 ? "eager" : "lazy"} className="h-64 w-full rounded-3xl object-cover" />
                <p className="mt-4 flex flex-wrap gap-2"><VerifiedTag sale={s} />{s.status === "offer" && <Tag>Under offer</Tag>}</p>
                <h2 className="mt-2 text-xl font-semibold group-hover:underline group-hover:underline-offset-4">{s.name}</h2>
                <p>{money(s.price)}, {TENURES[s.tenure].toLowerCase()}</p>
                <p className="text-muted-foreground">{saleFacts(s)}. {s.address}</p>
              </Link>
            </li>
          ))}
        </ul>
        {ready && !shown.length && (
          <div className="rounded-3xl bg-card p-8 text-lg">
            {forSale.length ? <>Nothing matches. <Button variant="outline" className="ml-3 h-11" onClick={clear}>Show all</Button></> : "Nothing is for sale right now."}
          </div>
        )}
      </div>
    </>
  );
};

export default Buy;
