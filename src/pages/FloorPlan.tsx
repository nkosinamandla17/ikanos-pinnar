import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Crop, Download, FileUp, Plus, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Bill, { Between } from "@/components/Bill";
import Choice from "@/components/Choice";
import DesignPicker from "@/components/DesignPicker";
import PlanEditor from "@/components/PlanEditor";
import PlanHouse from "@/components/PlanHouse";
import PlanSheet from "@/components/PlanSheet";
import RangeField from "@/components/RangeField";
import RoofPicker from "@/components/RoofPicker";
import { Modal, Section, SelectField } from "@/components/kit";
import { usePrices } from "@/hooks/use-prices";
import { useStored } from "@/hooks/use-stored";
import { billOf, sizesOfFloors } from "@/lib/bill";
import { builtFloors, builtPlot, roomSpots } from "@/lib/built";
import { DESIGNS, choicesOf } from "@/lib/design";
import { FLOORS, ROOMS, copyAbove, fromOldPlan, inFeet, isHousePlan, resized, spanOf, standOn, type FloorPlan as Floor, type HousePlan, type Kind, type RoomKind } from "@/lib/floor-plan";
import { isHouseStyle, styled, type HouseStyle } from "@/lib/house-style";
import { VIEWS, seenOptions, type Seen, type View } from "@/lib/house-views";
import type { Found, OpenPlan } from "@/lib/open-plan";
import { WALLS, money, type Wall } from "@/lib/plan";
import { coverOf } from "@/lib/roof";
import { houseCode, standPath } from "@/lib/share-house";
import { showArea, showLength, toFeet, toMetres, toSquareMetres } from "@/lib/units";

const isSaved = (v: unknown): v is HousePlan | null => v === null || isHousePlan(v);
/** Where plans were kept before a house could have different floors */
const OLD = "ikainos-floor-plan-1";

const TIPS = [
  ["One floor or several", "Put every floor on one sheet, or add them one at a time. A photo of the house on the same page is fine: we leave it out."],
  ["Straight and sharp", "A PDF from your architect is best. If you take a photo, stand right above the page in good light."],
  ["Any size", "We guess the size from the doors. Then you type the real width, and everything follows."],
];

const NONE: Floor[] = [];

const FloorPlan = () => {
  const [plan, setPlan] = useStored<HousePlan | null>("ikainos-floor-plan-2", null, isSaved);
  const [style, setStyle] = useStored<HouseStyle>("ikainos-floor-style-2", styled("frames"), isHouseStyle);
  const [busy, setBusy] = useState("");
  const [source, setSource] = useState<{ open: OpenPlan; found: Found[] } | null>(null);
  /** The sheet is open to choose every floor, or one more */
  const [choosing, setChoosing] = useState<{ open: OpenPlan; found: Found[]; adding?: boolean; same?: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [past, setPast] = useState<HousePlan[]>([]);
  const [picked, setFloor] = useState(0);
  const [asked, setSeen] = useState<Seen>("outside");
  const seen = asked === "stand" && !plan?.plot ? "outside" : asked;
  const inside = seen === "inside", whole = seen === "stand";
  const [evening, setEvening] = useState(false);
  const [view, setView] = useState<View>(VIEWS.outside);
  const [over, setOver] = useState(false);
  const [width, setWidth] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const turn = useRef(0);

  useEffect(() => {
    try {
      const old = localStorage.getItem(OLD);
      if (!old) return;
      localStorage.removeItem(OLD);
      const kept = fromOldPlan(JSON.parse(old));
      if (kept) setPlan((now) => now ?? kept);
    } catch {
      // Nothing to bring over
    }
  }, [setPlan]);

  /** A house we worked out on another page, opened here to change it */
  const { state } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const sent = state as { house?: unknown; style?: unknown } | null;
    if (!isHousePlan(sent?.house)) return;
    const [before, look] = [plan, style];
    setPlan(sent.house);
    if (isHouseStyle(sent.style)) setStyle(sent.style);
    setSource(null); setPast([]); setFloor(0); setWidth(null);
    const first = sent.house.plot ? "stand" : "outside";
    setSeen(first); setView(VIEWS[first]);
    // Not again after a reload, when people may have changed it
    navigate(".", { replace: true, state: null });
    if (before) toast("This house takes the place of the plan you had here.", { action: { label: "Undo", onClick: () => { setPlan(before); setStyle(look); } } });
    // Only when a house arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const floors = plan?.floors ?? NONE;
  const floor = Math.min(picked, Math.max(0, floors.length - 1));

  const start = (next: HousePlan, from: { open: OpenPlan; found: Found[] }) => {
    setPast(plan && source ? [...past, plan] : []);
    setPlan(next); setSource(from); setWidth(null); setSeen("outside"); setFloor(0); setView(VIEWS.outside);
    requestAnimationFrame(() => result.current?.focus({ preventScroll: true }));
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  /** Opens a file and finds the floors on it. What happens next is up to `then`. */
  const open = async (get: () => Promise<Blob>, then: (open: OpenPlan, found: Found[]) => Promise<void> | void) => {
    const mine = ++turn.current;
    setBusy("Opening your plan…");
    try {
      const { openPlan, readSheet } = await import("@/lib/open-plan");
      const blob = await get();
      const opened = await openPlan(blob instanceof File ? blob : new File([blob], "plan.png", { type: blob.type }));
      if (mine !== turn.current) return;
      // The first page of a PDF is often a cover, so then people choose the page first
      if (opened.pages > 1) return void (await then(opened, []));
      setBusy("Finding the floors, walls, doors and windows…");
      const found = await readSheet(opened);
      if (mine === turn.current) await then(opened, found);
    } catch (error) {
      const { PlanProblem } = await import("@/lib/open-plan").catch(() => ({ PlanProblem: null }));
      if (mine === turn.current) toast.error(PlanProblem && error instanceof PlanProblem ? error.message : "Something went wrong while reading the plan. Check your connection and try again.");
    } finally {
      if (mine === turn.current) setBusy("");
    }
  };
  const build = async (from: OpenPlan, found: Found[]) => { const { stack } = await import("@/lib/open-plan"); start(stack(found), { open: from, found }); };
  const take = (chosen?: File | null) => {
    if (chosen) void open(async () => chosen, (opened, found) => { if (found.length === 1) return build(opened, found); setChoosing({ open: opened, found }); });
  };
  const sample = (name: string) => void open(async () => {
    const answer = await fetch(`${import.meta.env.BASE_URL}${name}`);
    if (!answer.ok) throw new Error("no sample");
    return answer.blob();
  }, build);
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); };

  const change = (next: HousePlan) => { if (!plan) return; setPast((list) => [...list.slice(-39), plan]); setPlan(next); };
  const changeFloor = (part: Partial<Floor>) => { if (plan) change({ ...plan, floors: plan.floors.map((f, i) => (i === floor ? { ...f, ...part } : f)) }); };
  const undo = () => { const last = past.at(-1); if (!last) return; setPast(past.slice(0, -1)); setPlan(last); setWidth(null); };

  const addFloor = (next: Floor) => {
    if (!plan) return;
    change({ ...plan, floors: [...plan.floors, next] });
    setFloor(plan.floors.length); setAdding(false);
    toast(`${FLOORS[plan.floors.length]} added.`);
  };
  /** Puts a plan from a drawing on top of the house. From the same sheet it has the same scale. */
  const addFound = async ({ plan: next, scale, words }: Found, same: boolean) => {
    const below = plan?.floors.at(-1);
    if (!below) return;
    const { named } = await import("@/lib/open-plan");
    const known = same && plan?.sheet ? plan.sheet / scale : 0;
    addFloor(named(standOn(below, known ? { ...next, feet: known } : next, !known), words, true));
  };
  const takeMore = (chosen?: File | null) => {
    if (chosen) void open(async () => chosen, (opened, found) => { setAdding(false); if (found.length === 1) return addFound(found[0], false); setChoosing({ open: opened, found, adding: true }); });
  };
  const removeFloor = (at: number) => {
    if (!plan) return;
    const before = plan;
    change({ ...plan, floors: plan.floors.filter((_, i) => i !== at) });
    toast(`${FLOORS[at]} removed.`, { action: { label: "Undo", onClick: () => setPlan(before) } });
  };
  const lower = (at: number) => { if (plan) change({ ...plan, floors: plan.floors.map((f, i, all) => (i === at ? all[at - 1] : i === at - 1 ? all[at] : f)) }); };

  const built = useMemo(() => builtFloors(floors), [floors]);
  const { design, roof, cover, roofColour, wall, quality } = style;
  const plot = useMemo(() => (plan ? builtPlot(plan) : undefined), [plan]);
  const model = useMemo(() => ({ floors: roomSpots(built), plot, design, roof, cover, roofColour, wall }), [built, plot, design, roof, cover, roofColour, wall]);
  const look = useMemo(() => ({ inside, evening, floor, whole }), [inside, evening, floor, whole]);
  const [own, setOwn] = usePrices();
  const sizes = useMemo(() => (built.length ? sizesOfFloors(built, { roof }, spanOf(built[0].walls)) : null), [built, roof]);
  const bill = useMemo(() => sizes && billOf(sizes, { wall, cover: coverOf({ roof, cover }), quality }, own), [sizes, wall, roof, cover, quality, own]);
  /** The floor below, as lines on the drawing of this one */
  const below = useMemo(() => {
    if (!floor || !floors[floor]) return undefined;
    const { feet, at } = floors[floor];
    return inFeet(floors[floor - 1]).map((w) => ({ ...w, a: [(w.a[0] - at[0]) / feet, (w.a[1] - at[1]) / feet] as [number, number], b: [(w.b[0] - at[0]) / feet, (w.b[1] - at[1]) / feet] as [number, number] }));
  }, [floors, floor]);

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
    const [old, was] = [plan, source];
    setPlan(null); setSource(null); setPast([]); setFloor(0);
    toast("Plan removed from this browser.", { action: { label: "Undo", onClick: () => { setPlan(old); setSource(was); } } });
  };

  const upload = (
    <>
      <input ref={file} type="file" accept="image/*,application/pdf,.pdf" className="hidden" aria-label="Floor plan file" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; take(chosen); }} />
      <input ref={more} type="file" accept="image/*,application/pdf,.pdf" className="hidden" aria-label="Floor plan of the next floor" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; takeMore(chosen); }} />
      {choosing && (
        <PlanSheet
          open={choosing.open} found={choosing.found} only={choosing.adding ? FLOORS[floors.length] : undefined} onClose={() => setChoosing(null)}
          onBuild={(opened, found) => { setChoosing(null); if (choosing.adding) void addFound(found[0], choosing.same === true); else void build(opened, found); }}
        />
      )}
    </>
  );

  const now = built[floor];
  if (!plan || !now || !bill) {
    return (
      <div className="wrap pb-14">
        {upload}
        <div className="grid gap-8 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <div className="flex flex-col justify-center">
            <h1 className="max-w-[14ch] font-display text-[clamp(2.6rem,5.4vw,4.25rem)] leading-[0.98]">Turn your floor plan into a 3D house</h1>
            <p className="mt-4 max-w-[46ch] text-lg">Upload a picture or a PDF, with one floor or up to three. We find the walls, doors and windows and build the house from them. Choose a modern design, turn it around, take the roof off to look inside, and see roughly what it costs to build.</p>
            <div
              onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
              className={`mt-6 rounded-3xl border-2 border-dashed p-5 sm:p-7 ${over ? "border-foreground bg-card" : "border-foreground/40 bg-card/60"}`}
            >
              {busy ? <p role="status" className="py-3 text-lg font-semibold">{busy}</p> : (
                <>
                  <Button size="lg" className="px-5" onClick={() => file.current?.click()}><FileUp /> Choose your floor plan</Button>
                  <p className="mt-4 font-semibold">No plan with you? Try one of ours.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="outline" className="h-11" onClick={() => sample("sample-two-floors.png")}>House with two floors</Button>
                    <Button variant="outline" className="h-11" onClick={() => sample("sample-plan.png")}>House with one floor</Button>
                  </div>
                  <p className="mt-4">Or start with <Link to="/plan-your-stand" className="inline-block underline underline-offset-4 max-lg:py-2">the size of your stand</Link> or <Link to="/house-from-picture" className="inline-block underline underline-offset-4 max-lg:py-2">a picture of a house you like</Link>.</p>
                </>
              )}
              <p className="mt-4 text-sm"><span className="max-lg:hidden">You can also drop a file here. </span>JPG, PNG or PDF. Your plan stays on this device: nothing is sent to us.</p>
            </div>
          </div>
          <img src={`${import.meta.env.BASE_URL}floor-plan.webp`} width={1100} height={860} alt="The two floor plans of a house on one sheet of paper, and the modern 3D house made from them" className="w-full self-center rounded-3xl" />
        </div>
        <ul className="mt-10 grid gap-8 md:grid-cols-3">
          {TIPS.map(([title, text]) => <li key={title}><h2 className="font-display text-2xl leading-tight">{title}</h2><p className="mt-2 max-w-[42ch] text-muted-foreground">{text}</p></li>)}
        </ul>
      </div>
    );
  }

  const several = floors.length > 1;
  const [across, down] = spanOf(floors[0].walls).map((n) => n * floors[0].feet);
  const total = built.reduce((sum, f) => sum + f.area, 0);
  const count = (kind: Kind) => floors[floor].walls.flatMap((w) => w.openings).filter((o) => o.kind === kind).length;
  const typed = width ?? toMetres(across).toFixed(1);
  const setSize = (text: string) => {
    setWidth(text);
    const metres = Number(text);
    if (metres >= 3 && metres <= 60 && across > 0) change({ ...resized(plan, toFeet(metres) / across), sized: true });
  };
  const nameRoom = (id: number, kind: RoomKind) => changeFloor({ names: now.rooms.map((r) => ({ ...now.toPicture(r.x, r.y), kind: r.id === id ? kind : r.kind })) });
  const show = (to: Seen) => { setSeen(to); setView(VIEWS[to]); };
  /** Moves an upper floor over the one below, by half a foot */
  const nudge = (x: number, y: number) => changeFloor({ at: [floors[floor].at[0] + x / 2, floors[floor].at[1] + y / 2] });
  const pickFloor = (name: string, legend: string) => several && <Choice legend={legend} name={name} value={String(floor)} onChange={(f) => setFloor(Number(f))} options={floors.map((_, i) => ({ value: String(i), label: FLOORS[i] }))} />;

  return (
    <>
      {upload}
      {adding && (
        <Modal title={`Add the ${FLOORS[floors.length].toLowerCase()}`} note={`It goes on top of the ${FLOORS[floors.length - 1].toLowerCase()}. You can change its walls and rooms afterwards.`} onClose={() => setAdding(false)}>
          {busy ? <p role="status" className="py-4 font-semibold">{busy}</p> : (
            <div className="grid gap-3">
              {([
                ...(source ? [{ icon: Crop, title: "From the same drawing", text: "Choose another plan on the sheet you uploaded.", go: () => { setAdding(false); setChoosing({ ...source, adding: true, same: true }); } }] : []),
                { icon: FileUp, title: "From another file", text: "Upload the plan of this floor as a picture or a PDF.", go: () => more.current?.click() },
                { icon: Copy, title: "Same layout as the floor below", text: "Outside doors become windows.", go: () => addFloor(copyAbove(floors[floors.length - 1])) },
              ]).map(({ icon: Icon, title, text, go }) => (
                <button key={title} type="button" onClick={go} className="flex items-center gap-4 rounded-2xl border border-input bg-card p-4 text-left hover:bg-muted">
                  <Icon aria-hidden className="h-6 w-6 shrink-0" />
                  <span><span className="block font-semibold">{title}</span><span className="block text-sm text-muted-foreground">{text}</span></span>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
      <div className="wrap pb-10">
        <div ref={result} tabIndex={-1} className="grid gap-5 rounded-[2rem] bg-[#c9cfd1] p-5 outline-none sm:p-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h1 className="font-display text-[clamp(2.2rem,4vw,3.25rem)] leading-none">Your house in 3D</h1>
              <div className="dock">
                <Button variant="outline" className="h-11" onClick={() => file.current?.click()} disabled={!!busy}><FileUp /> Another plan</Button>
                <Button variant="outline" className="h-11" onClick={savePicture}><Download /> Save picture</Button>
              </div>
            </div>
            {busy && !adding && <p role="status" className="mt-3 rounded-xl bg-card px-4 py-3 font-semibold">{busy}</p>}
            <div className="-mx-2 mt-3 sm:mx-0">
              <PlanHouse
                model={model} look={look} view={view} onView={setView} onCanvas={(c) => { canvas.current = c; }}
                label={inside ? `Inside of the ${FLOORS[floor].toLowerCase()}: ${now.rooms.length} rooms` : `${whole ? "The whole stand from above, with" : "Outside of"} the house from your plan, in the ${DESIGNS[design].label} design: ${showLength(across)} by ${showLength(down)}, ${floors.length} floor${several ? "s" : ""}`}
              />
            </div>
            <div className="mt-3"><DesignPicker value={design} onChange={(next) => { setStyle({ ...style, ...choicesOf(next) }); if (inside) show("outside"); }} /></div>
            <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Choice legend="Look at" name="plan-look" value={seen} onChange={show} options={seenOptions(!!plot)} />
              <Choice legend="Light" name="plan-light" value={evening ? "evening" : "day"} onChange={(v) => setEvening(v === "evening")} options={[{ value: "day", label: "Day" }, { value: "evening", label: "Evening" }]} />
              {inside && several && <div className="sm:col-span-2">{pickFloor("plan-inside-floor", "Which floor to look into")}</div>}
              <RangeField id="plan-turn" label="Turn, or drag the house" value={view.angle} min={0} max={360} step={5} display={`${view.angle}°`} onChange={(angle) => setView({ ...view, angle })} />
              <RangeField id="plan-tilt" label="Look from" value={view.tilt} min={5} max={88} display={view.tilt < 12 ? "The ground" : view.tilt < 40 ? "A little above" : view.tilt < 75 ? "High up" : "Straight above"} onChange={(tilt) => setView({ ...view, tilt })} />
            </div>
          </div>

          <div className="space-y-4 self-start rounded-3xl bg-card p-5 text-card-foreground">
            <div className={plan.sized ? "" : "-mx-2 rounded-2xl bg-[#fde9c4] p-3 text-[#6b3d00]"}>
              <label htmlFor="plan-real" className="font-semibold">How wide is the {several ? "ground floor" : "house"}, left to right?</label>
              <div className="mt-1.5 flex items-center gap-2">
                <Input id="plan-real" type="number" inputMode="decimal" min={3} max={60} step={0.1} value={typed} onChange={(e) => setSize(e.target.value)} onBlur={() => setWidth(null)} aria-describedby="plan-real-note" className="h-11 w-28 bg-white text-right text-base text-foreground" />
                <span>metres</span>
              </div>
              <p id="plan-real-note" className="mt-2 text-sm">{plan.sized ? `That makes it ${showLength(down)} from front to back.` : "This is our guess. Type the real width from your plan, outside wall to outside wall, and every size and the cost will follow."}</p>
            </div>
            <div aria-live="polite">
              <p className="text-sm font-semibold">Estimated build cost</p>
              <p className="font-display text-5xl leading-none tabular-nums">{money(bill.total)}</p>
              <Between bill={bill} className="mt-1.5 text-sm" />
              <p className="mt-1.5 text-sm text-muted-foreground">{showArea(total)}{several ? ` on ${floors.length} floors` : ""}, about ${Math.round(bill.total / toSquareMetres(total))} per m². <a href="#cost" className="inline-block underline underline-offset-4 max-lg:py-2">See the list of materials</a></p>
            </div>
            <Button asChild variant="outline" className="h-11 w-full"><Link to={standPath(houseCode({ kind: "floors", house: plan, look: { design, roof, cover, roofColour, wall } }))}><Smartphone /> See it full size on the stand</Link></Button>
            <Choice legend="Finish quality" name="plan-quality" value={quality} onChange={(next) => setStyle({ ...style, quality: next })} options={[{ value: "basic", label: "Basic" }, { value: "premium", label: "Premium" }, { value: "luxury", label: "Luxury" }]} />
            <div>
              <h2 className="text-sm font-semibold">Floors</h2>
              <ul className="mt-1 divide-y divide-border">
                {floors.map((_, i) => (
                  <li key={i} className="flex min-h-14 items-center gap-1 py-1.5">
                    <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{FLOORS[i]}</span><span className="text-sm text-muted-foreground">{showArea(built[i].area)}</span></span>
                    {i > 0 && <Button variant="ghost" className="h-11 w-11 px-0" aria-label={`Move the ${FLOORS[i].toLowerCase()} down`} title="Move down" onClick={() => lower(i)}><ArrowDown /></Button>}
                    {several && <Button variant="ghost" className="h-11 w-11 px-0" aria-label={`Remove the ${FLOORS[i].toLowerCase()}`} title="Remove" onClick={() => removeFloor(i)}><Trash2 /></Button>}
                  </li>
                ))}
              </ul>
              {floors.length < FLOORS.length && <Button variant="outline" className="mt-1 h-11 w-full" disabled={!!busy} onClick={() => setAdding(true)}><Plus /> Add a floor</Button>}
            </div>
            <RoofPicker name="plan-roof" value={style} onChange={(next) => setStyle({ ...style, roof: next.roof, cover: next.cover, roofColour: next.roofColour })} />
            <Choice legend="Walls" name="plan-wall" value={wall} onChange={(next) => setStyle({ ...style, wall: next })} options={(Object.keys(WALLS) as Wall[]).map((w) => ({ value: w, label: w === "render" ? "White" : w[0].toUpperCase() + w.slice(1), swatch: WALLS[w].color }))} />
          </div>
        </div>
      </div>

      <Bill bill={bill} own={own} onOwn={setOwn} title={`from my floor plan, ${Math.round(toSquareMetres(total))} m2`} />

      <div className="wrap grid gap-x-12 gap-y-12 pb-14 pt-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section title="Check the walls" note={`We marked ${floors[floor].walls.length} walls, ${count("door")} doors and ${count("window")} windows on ${several ? `the ${FLOORS[floor].toLowerCase()}` : "your drawing"}. ${count("window") ? "Fix anything we missed or got wrong, and the house changes with it." : "To add windows, choose Window and tap the walls where they belong."}`} className="min-w-0">
          <div className="space-y-4">
            {pickFloor("plan-wall-floor", "Which floor to check")}
            <PlanEditor key={floor} plan={floors[floor]} below={below} rooms={now.rooms.map((r) => now.toPicture(r.x, r.y))} onWalls={(walls) => changeFloor({ walls })} onUndo={past.length ? undo : undefined} />
            {floor > 0 && (
              <div className="rounded-3xl bg-card p-5">
                <h3 className="font-semibold">Does this floor sit right on the one below?</h3>
                <p className="mt-1 text-sm text-muted-foreground">The purple dashes show the floor below. Each tap moves this floor by 15 cm.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([["left", ArrowLeft, -1, 0], ["right", ArrowRight, 1, 0], ["back", ArrowUp, 0, -1], ["forward", ArrowDown, 0, 1]] as const).map(([way, Icon, x, y]) => <Button key={way} variant="outline" className="h-11 w-11 px-0" aria-label={`Move this floor ${way}`} title={`Move ${way}`} onClick={() => nudge(x, y)}><Icon /></Button>)}
                  <Button variant="outline" className="h-11" onClick={() => changeFloor({ at: standOn(floors[floor - 1], floors[floor]).at })}>Line it up for me</Button>
                </div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {source && <Button variant="outline" className="h-11" onClick={() => setChoosing(source)} disabled={!!busy}><Crop /> Choose the floors again</Button>}
            <Button variant="outline" className="h-11" onClick={clear}><Trash2 /> Remove this plan</Button>
          </div>
        </Section>
        <div className="space-y-10">
          <Section title={several ? `Rooms on the ${FLOORS[floor].toLowerCase()}` : "Rooms"} note="The numbers are on the drawing. We guess what each room is. Change any that are wrong, and its floor and furniture change too.">
            <ul className="rounded-3xl bg-card px-5 py-1">
              {now.rooms.map((r, i) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-end gap-3 border-b border-border py-3 last:border-b-0">
                  <SelectField id={`room-${r.id}`} label={`Room ${i + 1}`} value={r.kind} onChange={(kind) => nameRoom(r.id, kind as RoomKind)}>
                    {(Object.keys(ROOMS) as RoomKind[]).map((k) => <option key={k} value={k}>{ROOMS[k]}</option>)}
                  </SelectField>
                  <span className="pb-3 text-right font-semibold tabular-nums">{showArea(r.area)}</span>
                </li>
              ))}
              {!now.rooms.length && <li className="py-4">No closed rooms yet. Close the gaps in the outside walls and rooms will appear here.</li>}
            </ul>
          </Section>
          <Section title="Before you build">
            <p className="max-w-[60ch] text-muted-foreground">This is a picture of your idea, not a drawing to build from. The council needs plans from an architect, technologist or draughtsperson registered with the Architects Council of Zimbabwe.{several && " A house with more than one floor also needs an engineer to design its slabs, beams and stairs."}</p>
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
