import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import { Field, PageHead, Tag } from "@/components/kit";
import { VerifiedTag } from "@/components/Verified";
import { usePortfolio } from "@/hooks/use-portfolio";
import { money } from "@/lib/plan";
import { saleFacts, salePicture } from "@/lib/sale-view";
import { TENURES, verification, type SaleKind } from "@/lib/sales";

const Buy = () => {
  const { forSale, ready } = usePortfolio();
  const [kind, setKind] = useState<"all" | SaleKind>("all");
  const [place, setPlace] = useState("");
  const [most, setMost] = useState("");
  const [only, setOnly] = useState(false);
  const words = place.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = forSale.filter((s) =>
    (kind === "all" || s.kind === kind) && (!most || s.price <= Number(most)) && (!only || verification(s).verified) &&
    words.every((w) => `${s.name} ${s.address}`.toLowerCase().includes(w)));
  const clear = () => { setKind("all"); setPlace(""); setMost(""); setOnly(false); };

  return (
    <>
      <PageHead title="Buy a house or a stand">
        See which checks we've done on each property, make an offer, and follow the sale until it's registered in your name.
      </PageHead>
      <div className="wrap pb-14">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[20rem_minmax(0,1fr)_12rem_auto]">
          <Choice legend="Show" name="sale-kind" value={kind} onChange={(v) => setKind(v)} options={[{ value: "all", label: "All" }, { value: "house", label: "Houses" }, { value: "stand", label: "Stands" }]} />
          <Field id="place" label="Town or suburb" type="search" value={place} onChange={(e) => setPlace(e.target.value)} />
          <Field id="most" label="Highest price (US$)" type="number" inputMode="numeric" min={0} value={most} onChange={(e) => setMost(e.target.value)} />
          <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-secondary" checked={only} onChange={(e) => setOnly(e.target.checked)} />Verified only</label>
        </div>
        <p className="mt-6 text-muted-foreground" aria-live="polite">{ready || forSale.length ? `${shown.length} ${shown.length === 1 ? "property" : "properties"}. Pictures are examples.` : "Loading properties…"}</p>
        <ul className="mt-4 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <li key={s.id}>
              <Link to={`/buy/${s.id}`} className="group block rounded-3xl">
                <img src={salePicture(s)} alt="" loading="lazy" className="h-64 w-full rounded-3xl object-cover" />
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
