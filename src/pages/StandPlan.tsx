import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, Check, FileUp, Minus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import HouseStudy from "@/components/HouseStudy";
import RangeField from "@/components/RangeField";
import SiteDrawing from "@/components/SiteDrawing";
import StandTrace from "@/components/StandTrace";
import { Field, PageHead, Section, SelectField, Tag } from "@/components/kit";
import { useStandAnswer } from "@/hooks/use-stand-answer";
import { usePrices } from "@/hooks/use-prices";
import { useStored } from "@/hooks/use-stored";
import { isHouseStyle, styled, type HouseStyle } from "@/lib/house-style";
import { money } from "@/lib/plan";
import { areaOf, crosses, groundOf, lShape, plotAround, rectangle, sideLengths, traced, uneven, usualGaps, type Compass, type Cut, type Needs, type Option, type OptionId, type Question, type Spot, type Stand } from "@/lib/stand-plan";

type Shape = "rectangle" | "uneven" | "corner" | "picture";
const SHAPES: { value: Shape; label: string }[] = [{ value: "rectangle", label: "Rectangle" }, { value: "uneven", label: "Uneven sides" }, { value: "corner", label: "L-shape" }, { value: "picture", label: "From a picture" }];
const CUTS: Record<Cut, string> = { "back-left": "At the back, left", "back-right": "At the back, right", "front-left": "At the road, left", "front-right": "At the road, right" };
const FACING: { value: Compass | "unknown"; label: string }[] = [{ value: "north", label: "North" }, { value: "east", label: "East" }, { value: "south", label: "South" }, { value: "west", label: "West" }, { value: "unknown", label: "Don't know" }];
const SHORT: Record<OptionId, string> = { one: "One floor", long: "Long", two: "Two floors", start: "Small first" };

/** What people typed, as they typed it */
interface Sizes { front: string; deep: string; left: string; right: string; cutWide: string; cutDeep: string; road: string }
interface Trace { picture: string; w: number; h: number; points: Spot[]; road: number }
interface Saved { shape: Shape; sizes: Sizes; where: Cut; trace: Trace | null; beds: number; cars: 0 | 1 | 2; budget: string; /** Distances typed by hand, or null for our starting points */ gaps: { road: string; side: string; back: string } | null; facing: Compass | "unknown"; corner: "left" | "right" | "none"; ready: boolean; picked: OptionId | null; style: HouseStyle }

const FIRST: Saved = {
  shape: "rectangle", sizes: { front: "20", deep: "30", left: "32", right: "26", cutWide: "8", cutDeep: "10", road: "" }, where: "back-right", trace: null,
  beds: 3, cars: 1, budget: "", gaps: null, facing: "unknown", corner: "none", ready: false, picked: null, style: styled("simple", "basic"),
};
const text = (v: unknown, keys: string[]) => !!v && keys.every((k) => typeof (v as Record<string, unknown>)[k] === "string");
const isSpots = (v: unknown): v is Spot[] => Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)));
const isSaved = (v: unknown): v is Saved => {
  const s = v as Saved;
  return !!s && SHAPES.some((o) => o.value === s.shape) && text(s.sizes, Object.keys(FIRST.sizes)) && s.where in CUTS && (s.trace === null || (!!s.trace && typeof s.trace.picture === "string" && s.trace.picture.startsWith("data:image/") && s.trace.w > 0 && s.trace.h > 0 && isSpots(s.trace.points) && Number.isInteger(s.trace.road)))
    && s.beds >= 1 && s.beds <= 6 && [0, 1, 2].includes(s.cars) && typeof s.budget === "string" && (s.gaps === null || text(s.gaps, ["road", "side", "back"])) && FACING.some((o) => o.value === s.facing) && ["left", "right", "none"].includes(s.corner) && (s.picked === null || s.picked in SHORT) && isHouseStyle(s.style);
};

const number = (t: string) => { const n = Number(t.trim().replace(",", ".")); return t.trim() && Number.isFinite(n) ? n : NaN; };
const whole = (n: number) => Math.round(n).toLocaleString("en-US");

/** The stand from what people typed or marked, or what is still missing */
const standOf = ({ shape, sizes, where, trace }: Saved): Stand | string => {
  const [front, deep, left, right, cutWide, cutDeep, road] = [sizes.front, sizes.deep, sizes.left, sizes.right, sizes.cutWide, sizes.cutDeep, sizes.road].map(number);
  const fine = (...list: number[]) => list.every((n) => n >= 5 && n <= 300);
  const SIZE = "Type every length in metres, from 5 to 300.";
  if (shape === "rectangle") return fine(front, deep) ? rectangle(front, deep) : SIZE;
  if (shape === "uneven") return fine(front, left, right) ? uneven(front, left, right) : SIZE;
  if (shape === "corner") return !fine(front, deep) ? SIZE : !(cutWide > 0 && cutDeep > 0) ? "Type the size of the missing corner." : cutWide > front - 3 || cutDeep > deep - 3 ? "The missing corner is larger than the stand." : lShape(front, deep, [cutWide, cutDeep], where);
  if (!trace) return "Upload a picture of the drawing of your stand.";
  if (trace.points.length < 3) return "Tap the corners of the stand on the picture, one after another.";
  const points = trace.points.map(([x, y]): Spot => [x * trace.w, y * trace.h]);
  if (crosses(points)) return "Two sides cross each other. Go round the stand and tap the corners in that order.";
  return fine(road) ? traced(points, Math.min(trace.road, points.length - 1), road) : "Type the length of the side along the road.";
};

const OptionCard = ({ option: o, stand, needs, best, picked, onPick }: { option: Option; stand: Stand; needs: Needs; best: boolean; picked: boolean; onPick: () => void }) => (
  <li className={`flex flex-col rounded-3xl bg-card p-5 ${best ? "ring-2 ring-secondary" : ""}`}>
    <div className="mb-4 rounded-2xl bg-background p-3"><SiteDrawing stand={stand} needs={needs} option={o} className="max-h-64" /></div>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h3 className="font-display text-2xl leading-tight">{o.title}</h3>
      {best && <Tag tone="good">Our suggestion</Tag>}
    </div>
    <p className="mt-1 text-muted-foreground">{o.idea}</p>
    <p className="mt-3 font-display text-4xl leading-none tabular-nums">{money(o.cost)}</p>
    <p className="mt-1 text-sm tabular-nums text-muted-foreground">{whole(o.area)} m² of house on {Math.round(o.covered * 100)}% of the stand, {whole(o.garden)} m² stays open</p>
    <ul className="mt-4 space-y-2">
      {o.good.map((t) => <li key={t} className="flex gap-2"><Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-[#14532d]" /><span><span className="sr-only">Good: </span>{t}</span></li>)}
      {o.bad.map((t) => <li key={t} className="flex gap-2"><Minus aria-hidden className="mt-1 h-4 w-4 shrink-0 text-[#8a1c12]" /><span><span className="sr-only">Keep in mind: </span>{t}</span></li>)}
    </ul>
    <div className="mt-auto pt-5"><Button variant={picked ? "secondary" : "outline"} className="h-11 w-full" onClick={onPick} aria-describedby={`why-${o.id}`}>{picked ? "You are looking at this house" : "See this house"}<span id={`why-${o.id}`} className="sr-only">{o.title}</span></Button></div>
  </li>
);

const StandPlan = () => {
  const [saved, setSaved] = useStored<Saved>("ikainos-stand-plan-1", FIRST, isSaved);
  const [busy, setBusy] = useState(false);
  const [prices] = usePrices();
  const file = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const study = useRef<HTMLDivElement>(null);
  const change = (part: Partial<Saved>) => setSaved((now) => ({ ...now, ...part }));
  const { shape, sizes, where, trace, beds, cars, budget, gaps, facing, corner, ready, style } = saved;

  const made = useMemo(() => standOf({ ...FIRST, shape, sizes, where, trace }), [shape, sizes, where, trace]);
  const stand = typeof made === "string" ? null : made;
  const size = stand ? areaOf(stand.corners) : 0;
  const start = usualGaps(size);
  const typed = gaps ?? { road: String(start.road), side: String(start.side), back: String(start.back) };
  const far = (t: string, usual: number) => { const n = number(t); return n >= 0 && n <= 60 ? n : usual; };
  const [road, side, back] = [far(typed.road, start.road), far(typed.side, start.side), far(typed.back, start.back)];
  const most = number(budget);
  const needs = useMemo((): Needs => ({ beds, cars, budget: most >= 1000 ? most : null, gaps: { road, side, back }, facing: facing === "unknown" ? null : facing, corner: corner === "none" ? null : corner }), [beds, cars, most, road, side, back, facing, corner]);
  const room = useMemo(() => { if (!stand) return 0; const g = groundOf(stand, needs); return g.sum.at(-1)! * g.cell ** 2; }, [stand, needs]);
  const question = useMemo((): Question | null => (ready && stand ? { stand, needs, style, prices } : null), [ready, stand, needs, style, prices]);
  const { answer, busy: looking } = useStandAnswer(question);
  const options = answer?.options ?? [];
  const chosen = options.find((o) => o.id === saved.picked) ?? options[0];
  // The same size gives the same house, so the 3D house isn't built again when only a price or a colour changed
  const same = chosen && JSON.stringify(chosen.layout.brief);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => chosen?.layout, [same]);
  // The 3D house stands on the stand people typed, in the place the drawing shows
  const around = chosen && stand && JSON.stringify([stand, needs.corner, chosen.place, chosen.later, same]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plot = useMemo(() => (chosen && stand ? plotAround(stand, needs.corner, chosen) : undefined), [around]);

  const setSize = (part: Partial<Sizes>) => change({ sizes: { ...sizes, ...part } });
  const go = (to: typeof list) => requestAnimationFrame(() => { to.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); to.current?.focus({ preventScroll: true }); });
  const show = () => { if (!stand) return void toast.error(made as string); change({ ready: true }); go(list); };
  const open = async (chosenFile?: File) => {
    if (!chosenFile) return;
    setBusy(true);
    try {
      const { openPlan } = await import("@/lib/open-plan");
      const sheet = await openPlan(chosenFile);
      const canvas = await sheet.paint({ x: 0, y: 0, w: sheet.w, h: sheet.h }, 1100 / Math.max(sheet.w, sheet.h), 0);
      change({ shape: "picture", trace: { picture: canvas.toDataURL("image/jpeg", 0.75), w: canvas.width, h: canvas.height, points: [], road: 0 } });
    } catch (error) {
      const { PlanProblem } = await import("@/lib/open-plan").catch(() => ({ PlanProblem: null }));
      toast.error(PlanProblem && error instanceof PlanProblem ? error.message : "That file couldn't be opened. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const length = (key: keyof Sizes, label: string) => <Field id={`stand-${key}`} label={label} type="text" inputMode="decimal" autoComplete="off" value={sizes[key]} onChange={(e) => setSize({ [key]: e.target.value })} />;
  const gap = (key: "road" | "side" | "back", label: string) => <Field id={`gap-${key}`} label={label} type="text" inputMode="decimal" autoComplete="off" value={typed[key]} onChange={(e) => change({ gaps: { ...typed, [key]: e.target.value } })} />;
  const sides = stand && shape === "picture" ? sideLengths(stand.corners) : [];

  return (
    <>
      <input ref={file} type="file" accept="image/*,application/pdf,.pdf" className="hidden" aria-label="Drawing of the stand" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void open(f); }} />
      <PageHead title="What can you build on your stand?" action={<Button size="lg" className="h-11" onClick={ready && stand ? () => go(list) : show}><ArrowDown /> {ready && stand ? "See the houses" : "Show what fits"}</Button>}>
        Give us the size and shape of your stand and what you need. You get houses that fit on it, what each one costs, and what we would choose.
      </PageHead>

      <div className="wrap grid items-start gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div className="space-y-6">
          <section aria-labelledby="stand-shape" className="space-y-4 rounded-3xl bg-card p-5 sm:p-7">
            <h2 id="stand-shape" className="font-display text-3xl leading-none">Your stand</h2>
            <Choice legend="Shape" name="stand-shape" value={shape} onChange={(next) => change({ shape: next })} options={SHAPES} />
            {shape === "rectangle" && <div className="grid grid-cols-2 gap-3">{length("front", "Along the road, m")}{length("deep", "Road to back, m")}</div>}
            {shape === "uneven" && (
              <>
                <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">{length("front", "Along the road, m")}{length("left", "Left side, m")}{length("right", "Right side, m")}</div>
                <p className="text-sm text-muted-foreground">Left and right as you look at the stand from the road. This is for sides that run straight back. If yours lean, use a picture of the drawing.</p>
              </>
            )}
            {shape === "corner" && (
              <>
                <div className="grid grid-cols-2 items-end gap-3">{length("front", "Widest part, m")}{length("deep", "Deepest part, m")}{length("cutWide", "Missing width, m")}{length("cutDeep", "Missing depth, m")}</div>
                <SelectField id="stand-where" label="Where is the missing corner, seen from the road?" value={where} onChange={(v) => change({ where: v as Cut })}>{(Object.keys(CUTS) as Cut[]).map((c) => <option key={c} value={c}>{CUTS[c]}</option>)}</SelectField>
              </>
            )}
            {shape === "picture" && (busy ? <p role="status" className="py-3 font-semibold">Opening the drawing…</p> : !trace ? (
              <div className="rounded-2xl border-2 border-dashed border-foreground/40 p-5">
                <Button size="lg" className="px-5" onClick={() => file.current?.click()}><FileUp /> Choose a picture or PDF</Button>
                <p className="mt-3 text-sm">Use the surveyor's diagram of your stand, a page of your papers, or a clear photo of it. It stays on this device: nothing is sent to us.</p>
              </div>
            ) : (
              <>
                <p>{trace.points.length < 3 ? "Tap each corner of the stand, going round it in order." : "Drag a corner if it isn't quite right. Then tell us which side is along the road."}</p>
                <StandTrace src={trace.picture} w={trace.w} h={trace.h} points={trace.points} road={trace.road} onPoints={(points) => change({ trace: { ...trace, points, road: Math.min(trace.road, Math.max(0, points.length - 1)) } })} />
                {trace.points.length > 2 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <SelectField id="stand-side" label="Side along the road" value={String(trace.road)} onChange={(v) => change({ trace: { ...trace, road: Number(v) } })}>
                      {trace.points.map((_, i) => <option key={i} value={i}>From corner {i + 1} to corner {((i + 1) % trace.points.length) + 1}</option>)}
                    </SelectField>
                    {length("road", "How long is that side, m")}
                  </div>
                )}
                {sides.length > 0 && <p className="text-sm">The sides come to {sides.map((n) => `${Number(n.toFixed(1))} m`).join(", ").replace(/, ([^,]*)$/, " and $1")}. Compare them with your drawing. If they differ, move the corners.</p>}
                <Button variant="outline" className="h-11" onClick={() => file.current?.click()}><FileUp /> Another drawing</Button>
              </>
            ))}
            <Choice legend="Is there a second road beside it?" name="stand-corner" value={corner} onChange={(next) => change({ corner: next })} options={[{ value: "none", label: "No" }, { value: "left", label: "On the left" }, { value: "right", label: "On the right" }]} />
            <div>
              <Choice legend="On which side of the stand is the road?" name="stand-facing" value={facing} onChange={(next) => change({ facing: next })} options={FACING} />
              <p className="mt-2 text-sm text-muted-foreground">Stand on your plot and point your phone's compass at the road. We use it to give the living room sun in winter.</p>
            </div>
          </section>

          <section aria-labelledby="stand-needs" className="space-y-4 rounded-3xl bg-card p-5 sm:p-7">
            <h2 id="stand-needs" className="font-display text-3xl leading-none">What you need</h2>
            <RangeField id="stand-beds" label="Bedrooms" value={beds} min={1} max={6} display={String(beds)} onChange={(n) => change({ beds: n })} />
            <Choice legend="Garage" name="stand-cars" value={String(cars)} onChange={(v) => change({ cars: Number(v) as Saved["cars"] })} options={[{ value: "0", label: "None" }, { value: "1", label: "1 car" }, { value: "2", label: "2 cars" }]} />
            <Field id="stand-budget" label="Budget for building, in US dollars (you can leave this empty)" type="text" inputMode="numeric" autoComplete="off" value={budget} onChange={(e) => change({ budget: e.target.value.replace(/[^\d]/g, "") })} />
          </section>
        </div>

        <div className="space-y-6 lg:sticky lg:top-20">
          <section aria-labelledby="stand-drawing" className="rounded-3xl bg-card p-5 sm:p-7">
            <h2 id="stand-drawing" className="font-display text-3xl leading-none">{stand ? `${whole(size)} m²` : "Your stand"}</h2>
            {stand ? (
              <>
                <p className="mt-2 text-muted-foreground" aria-live="polite">A house may stand on the light part, {whole(room)} m², when it keeps these distances.</p>
                <SiteDrawing stand={stand} needs={needs} lengths className="mx-auto mt-4 max-h-[24rem]" />
              </>
            ) : <p role="status" className="mt-3 font-semibold">{made as string}</p>}
            <h3 className="mt-5 font-semibold">How far the house stays from the sides</h3>
            <div className="mt-2 grid grid-cols-3 gap-3">{gap("road", "Road, m")}{gap("side", "Sides, m")}{gap("back", "Back, m")}</div>
            <p className="mt-3 rounded-xl bg-[#fde9c4] p-3 text-sm text-[#6b3d00]"><strong>Ask your council.</strong> These distances are only our starting point. Every council sets its own, and your title deed can add more. Type theirs here before you decide.</p>
          </section>
        </div>
      </div>

      <div ref={list} tabIndex={-1} className="scroll-mt-20 outline-none">
        {ready && stand && (
          <div className="wrap pb-14">
            <Section title={answer ? (options.length ? `${options.length === 1 ? "One house" : `${options.length} houses`} for your stand` : "Nothing fits yet") : "Looking for houses that fit…"} note={answer && options.length > 0 && <>We would choose <strong className="text-foreground">{chosenTitle(options, answer.best)}</strong>, because {answer.why}. Costs are for a {style.quality} finish, which you can change below.</>}>
              {looking && answer && <p role="status" className="mb-3 font-semibold">Working it out again…</p>}
              {options.length > 0 && <ul className={`grid gap-5 md:grid-cols-2 ${options.length > 3 ? "2xl:grid-cols-4" : options.length === 3 ? "xl:grid-cols-3" : ""} ${looking ? "opacity-60" : ""}`}>{options.map((o) => <OptionCard key={o.id} option={o} stand={stand} needs={needs} best={o.id === answer!.best} picked={o.id === chosen?.id} onPick={() => { change({ picked: o.id }); go(study); }} />)}</ul>}
              {answer && answer.notes.length > 0 && (
                <div className="mt-5 max-w-[70ch] rounded-3xl bg-card p-5">
                  {answer.notes.map((n) => <p key={n}>{n}</p>)}
                  <p className="mt-2 text-muted-foreground">Try fewer bedrooms or no garage, or ask the council whether the house may stand nearer to the sides.</p>
                </div>
              )}
            </Section>
          </div>
        )}
      </div>

      {ready && stand && chosen && layout && (
        <div ref={study} tabIndex={-1} className="scroll-mt-20 outline-none">
          <HouseStudy layout={layout} plot={plot} style={style} onStyle={(next) => change({ style: next })} title={chosen.title} file="for my stand" planTitle="The plan of this house" planNote="Our suggestion of rooms that suit this size. Change any wall or room, or show it to your architect as a start.">
            {options.length > 1 && <Choice legend="Which house" name="stand-option" value={chosen.id} onChange={(id) => change({ picked: id })} options={options.map((o) => ({ value: o.id, label: SHORT[o.id] }))} />}
          </HouseStudy>
        </div>
      )}

      <div className="wrap pb-14">
        <Section title="Ask about these before you decide">
          <ul className="grid max-w-none gap-x-12 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
            {([
              ["The council's rules", "How far from every side must a house stay, how much of the stand may be covered, and are two floors or two houses allowed?"],
              ["Pipes and lines", "Is there a water pipe, a sewer or a power line across the stand? You usually can't build over those."],
              ["The corners", "Are the pegs still in the ground? A land surveyor can show you the real corners."],
              ["The ground", "Is it rock, sand or black clay, and does it slope? It changes the foundation and the price."],
              ["Water and waste", "Is there a sewer to connect to? If not, leave room for a septic tank, far from a borehole."],
              ["The sun", <>Zimbabwe lies south of the equator, so on winter days the sun stands in the north. A window there lets it in, and the edge of the roof keeps it out in summer. <a href="https://www.yourhome.gov.au/passive-design/orientation" target="_blank" rel="noreferrer" className="inline-block underline underline-offset-4 max-lg:py-2">A guide from Australia, which is also south of the equator</a></>],
            ] as const).map(([title, body]) => <li key={title}><h3 className="font-display text-2xl leading-tight">{title}</h3><p className="mt-1 max-w-[46ch] text-muted-foreground">{body}</p></li>)}
          </ul>
          <p className="mt-6">Don't have a stand yet? <Link to="/buy" className="inline-block underline underline-offset-4 max-lg:py-2">Look for one</Link>. Have a picture of a house you like? <Link to="/house-from-picture" className="inline-block underline underline-offset-4 max-lg:py-2">See what it takes to build</Link>.</p>
        </Section>
      </div>
    </>
  );
};

const chosenTitle = (options: Option[], id: OptionId | null) => { const t = options.find((o) => o.id === id)?.title ?? ""; return `“${t}”`; };

export default StandPlan;
