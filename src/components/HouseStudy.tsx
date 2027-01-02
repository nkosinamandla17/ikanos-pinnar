import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Hammer, PencilRuler, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import Bill, { Between } from "@/components/Bill";
import Choice from "@/components/Choice";
import DesignPicker from "@/components/DesignPicker";
import PlanDrawing from "@/components/PlanDrawing";
import PlanHouse from "@/components/PlanHouse";
import RoofPicker from "@/components/RoofPicker";
import { Section } from "@/components/kit";
import { usePrices } from "@/hooks/use-prices";
import { billOf, sizesOfFloors } from "@/lib/bill";
import { builtFloors, builtPlot, roomSpots } from "@/lib/built";
import { DESIGNS, choicesOf } from "@/lib/design";
import { FLOORS, spanOf, type Plot } from "@/lib/floor-plan";
import type { HouseStyle } from "@/lib/house-style";
import { VIEWS, seenOptions, type Seen, type View } from "@/lib/house-views";
import { housePlanOf, type Layout } from "@/lib/layout";
import { WALLS, money, type Wall } from "@/lib/plan";
import { coverOf } from "@/lib/roof";
import { houseCode, standPath } from "@/lib/share-house";
import { toSquareMetres } from "@/lib/units";

interface HouseStudyProps {
  layout: Layout;
  /** The stand around it, in the same metres as the rooms */
  plot?: Plot;
  style: HouseStyle;
  onStyle: (style: HouseStyle) => void;
  title: string;
  /** Names the house in the downloaded list */
  file: string;
  planTitle: string;
  planNote: ReactNode;
  /** Controls next to the 3D house */
  children?: ReactNode;
}

/** A house we worked out: in 3D, as a plan, and with everything it takes to build */
const HouseStudy = ({ layout, plot, style, onStyle, title, file, planTitle, planNote, children }: HouseStudyProps) => {
  const [seen, setSeen] = useState<Seen>(plot ? "stand" : "outside");
  const inside = seen === "inside", whole = seen === "stand" && !!plot;
  const [evening, setEvening] = useState(false);
  const [view, setView] = useState<View>(VIEWS[seen]);
  const [picked, setPicked] = useState(0);
  const [own, setOwn] = usePrices();
  const house = useMemo(() => housePlanOf(layout, plot), [layout, plot]);
  const built = useMemo(() => builtFloors(house.floors), [house]);
  const { design, roof, cover, roofColour, wall, quality } = style;
  const model = useMemo(() => ({ floors: roomSpots(built), plot: builtPlot(house), design, roof, cover, roofColour, wall }), [built, house, design, roof, cover, roofColour, wall]);
  const floor = Math.min(picked, built.length - 1);
  const look = useMemo(() => ({ inside, evening, floor, whole }), [inside, evening, floor, whole]);
  const bill = useMemo(() => billOf(sizesOfFloors(built, { roof }, spanOf(built[0].walls)), { wall, cover: coverOf({ roof, cover }), quality }, own), [built, roof, cover, wall, quality, own]);
  const total = Math.round(toSquareMetres(built.reduce((sum, f) => sum + f.area, 0)));
  const several = built.length > 1;
  const show = (to: Seen) => { setSeen(to); setView(VIEWS[to]); };

  return (
    <>
      <div className="wrap pb-10">
        <div className="grid gap-5 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <h2 className="font-display text-[clamp(2rem,3.6vw,3rem)] leading-none">{title}</h2>
            <div className="-mx-2 mt-3 sm:mx-0">
              <PlanHouse model={model} look={look} view={view} onView={setView} label={inside ? `Inside of the ${FLOORS[floor].toLowerCase()}: ${built[floor].rooms.length} rooms` : `${whole ? "The whole stand from above, with" : "Outside of"} the house in the ${DESIGNS[design].label} design, ${total} square metres on ${built.length} floor${several ? "s" : ""}`} />
            </div>
            <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Choice legend="Look at" name="study-look" value={seen} onChange={show} options={seenOptions(!!plot)} />
              <Choice legend="Light" name="study-light" value={evening ? "evening" : "day"} onChange={(v) => setEvening(v === "evening")} options={[{ value: "day", label: "Day" }, { value: "evening", label: "Evening" }]} />
              {inside && several && <div className="sm:col-span-2"><Choice legend="Which floor to look into" name="study-floor" value={String(floor)} onChange={(f) => setPicked(Number(f))} options={built.map((_, i) => ({ value: String(i), label: FLOORS[i] }))} /></div>}
            </div>
            <div className="mt-4"><DesignPicker value={design} onChange={(next) => { onStyle({ ...style, ...choicesOf(next) }); if (inside) show("outside"); }} /></div>
          </div>
          <div className="space-y-5 self-start rounded-3xl bg-card p-5 text-card-foreground">
            <div aria-live="polite">
              <p className="text-sm font-semibold">Estimated build cost</p>
              <p className="font-display text-5xl leading-none tabular-nums">{money(bill.total)}</p>
              <Between bill={bill} className="mt-1.5 text-sm" />
              <p className="mt-1.5 text-sm text-muted-foreground">{total.toLocaleString("en-US")} m²{several ? ` on ${built.length} floors` : ""}, about ${Math.round(bill.total / total)} per m². <a href="#cost" className="inline-block underline underline-offset-4 max-lg:py-2">See the list of materials</a></p>
            </div>
            <Choice legend="Finish quality" name="study-quality" value={quality} onChange={(next) => onStyle({ ...style, quality: next })} options={[{ value: "basic", label: "Basic" }, { value: "premium", label: "Premium" }, { value: "luxury", label: "Luxury" }]} />
            {children}
            <details>
              <summary className="min-h-12 cursor-pointer py-3 font-semibold underline underline-offset-4 lg:min-h-0 lg:py-1">Change the roof and the walls</summary>
              <div className="mt-3 space-y-4">
                <RoofPicker name="study-roof" value={style} onChange={(next) => onStyle({ ...style, roof: next.roof, cover: next.cover, roofColour: next.roofColour })} />
                <Choice legend="Walls" name="study-wall" value={wall} onChange={(next) => onStyle({ ...style, wall: next })} options={(Object.keys(WALLS) as Wall[]).map((w) => ({ value: w, label: w === "render" ? "White" : w[0].toUpperCase() + w.slice(1), swatch: WALLS[w].color }))} />
              </div>
            </details>
          </div>
        </div>
      </div>

      <div className="wrap pb-14">
        <Section title={planTitle} note={planNote}>
          <PlanDrawing layout={layout} floors={house.floors} />
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild size="lg" className="px-5"><Link to="/floor-plan" state={{ house, style }}><PencilRuler /> Change walls and rooms</Link></Button>
            <Button asChild size="lg" variant="outline" className="px-5"><Link to={standPath(houseCode({ kind: "floors", house, look: { design, roof, cover, roofColour, wall } }))}><Smartphone /> See it full size on the stand</Link></Button>
          </div>
        </Section>
      </div>

      <Bill bill={bill} own={own} onOwn={setOwn} title={`${file}, ${total} m2`} />

      <div className="wrap pb-14 pt-12">
        <Section title="Before you build">
          <p className="max-w-[64ch] text-muted-foreground">This is a picture of an idea, not a drawing to build from. The council needs plans from an architect, technologist or draughtsperson registered with the Architects Council of Zimbabwe.{several && " A house with more than one floor also needs an engineer to design its slabs, beams and stairs."}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="lg" variant="outline" className="px-5"><Link to="/service-providers"><Hammer /> Find a builder, plumber or electrician</Link></Button>
            <Button asChild size="lg" variant="outline" className="px-5"><Link to="/papers">Papers you need</Link></Button>
          </div>
        </Section>
      </div>
    </>
  );
};

export default HouseStudy;
