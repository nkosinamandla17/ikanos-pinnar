import { useMemo, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { Crop, Download, FileUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Choice from "@/components/Choice";
import PartPicker from "@/components/PartPicker";
import PlanEditor from "@/components/PlanEditor";
import PlanHouse, { type View } from "@/components/PlanHouse";
import RangeField from "@/components/RangeField";
import RoofPicker from "@/components/RoofPicker";
import { Section, SelectField } from "@/components/kit";
import { useStored } from "@/hooks/use-stored";
import { ROOMS, guessKinds, inFeet, isFloorPlan, roomsOf, shapeOf, spanOf, type FloorPlan as Plan, type Kind, type PlanWall, type RoomKind } from "@/lib/floor-plan";
import type { OpenPlan, Part } from "@/lib/open-plan";
import { RATES, WALLS, money, type Quality, type Wall } from "@/lib/plan";
import { isRoofChoice, type RoofChoice } from "@/lib/roof";
import { showArea, showLength, toMetres, toSquareMetres } from "@/lib/units";

interface Style extends RoofChoice { wall: Wall; quality: Quality }
const isStyle = (v: unknown): v is Style => { const s = v as Style; return isRoofChoice(s) && s.wall in WALLS && s.quality in RATES; };
const isSaved = (v: unknown): v is Plan | null => v === null || isFloorPlan(v);
const VIEWS: Record<"outside" | "inside", View> = { outside: { angle: 325, tilt: 20, zoom: 1 }, inside: { angle: 340, tilt: 52, zoom: 1 } };

const TIPS = [
  ["One floor at a time", "A plan seen from above, with the walls drawn clearly. Leave out side views."],
  ["Straight and sharp", "A PDF from your architect is best. If you take a photo, stand right above the page in good light."],
  ["Any size", "We guess the size from the doors. Then you type the real width, and everything follows."],
];

const FloorPlan = () => {
  const [plan, setPlan] = useStored<Plan | null>("ikainos-floor-plan-1", null, isSaved);
  const [style, setStyle] = useStored<Style>("ikainos-floor-style-1", { roof: "hip", wall: "render", quality: "premium" }, isStyle);
  const [busy, setBusy] = useState("");
  const [source, setSource] = useState<OpenPlan | null>(null);
  const [picking, setPicking] = useState(false);
  const [past, setPast] = useState<Plan[]>([]);
  const [inside, setInside] = useState(false);
  const [evening, setEvening] = useState(false);
  const [view, setView] = useState<View>(VIEWS.outside);
  const [over, setOver] = useState(false);
  const [width, setWidth] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const turn = useRef(0);

  const start = (next: Plan, open: OpenPlan | null) => {
    setPlan(next); setPast([]); setSource(open); setWidth(null); setInside(false); setView(VIEWS.outside);
    requestAnimationFrame(() => result.current?.focus({ preventScroll: true }));
  };
  const build = async (get: () => Promise<{ open: OpenPlan; part?: Part }>, chosen = false) => {
    const mine = ++turn.current;
    setBusy("Opening your plan…");
    try {
      const { read } = await import("@/lib/open-plan");
      const { open, part } = await get();
      if (mine !== turn.current) return;
      if (open.pages > 1 && !chosen) { setSource(open); setPicking(true); return; } // the first page is often a cover
      setBusy("Finding the walls, doors and windows…");
      const next = await read(open, part);
      if (mine !== turn.current) return;
      if (!next.walls.length) {
        setSource(open); setPicking(true);
        toast.error("We couldn't find the walls. Drag a box around just the floor plan and we'll look again.");
      } else {
        start(next, open);
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    } catch (error) {
      const { PlanProblem } = await import("@/lib/open-plan").catch(() => ({ PlanProblem: null }));
      if (mine === turn.current) toast.error(PlanProblem && error instanceof PlanProblem ? error.message : "Something went wrong while reading the plan. Check your connection and try again.");
    } finally {
      if (mine === turn.current) setBusy("");
    }
  };
  const take = (picked?: File | null) => { if (picked) void build(async () => ({ open: await (await import("@/lib/open-plan")).openPlan(picked) })); };
  const sample = () => void build(async () => {
    const answer = await fetch(`${import.meta.env.BASE_URL}sample-plan.png`);
    if (!answer.ok) throw new Error("no sample");
    return { open: await (await import("@/lib/open-plan")).openPlan(new File([await answer.blob()], "sample-plan.png", { type: "image/png" })) };
  });
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); };

  const change = (part: Partial<Plan>) => { if (!plan) return; setPast((list) => [...list.slice(-39), plan]); setPlan({ ...plan, ...part }); };
  const undo = () => { const last = past.at(-1); if (!last) return; setPast(past.slice(0, -1)); setPlan(last); setWidth(null); };

  /** The house in feet, its rooms, and the size of it all */
  const built = useMemo(() => {
    if (!plan?.walls.length) return null;
    const { walls, x, y } = inFeet(plan);
    const shape = shapeOf(walls);
    const found = roomsOf(shape);
    const { rooms, ids } = found;
    const guesses = guessKinds(shape, found, walls);
    const spots = plan.names.map((n) => ({ ...n, room: ids[Math.floor(((n.y - y) * plan.feet - shape.y0) / shape.cell) * shape.w + Math.floor(((n.x - x) * plan.feet - shape.x0) / shape.cell)] }));
    const named = rooms.map((r, i) => ({ ...r, kind: spots.find((s) => s.room === r.id)?.kind ?? guesses[i] }));
    return { walls, rooms: named, area: shape.inside, toPicture: (rx: number, ry: number) => ({ x: x + rx / plan.feet, y: y + ry / plan.feet }) };
  }, [plan]);
  const model = useMemo(() => built && plan && { walls: built.walls, rooms: built.rooms.map(({ x, y, kind }) => ({ x, y, kind })), floors: plan.floors, roof: style.roof, cover: style.cover, roofColour: style.roofColour, wall: style.wall }, [built, plan, style.roof, style.cover, style.roofColour, style.wall]);
  const look = useMemo(() => ({ inside, evening }), [inside, evening]);

  const nameRoom = (id: number, kind: RoomKind) => {
    if (!built) return;
    change({ names: built.rooms.map((r) => ({ ...built.toPicture(r.x, r.y), kind: r.id === id ? kind : r.kind })) });
  };
  const savePicture = () => {
    const from = canvas.current;
    if (!from) return;
    const to = Object.assign(document.createElement("canvas"), { width: from.width, height: from.height });
    const c = to.getContext("2d")!;
    c.fillStyle = "#c9cfd1"; c.fillRect(0, 0, to.width, to.height); c.drawImage(from, 0, 0);
    const link = Object.assign(document.createElement("a"), { href: to.toDataURL("image/png"), download: "my-house.png" });
    link.click();
  };
  const clear = () => {
    const [old, open] = [plan, source];
    setPlan(null); setSource(null); setPast([]);
    toast("Plan removed from this browser.", { action: { label: "Undo", onClick: () => { setPlan(old); setSource(open); } } });
  };

  const upload = (
    <>
      <input ref={file} type="file" accept="image/*,application/pdf,.pdf" className="hidden" aria-label="Floor plan file" onChange={(e) => { const picked = e.target.files?.[0]; e.target.value = ""; take(picked); }} />
      {picking && source && <PartPicker open={source} onClose={() => setPicking(false)} onPick={(open, part) => { setPicking(false); void build(async () => ({ open, part }), true); }} />}
    </>
  );

  if (!plan || !built || !model) {
    return (
      <div className="wrap pb-14">
        {upload}
        <div className="grid gap-8 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <div className="flex flex-col justify-center">
            <h1 className="max-w-[14ch] font-display text-[clamp(2.6rem,5.4vw,4.25rem)] leading-[0.98]">Turn your floor plan into a 3D house</h1>
            <p className="mt-4 max-w-[46ch] text-lg">Upload a picture or a PDF. We find the walls, doors and windows and build the house from them. Turn it around, take the roof off to look inside, and see roughly what it costs to build.</p>
            <div
              onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
              className={`mt-6 rounded-3xl border-2 border-dashed p-5 sm:p-7 ${over ? "border-foreground bg-card" : "border-foreground/40 bg-card/60"}`}
            >
              {busy ? <p role="status" className="py-3 text-lg font-semibold">{busy}</p> : (
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="lg" className="px-5" onClick={() => file.current?.click()}><FileUp /> Choose your floor plan</Button>
                  <Button size="lg" variant="outline" className="px-5" onClick={sample}>Try a sample plan</Button>
                </div>
              )}
              <p className="mt-3 text-sm"><span className="max-lg:hidden">You can also drop the file here. </span>JPG, PNG or PDF. Your plan stays on this device: nothing is sent to us.</p>
            </div>
          </div>
          <img src={`${import.meta.env.BASE_URL}floor-plan.webp`} width={1100} height={860} alt="A floor plan drawn on paper, and the 3D house made from it" className="w-full self-center rounded-3xl" />
        </div>
        <ul className="mt-10 grid gap-8 md:grid-cols-3">
          {TIPS.map(([title, text]) => <li key={title}><h2 className="font-display text-2xl leading-tight">{title}</h2><p className="mt-2 max-w-[42ch] text-muted-foreground">{text}</p></li>)}
        </ul>
      </div>
    );
  }

  const [across, down] = spanOf(plan.walls).map((n) => n * plan.feet);
  const total = built.area * plan.floors;
  const cost = toSquareMetres(total) * RATES[style.quality];
  const count = (kind: Kind) => plan.walls.flatMap((w) => w.openings).filter((o) => o.kind === kind).length;
  const typed = width ?? toMetres(across).toFixed(1);
  const setSize = (text: string) => {
    setWidth(text);
    const metres = Number(text);
    if (metres >= 3 && metres <= 60) change({ feet: metres / 0.3048 / spanOf(plan.walls)[0], sized: true });
  };
  const setWalls = (walls: PlanWall[]) => change({ walls });
  const show = (to: "outside" | "inside") => { setInside(to === "inside"); setView(VIEWS[to]); };

  return (
    <>
      {upload}
      <div className="wrap pb-10">
        <div ref={result} tabIndex={-1} className="grid gap-5 rounded-[2rem] bg-[#c9cfd1] p-5 outline-none sm:p-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h1 className="font-display text-[clamp(2.2rem,4vw,3.25rem)] leading-none">Your house in 3D</h1>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="h-11" onClick={() => file.current?.click()} disabled={!!busy}><FileUp /> Another plan</Button>
                <Button variant="outline" className="h-11" onClick={savePicture}><Download /> Save picture</Button>
              </div>
            </div>
            {busy && <p role="status" className="mt-3 rounded-xl bg-card px-4 py-3 font-semibold">{busy}</p>}
            <div className="-mx-2 mt-3 sm:mx-0">
              <PlanHouse model={model} look={look} view={view} onView={setView} onCanvas={(c) => { canvas.current = c; }} label={`${inside ? "Inside" : "Outside"} of the house from your plan: ${showLength(across)} by ${showLength(down)}, with ${built.rooms.length} rooms`} />
            </div>
            <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Choice legend="Look at" name="plan-look" value={inside ? "inside" : "outside"} onChange={show} options={[{ value: "outside", label: "Outside" }, { value: "inside", label: "Inside, roof off" }]} />
              <Choice legend="Light" name="plan-light" value={evening ? "evening" : "day"} onChange={(v) => setEvening(v === "evening")} options={[{ value: "day", label: "Day" }, { value: "evening", label: "Evening" }]} />
              <RangeField id="plan-turn" label="Turn, or drag the house" value={view.angle} min={0} max={360} step={5} display={`${view.angle}°`} onChange={(angle) => setView({ ...view, angle })} />
              <RangeField id="plan-tilt" label="Look from" value={view.tilt} min={5} max={88} display={view.tilt < 12 ? "The ground" : view.tilt < 40 ? "A little above" : view.tilt < 75 ? "High up" : "Straight above"} onChange={(tilt) => setView({ ...view, tilt })} />
            </div>
          </div>

          <div className="space-y-4 self-start rounded-3xl bg-card p-5 text-card-foreground">
            <div className={plan.sized ? "" : "-mx-2 rounded-2xl bg-[#fde9c4] p-3 text-[#6b3d00]"}>
              <label htmlFor="plan-real" className="font-semibold">How wide is the house, left to right?</label>
              <div className="mt-1.5 flex items-center gap-2">
                <Input id="plan-real" type="number" inputMode="decimal" min={3} max={60} step={0.1} value={typed} onChange={(e) => setSize(e.target.value)} onBlur={() => setWidth(null)} aria-describedby="plan-real-note" className="h-11 w-28 bg-white text-right text-base text-foreground" />
                <span>metres</span>
              </div>
              <p id="plan-real-note" className="mt-2 text-sm">{plan.sized ? `That makes it ${showLength(down)} from front to back.` : "This is our guess. Type the real width from your plan, outside wall to outside wall, and every size and the cost will follow."}</p>
            </div>
            <div aria-live="polite">
              <p className="text-sm font-semibold">Estimated build cost</p>
              <p className="font-display text-5xl leading-none tabular-nums">{money(Math.round(cost / 100) * 100)}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{showArea(total)} at ${RATES[style.quality]} per m², without land and council fees</p>
            </div>
            <Choice legend="Finish quality" name="plan-quality" value={style.quality} onChange={(quality) => setStyle({ ...style, quality })} options={[{ value: "basic", label: "Basic" }, { value: "premium", label: "Premium" }, { value: "luxury", label: "Luxury" }]} />
            <RoofPicker name="plan-roof" value={style} onChange={({ roof, cover, roofColour }) => setStyle({ ...style, roof, cover, roofColour })} />
            <Choice legend="Walls" name="plan-wall" value={style.wall} onChange={(wall) => setStyle({ ...style, wall })} options={(Object.keys(WALLS) as Wall[]).map((w) => ({ value: w, label: w[0].toUpperCase() + w.slice(1), swatch: WALLS[w].color }))} />
            <div>
              <Choice legend="Floors" name="plan-floors" value={String(plan.floors)} onChange={(n) => change({ floors: Number(n) })} options={["1", "2", "3"].map((n) => ({ value: n, label: n }))} />
              {plan.floors > 1 && <p className="mt-1.5 text-sm text-muted-foreground">Every floor gets this same layout. Stairs aren't drawn.</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="wrap grid gap-x-12 gap-y-12 pb-14 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section title="Check the walls" note={`We marked ${plan.walls.length} walls, ${count("door")} doors and ${count("window")} windows on your drawing. ${count("window") ? "Fix anything we missed or got wrong, and the house changes with it." : "To add windows, choose Window and tap the walls where they belong."}`} className="min-w-0">
          <PlanEditor plan={plan} rooms={built.rooms.map((r) => built.toPicture(r.x, r.y))} onWalls={setWalls} onUndo={past.length ? undo : undefined} />
          <div className="mt-4 flex flex-wrap gap-2">
            {source && <Button variant="outline" className="h-11" onClick={() => setPicking(true)} disabled={!!busy}><Crop /> Build another part of the drawing</Button>}
            <Button variant="outline" className="h-11" onClick={clear}><Trash2 /> Remove this plan</Button>
          </div>
        </Section>
        <div className="space-y-10">
          <Section title="Rooms" note="The numbers are on the drawing. We guess what each room is. Change any that are wrong, and its floor and furniture change too.">
            <ul className="rounded-3xl bg-card px-5 py-1">
              {built.rooms.map((r, i) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-end gap-3 border-b border-border py-3 last:border-b-0">
                  <SelectField id={`room-${r.id}`} label={`Room ${i + 1}`} value={r.kind} onChange={(kind) => nameRoom(r.id, kind as RoomKind)}>
                    {(Object.keys(ROOMS) as RoomKind[]).map((k) => <option key={k} value={k}>{ROOMS[k]}</option>)}
                  </SelectField>
                  <span className="pb-3 text-right font-semibold tabular-nums">{showArea(r.area)}</span>
                </li>
              ))}
              {!built.rooms.length && <li className="py-4">No closed rooms yet. Close the gaps in the outside walls and rooms will appear here.</li>}
            </ul>
          </Section>
          <Section title="Before you build">
            <p className="max-w-[60ch] text-muted-foreground">This is a picture of your idea, not a drawing to build from. The council needs plans from an architect, technologist or draughtsperson registered with the Architects Council of Zimbabwe.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="lg" className="px-5"><Link to="/directory">Find a builder</Link></Button>
              <Button asChild size="lg" variant="outline" className="px-5"><Link to="/papers">Papers you need</Link></Button>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
};

export default FloorPlan;
