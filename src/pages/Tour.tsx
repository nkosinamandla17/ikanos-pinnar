import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Ruler, RotateCw, Share2, Smartphone, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import { Field, Modal, PageHead, SelectField } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { arSupported } from "@/lib/ar";
import { money } from "@/lib/plan";
import { newId } from "@/lib/property";
import { roomsOf, starter, type TourRoom } from "@/lib/rooms";
import { CABINETS, FLOORS, FURNITURE, GROUPS, MAX_ITEMS, WALL_PAINTS, decodeTour, encodeTour, findSpot, fits, hasKitchen, intoRoom, type Design, type Item, type Kind, type SharedTour } from "@/lib/tour";
import { showLength } from "@/lib/units";
import RoomScene, { type View } from "@/tour/RoomScene";
import { startAr, type ArTool } from "@/tour/ar";

const swatches = <T extends string>(set: Record<T, readonly [string, string]>) =>
  (Object.keys(set) as T[]).map((value) => ({ value, label: set[value][0], swatch: set[value][1] }));

const ApplyDialog = ({ unitId, onClose }: { unitId: string; onClose: () => void }) => {
  const { live, apply } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const sent = await apply({
      unitId, name: String(f.get("name")).trim(), email: String(f.get("email")), income: Number(f.get("income")), credit: Number(f.get("credit")), late: Number(f.get("late")),
    });
    setBusy(false);
    if (!sent) return;
    toast("Application sent. A person will review it.");
    onClose();
  };
  return (
    <Modal title="Apply for this home" note={live ? "Your details go only to the owner of this home, who uses them to decide on your application." : "Demo form: use made-up details. They're saved in this browser only."} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="apply-name" name="name" label="Full name" required pattern=".*\S.*" maxLength={80} />
        <Field id="apply-email" name="email" label="Email" type="email" required maxLength={120} />
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <Field id="apply-income" name="income" label="Monthly income (US$)" type="number" min={0} required />
          <Field id="apply-credit" name="credit" label="Credit score" type="number" min={300} max={850} required />
          <Field id="apply-late" name="late" label="Late rents, past year" type="number" min={0} max={12} defaultValue={0} required />
        </div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Send application</Button></div>
      </form>
    </Modal>
  );
};

const Tour = () => {
  const { unitId } = useParams();
  const { hash } = useLocation();
  const { data, home, listings, ready } = usePortfolio();
  const unit = [...data.units, ...home.units, ...listings].find((u) => u.id === unitId);
  const shared = useMemo(() => decodeTour(hash.slice(1)), [hash]);
  const rooms = useMemo((): TourRoom[] => {
    const all = unit ? roomsOf(unit) : [];
    if (!shared) return all;
    // A shared link opens the room it was made in, at the size it had then
    const id = shared.id ?? "main";
    const known = all.find((r) => r.id === id);
    const sent = { id, label: known?.label ?? "Shared room", room: shared.room, estimated: known?.estimated };
    return known ? all.map((r) => (r === known ? sent : r)) : [sent, ...all];
  }, [unit, shared]);
  const name = unit?.name ?? shared?.name;

  if (!ready && !unit) return <p className="wrap py-20 text-lg" role="status">Loading the tour…</p>;
  if (!rooms.length || !name) {
    return <PageHead title="This tour isn't available" action={<Button asChild size="lg"><Link to="/#homes">See homes to rent</Link></Button>}>The link may be incomplete, or the home has been removed.</PageHead>;
  }
  return <Home key={`${unitId}${hash}`} name={name} rooms={rooms} shared={shared} rent={unit?.rent} applyTo={listings.some((u) => u.id === unitId) ? unitId : undefined} />;
};

interface HomeProps { name: string; rooms: TourRoom[]; shared: SharedTour | null; rent?: number; applyTo?: string }

/** Keeps track of the room being toured, and of what was done in each one */
const Home = ({ rooms, shared, ...rest }: HomeProps) => {
  const [id, setId] = useState(shared?.id ?? "main");
  const [designs, setDesigns] = useState<Record<string, Design>>(shared ? { [shared.id ?? "main"]: shared.design } : {});
  const place = rooms.find((r) => r.id === id) ?? rooms[0];
  const room = useMemo(() => place.room, [place.room.w, place.room.d, place.room.h, place.room.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Studio key={place.id} {...rest} place={{ ...place, room }} rooms={rooms} start={designs[place.id] ?? starter(room)} onLeave={(design, next) => { setDesigns((all) => ({ ...all, [place.id]: design })); setId(next); }} />;
};

interface StudioProps extends Omit<HomeProps, "shared"> { place: TourRoom; start: Design; onLeave: (design: Design, next: string) => void }

const Studio = ({ name, place, rooms, start, rent, applyTo, onLeave }: StudioProps) => {
  const { room } = place;
  const { unitId } = useParams();
  const [design, setDesign] = useState(start);
  const [view, setView] = useState<View>("above");
  const [selected, setSelected] = useState<string | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [applying, setApplying] = useState(false);
  const [broken, setBroken] = useState(false);
  const [ar, setAr] = useState<"unknown" | "no" | "yes" | "open">("unknown");
  const [arTool, setArTool] = useState<ArTool>("sofa");
  const [arReady, setArReady] = useState(false);
  const [arDistance, setArDistance] = useState<number | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const session = useRef<XRSession | null>(null);
  const tool = useRef(arTool);
  tool.current = arTool;
  const mounted = useRef(true);
  const piece = design.items.find((i) => i.id === selected);

  useEffect(() => {
    mounted.current = true;
    arSupported().then((yes) => mounted.current && setAr(yes ? "yes" : "no"));
    return () => { mounted.current = false; session.current?.end().catch(() => undefined); };
  }, []);
  useEffect(() => {
    if (!stream) return;
    if (video.current) video.current.srcObject = stream;
    return () => stream.getTracks().forEach((t) => t.stop());
  }, [stream]);

  const set = (part: Partial<Design>) => setDesign((d) => ({ ...d, ...part }));
  const replace = useCallback((item: Item) => setDesign((d) => ({ ...d, items: d.items.map((i) => (i.id === item.id ? item : i)) })), []);

  const addPiece = (kind: Kind) => {
    const item = design.items.length < MAX_ITEMS ? findSpot(kind, design.items, room, newId("i")) : null;
    if (!item) {
      toast(`There's no free space for the ${FURNITURE[kind].label.toLowerCase()}. Move or remove something first.`);
      return;
    }
    set({ items: [...design.items, item] });
    setSelected(item.id);
    setMeasuring(false);
    // On its side a phone is too short to keep the room in view, so go back up to it
    if (matchMedia("(max-width: 1023px) and (max-height: 500px)").matches) stage.current?.scrollIntoView({ block: "start" });
  };
  const tryPlace = (item: Item, why: string) => {
    const next = intoRoom(item, room);
    if (fits(next, design.items, room)) replace(next);
    else toast(why);
  };
  const nudge = (dx: number, dz: number) => piece && tryPlace({ ...piece, x: piece.x + dx, z: piece.z + dz }, "Something is in the way.");

  const turnPiece = () => piece && tryPlace({ ...piece, turn: ((piece.turn + 1) % 4) as Item["turn"] }, "There isn't room to turn it here.");
  const removePiece = () => {
    if (!piece) return;
    set({ items: design.items.filter((i) => i.id !== piece.id) });
    setSelected(null);
    toast(`${FURNITURE[piece.kind].label} removed.`, { action: { label: "Undo", onClick: () => setDesign((d) => ({ ...d, items: [...d.items, piece] })) } });
  };

  const openCamera = async () => {
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (!mounted.current) return next.getTracks().forEach((t) => t.stop());
      setStream(next);
      setView("camera");
      if (!design.items.length) toast("Add furniture or appliances to see them over your camera.");
    } catch {
      toast.error("Couldn't open the camera. Allow camera access and use a secure (https) address.");
    }
  };
  const changeView = (next: View) => {
    if (next === "camera") return void openCamera();
    setStream(null);
    setView(next);
  };
  const openAr = async () => {
    setAr("open");
    try {
      session.current = await startAr({
        overlay: overlay.current!, room, design, tool: () => tool.current, onReady: setArReady, onMeasure: setArDistance,
        onEnd: () => { session.current = null; setArReady(false); setArDistance(null); setAr("yes"); },
      });
    } catch {
      setAr("yes");
      toast.error("AR couldn't start. Allow camera access and try again.");
    }
  };

  // The furniture most people want in this room comes first
  const first = { open: "Living", living: "Living", kitchen: "Kitchen and laundry", bedroom: "Bedroom", bathroom: "Bathroom" }[room.kind ?? "open"];
  const groups = [...GROUPS].sort((a, b) => Number(b.label === first) - Number(a.label === first));

  const share = async () => {
    const url = `${location.origin}/tour/${unitId}#${encodeTour({ name, room, id: place.id, design })}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: `Tour of ${name}`, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Tour link copied. It includes your furniture and finishes.");
    } catch {
      toast.error("Your browser blocked copying. Check its clipboard permission and try again.");
    }
  };

  return (
    <>
      <PageHead title={`Look around ${name}`} action={
        <>
          <Button size="lg" variant={applyTo ? "outline" : "default"} className="px-5" onClick={share}><Share2 /> Share tour</Button>
          {applyTo && <Button size="lg" className="px-5" onClick={() => setApplying(true)}>Apply for this home</Button>}
        </>
      }>
        {place.label}, {showLength(room.w)} by {showLength(room.d)}, {showLength(room.h)} high{place.estimated ? " (estimated, not measured)" : ""}.{rent ? ` ${money(rent)} a month.` : ""} Furniture is shown at real size. Everything in the room is a design idea, not a photo of this home.
      </PageHead>
      <div className="wrap flex flex-col gap-4 pb-10 lg:grid lg:gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="max-lg:contents lg:sticky lg:top-20 lg:flex lg:flex-col lg:self-start">
          {/* On a phone the room stays in view while the controls below it scroll */}
          <div ref={stage} className="z-20 -mx-4 bg-background px-4 py-2 max-lg:sticky max-lg:top-0 lg:m-0 lg:p-0 [@media(max-height:500px)]:static">
          <div className="relative h-[42svh] overflow-hidden rounded-3xl bg-[#d6d9da] lg:aspect-[3/2] lg:h-auto [@media(max-height:500px)]:h-[70svh]">
            {stream && <video ref={video} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover" />}
            {broken ? (
              <p className="absolute inset-0 grid place-items-center p-8 text-center text-lg">Your browser can't show 3D. Turn on hardware acceleration, or try another browser.</p>
            ) : (
              <RoomScene room={room} design={design} view={view} selected={selected} measuring={measuring} onSelect={setSelected} onMove={replace} onMeasure={setDistance} onError={() => setBroken(true)} />
            )}
            {measuring && (
              <p className="pointer-events-none absolute left-3 top-3 rounded-md bg-secondary px-3 py-2 font-semibold text-secondary-foreground" aria-live="polite">
                {distance === null ? "Tap two points to measure between them" : showLength(distance)}
              </p>
            )}
          </div>
          </div>
          {rooms.length > 1 && (
            <div className="lg:order-first lg:mb-4">
              <Choice legend="Room" name="room" value={place.id} onChange={(next) => { setStream(null); onLeave(design, next); }} options={rooms.map((r) => ({ value: r.id, label: r.label }))} />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3 lg:mt-4">
            <div className="min-w-72 flex-1"><Choice legend="View" name="view" value={view} onChange={changeView} options={[{ value: "above", label: "From above" }, { value: "walk", label: "Walk through" }, { value: "camera", label: "Over camera" }]} /></div>
            <Button variant={measuring ? "secondary" : "outline"} className="h-12" aria-pressed={measuring} onClick={() => { setMeasuring(!measuring); setSelected(null); }}><Ruler /> Measure</Button>
            {(ar === "yes" || ar === "open") && <Button className="h-12" onClick={openAr} disabled={ar === "open"}><Smartphone /> Open in AR</Button>}
          </div>
          <p className="text-muted-foreground lg:mt-3">
            {view === "walk" ? "Drag to look around. On a computer, click the room, then use the arrow keys to walk." : view === "camera" ? "Furniture is laid over the camera picture. It doesn't follow your movements or measure your real room." : "Drag to turn the room, scroll or pinch to zoom. Drag furniture to move it."}
            {ar === "no" && " Tracked AR needs an Android phone with Chrome."}
          </p>
          {view === "walk" && <WalkButtons docked={!piece} />}
        </div>

        <div className="space-y-6">
          {design.items.length > 0 && (
            <Button variant="outline" className="h-11 w-full" onClick={() => {
              const before = design.items;
              set({ items: [] });
              setSelected(null);
              toast("Room emptied.", { action: { label: "Undo", onClick: () => set({ items: before }) } });
            }}>Empty the room</Button>
          )}
          {groups.map(({ label, kinds }) => (
          <div key={label}>
            <h2 className="mb-2 font-display text-2xl leading-none">{label}</h2>
            <div className="grid grid-cols-2 gap-2">
              {kinds.map((k) => (
                <button key={k} type="button" onClick={() => addPiece(k)} className="min-h-14 rounded-xl border border-input bg-card px-3 py-1.5 text-left leading-tight hover:bg-accent">
                  <span className="block font-semibold">{FURNITURE[k].label}</span>
                  <span className="text-sm text-muted-foreground">{showLength(FURNITURE[k].w)} wide</span>
                </button>
              ))}
            </div>
          </div>
          ))}
          {design.items.length > 0 && (
            <div className="rounded-3xl bg-card p-5">
              <SelectField id="piece" label="Selected piece" value={selected ?? ""} onChange={(v) => setSelected(v || null)}>
                <option value="">None</option>
                {design.items.map((i, n) => <option key={i.id} value={i.id}>{n + 1}. {FURNITURE[i.kind].label}</option>)}
              </SelectField>
              {piece && (
                <div className="max-lg:hidden">
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {([["Left", -0.5, 0], ["Right", 0.5, 0], ["Back", 0, -0.5], ["Front", 0, 0.5]] as const).map(([label, x, z]) => <Button key={label} variant="outline" className="h-11 px-1" aria-label={`Move ${label.toLowerCase()} 15 centimetres`} onClick={() => nudge(x, z)}>{label}</Button>)}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button variant="outline" className="h-11" disabled={!!FURNITURE[piece.kind].hangs} onClick={turnPiece}><RotateCw /> Turn</Button>
                    <Button variant="outline" className="h-11" onClick={removePiece}><Trash2 /> Remove</Button>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="space-y-4">
            <h2 className="font-display text-2xl leading-none">Try finishes</h2>
            <Choice legend="Walls" name="wall" value={design.wall} onChange={(wall) => set({ wall })} options={swatches(WALL_PAINTS)} />
            <Choice legend="Floor" name="floor" value={design.floor} onChange={(floor) => set({ floor })} options={swatches(FLOORS)} />
            {hasKitchen(room) && <Choice legend="Kitchen cabinets" name="cabinet" value={design.cabinet} onChange={(cabinet) => set({ cabinet })} options={swatches(CABINETS)} />}
          </div>
        </div>
      </div>

      {piece && (
        <div className="dock dock-first dock-tall flex-col !items-stretch lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold" aria-live="polite">{FURNITURE[piece.kind].label}</p>
            <Button variant="ghost" className="-mr-3" onClick={() => setSelected(null)}>Done</Button>
          </div>
          <div className="grid grid-cols-6 gap-1 min-[375px]:gap-2 [&>button]:min-w-0">
            {([["left", -0.5, 0, ArrowLeft], ["right", 0.5, 0, ArrowRight], ["back", 0, -0.5, ArrowUp], ["front", 0, 0.5, ArrowDown]] as const).map(([way, x, z, Icon]) => <Button key={way} variant="outline" className="px-0" aria-label={`Move ${way} 15 centimetres`} onClick={() => nudge(x, z)}><Icon /></Button>)}
            <Button variant="outline" className="px-0" aria-label="Turn" disabled={!!FURNITURE[piece.kind].hangs} onClick={turnPiece}><RotateCw /></Button>
            <Button variant="outline" className="px-0" aria-label="Remove" onClick={removePiece}><Trash2 /></Button>
          </div>
        </div>
      )}

      {/* Shown over the camera while AR is running */}
      <div ref={overlay} className={ar === "open" ? "fixed inset-0 z-50 flex flex-col justify-between p-4" : "hidden"}>
          <p className="self-start rounded-md bg-secondary px-3 py-2 font-semibold text-secondary-foreground" aria-live="polite">
            {!arReady ? "Point at the floor and move slowly" : arTool === "measure" ? (arDistance === null ? "Tap to mark two points" : `About ${showLength(arDistance)}`) : "Tap to place"}
          </p>
        <div className="flex items-end gap-2">
        <SelectField id="ar-tool" className="min-w-0 flex-1" label="" value={arTool} onChange={(v) => setArTool(v as ArTool)}>
          {GROUPS.map(({ label, kinds }) => (
            <optgroup key={label} label={label}>{kinds.map((k) => <option key={k} value={k}>Place: {FURNITURE[k].label}, real size</option>)}</optgroup>
          ))}
          <option value="model">Place: small model of {name}</option>
          <option value="measure">Measure a distance</option>
        </SelectField>
          <Button variant="secondary" className="h-12" onClick={() => session.current?.end()}><X /> Close</Button>
        </div>
      </div>
      {applying && applyTo && <ApplyDialog unitId={applyTo} onClose={() => setApplying(false)} />}
    </>
  );
};

/** On-screen arrows for touch. They send the same keys the 3D view listens for. */
const WalkButtons = ({ docked }: { docked: boolean }) => {
  const press = (key: string) => document.querySelector("canvas[role=application]")?.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
  return (
    <div className={`${docked ? "dock dock-first" : "flex"} gap-2 lg:mt-3 lg:max-w-md`}>
      {[["ArrowLeft", "Turn left"], ["ArrowUp", "Forward"], ["ArrowDown", "Back"], ["ArrowRight", "Turn right"]].map(([key, label]) => <Button key={key} variant="outline" className="h-11 min-w-0 flex-1 whitespace-normal px-1 leading-tight" onClick={() => press(key)}>{label}</Button>)}
    </div>
  );
};

export default Tour;
