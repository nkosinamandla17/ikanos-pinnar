import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Move, RotateCcw, RotateCw, Send, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import HouseModel from "@/components/HouseModel";
import PlanHouse from "@/components/PlanHouse";
import RangeField from "@/components/RangeField";
import ShareHouse from "@/components/ShareHouse";
import SiteView from "@/components/SiteView";
import { PageHead, Section } from "@/components/kit";
import { arSupported, quickLook } from "@/lib/ar";
import { VIEWS, type View } from "@/lib/house-views";
import { DEFAULT_PLAN } from "@/lib/plan";
import { footprint, houseCode, readHouse, type SharedHouse } from "@/lib/share-house";
import { standHouse } from "@/lib/stand-house";
import type { Show, StandAr } from "@/tour/stand-ar";

const SAMPLE: SharedHouse = { kind: "plan", plan: { ...DEFAULT_PLAN, floors: 1, roof: "hip" } };
const metres = (n: number) => `${Number(n.toFixed(2))} m`;

/** What this phone can do. "looking" until we know. */
type Phone = "looking" | "ar" | "apple" | "none";

const Stand = () => {
  const { hash } = useLocation();
  const code = hash.slice(1);
  const sent = useMemo(() => (code ? readHouse(code) : null), [code]);
  const shared = sent ?? SAMPLE;
  const what = useMemo(() => standHouse(shared), [shared]);
  const [across, down] = footprint(shared);
  const floors = what.floors.length;

  const [phone, setPhone] = useState<Phone>("looking");
  const [sending, setSending] = useState(false);
  const plot = "model" in what.house && what.house.model.plot;
  const [view, setView] = useState<View>(plot ? VIEWS.stand : { angle: 330, tilt: 16, zoom: 1 });
  const look = useMemo(() => ({ inside: false, evening: false, floor: 0, whole: !!plot }), [plot]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [show, setShow] = useState<Show>("house");
  const [file, setFile] = useState<{ url: string; picture: string } | "making" | "failed" | null>(null);
  /** The house kept on this phone, for a stand without signal */
  const [kept, setKept] = useState<"no" | "busy" | "yes">("no");
  const overlay = useRef<HTMLDivElement>(null);
  const running = useRef<StandAr | null>(null);
  const drawn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let gone = false;
    if (quickLook()) setPhone("apple");
    else void arSupported().then((yes) => {
      if (gone) return;
      setPhone(yes ? "ar" : "none");
      if (yes) void import("@/tour/stand-ar").catch(() => undefined); // ready before the tap, because the camera only opens straight after it
    });
    return () => { gone = true; running.current?.end(); };
  }, []);
  useEffect(() => { setFile(null); setKept("no"); }, [what]);
  useEffect(() => () => { if (file && typeof file === "object") URL.revokeObjectURL(file.url); }, [file]);

  const start = async () => {
    setOpen(true); setShow("house"); setPlaced(false);
    try {
      const { startStandAr } = await import("@/tour/stand-ar");
      running.current = await startStandAr({ overlay: overlay.current!, what, onReady: setReady, onPlaced: setPlaced, onEnd: () => { running.current = null; setOpen(false); setReady(false); setPlaced(false); } });
    } catch {
      setOpen(false);
      toast.error("The camera view couldn't start. Allow camera access and try again.");
    }
  };
  /** iPhones need the whole house as a file first. Making it takes a few seconds. */
  const makeFile = async () => {
    setFile("making");
    try {
      const { houseFile } = await import("@/tour/quick-look");
      const url = URL.createObjectURL(await houseFile(what));
      setFile({ url, picture: drawn.current?.querySelector("canvas")?.toDataURL("image/png") ?? `${import.meta.env.BASE_URL}icon.svg` });
    } catch {
      setFile("failed");
    }
  };
  const keep = async () => {
    setKept("busy");
    try {
      const { fetchHouse } = await import("@/tour/stand-ar");
      await fetchHouse(what);
      setKept(navigator.onLine ? "yes" : "no");
    } catch {
      setKept("no");
      toast.error("That didn't work. Check your connection and try again.");
    }
  };
  const change = (next: Show) => { setShow(next); running.current?.show(next); };

  return (
    <>
      <PageHead title="See the house on the stand, full size" action={<>
        <Button size="lg" variant={phone === "ar" ? "outline" : "default"} onClick={() => setSending(true)}><Send /> Send this house</Button>
        {phone === "ar" && <Button size="lg" onClick={start}><Smartphone /> See it here</Button>}
      </>}>
        {sent ? "Someone sent you this house. Go to the stand, open this page on your phone, and the house stands on the ground in front of you." : "Go to the stand with your phone and the house stands on the ground in front of you, at its real size. No app needed."}
      </PageHead>

      <div className="wrap space-y-14 pb-14">
        {code && !sent && <p role="alert" className="rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">This link is not complete, so we're showing a sample house. Ask for the link again, and open it by tapping it.</p>}
        <div className="grid gap-6 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-10">
          <div ref={drawn} className="min-w-0">
            {shared.kind === "plan"
              ? <HouseModel plan={shared.plan} angle={view.angle} onAngleChange={(angle) => setView({ ...view, angle })} dimensions label="The house in 3D" className="max-h-[60svh] w-full" />
              : "model" in what.house && <PlanHouse key={code} model={what.house.model} look={look} view={view} onView={setView} label="The house in 3D" />}
            <div className="mx-auto mt-3 max-w-sm"><RangeField id="stand-turn" label="Turn the house, or drag it" value={view.angle} min={0} max={360} step={5} display={`${view.angle}°`} onChange={(angle) => setView({ ...view, angle })} /></div>
          </div>
          <div className="self-start rounded-3xl bg-card p-5 text-card-foreground">
            <p className="font-semibold">{sent ? "The house" : "Sample house"}</p>
            <dl className="mt-2 divide-y divide-border">
              {[["Across the front", metres(across)], ["Front to back", metres(down)], ["Floors", String(floors)], ["Floor area", `${what.area} m²`]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
            </dl>
            <div aria-live="polite" className="mt-4">
              {phone === "ar" && <p>Your phone can do this. Press <strong>See it here</strong> when you are at the stand.</p>}
              {phone === "ar" && !!navigator.serviceWorker?.controller && (kept === "yes"
                ? <p className="mt-3"><strong>Saved on this phone.</strong> Open this same link at the stand. It works without internet.</p>
                : <><p className="mt-3">No signal at the stand? Save the house on this phone before you go.</p><Button variant="outline" className="mt-3 h-11 w-full" disabled={kept === "busy"} onClick={keep}>{kept === "busy" ? "Saving…" : "Save it on this phone"}</Button></>)}
              {phone === "none" && <p>This device can't stand the house on the ground. Send it to an iPhone, or to an Android phone with Chrome and Google Play Services for AR. On any phone you can <a href="#tape" onClick={(e) => { e.preventDefault(); document.getElementById("tape")?.scrollIntoView(); }} className="inline-block underline underline-offset-4 max-lg:py-2">mark it out with a tape</a>.</p>}
              {phone === "apple" && (typeof file === "object" && file ? (
                <>
                  <p>Ready. Tap the picture, then point your phone at the ground.</p>
                  {/* The phone opens its own viewer only for a link that holds nothing but a picture */}
                  <a rel="ar" href={file.url} className="mt-3 block rounded-2xl border border-input bg-[#c9cfd1] p-3"><img src={file.picture} alt="Stand the house on the ground, full size" className="max-h-44 w-full object-contain" /></a>
                  <p className="mt-2 text-sm text-muted-foreground">If you pinch the house it changes size. Bring it back to 100% to see the real size.</p>
                </>
              ) : (
                <>
                  <p>{file === "failed" ? "The house couldn't be made ready. Check your connection and try again." : "Your iPhone or iPad can do this. Getting the house ready takes a few seconds."}</p>
                  <Button className="mt-3 h-11 w-full" disabled={file === "making"} onClick={makeFile}><Smartphone /> {file === "making" ? "Getting it ready…" : "Get the house ready"}</Button>
                </>
              ))}
            </div>
            {!sent && <p className="mt-4 border-t border-border pt-4">To see your own, <Link to="/planner" className="inline-block underline underline-offset-4 max-lg:py-2">plan a house</Link> or <Link to="/floor-plan" className="inline-block underline underline-offset-4 max-lg:py-2">use your floor plan</Link>.</p>}
          </div>
        </div>

        <Section title="At the stand">
          <ol className="grid gap-8 md:grid-cols-3">
            {[["Stand where the front will be", "Face the back of the stand, about 5 metres in front of the house. Point the phone at the ground and move it slowly from side to side."], ["Tap the ground", "Yellow lines show the size of the house. Tap to put it down. Turn it and move it with the buttons."], ["Walk around it", shared.kind === "plan" ? "Change to walls only to compare the outside walls with what has been built." : "Change to walls only to compare them with what has been built. Every door and window shows its width."]].map(([title, text], i) => (
              <li key={title}><p aria-hidden className="font-display text-4xl leading-none text-steel">{i + 1}</p><h3 className="mt-2 font-display text-2xl leading-tight">{title}</h3><p className="mt-2 max-w-[42ch] text-muted-foreground">{text}</p></li>
            ))}
          </ol>
          <p className="mt-6 max-w-[74ch]">A phone can be a few centimetres out, and more on a large stand or in bright sun. Use it to look and to spot mistakes. For setting out the house and for payments, measure with a tape.</p>
        </Section>

        <section id="tape" aria-labelledby="tape-title" className="rounded-[2rem] bg-secondary p-6 text-secondary-foreground sm:p-10">
          <h2 id="tape-title" className="font-display text-4xl leading-none">Mark it out with a tape</h2>
          <p className="mt-3 max-w-[62ch] text-secondary-foreground/80">This works on any phone, or on paper. You need four pegs, some string and a long tape.</p>
          <ol className="mt-6 max-w-[62ch] list-decimal space-y-3 pl-5 text-lg marker:font-semibold">
            <li>Put a peg where the left corner of the front will be.</li>
            <li>Measure <strong>{metres(across)}</strong> along the front and put in the second peg.</li>
            <li>Measure <strong>{metres(down)}</strong> back from each of them for the last two pegs.</li>
            <li>Measure from corner to corner, both ways. When both are <strong>{metres(Math.hypot(across, down))}</strong>, the corners are square. Tie the string around the pegs.</li>
          </ol>
          <p className="mt-6 max-w-[62ch] text-secondary-foreground/80">These are the outside sizes of the {floors > 1 ? "ground floor" : "house"}. Ask the council how far from the boundary you have to stay, and measure from the survey pegs.</p>
        </section>
      </div>
      {shared.kind === "plan" && <SiteView plan={shared.plan} />}

      {/* Over the camera picture. The controls are at the bottom, where the thumb is. */}
      <div ref={overlay} className={open ? "fixed inset-0 z-50 flex flex-col justify-between gap-3 p-3" : "hidden"}>
        <div className="flex items-start justify-between gap-3">
          <p className="rounded-xl bg-secondary px-4 py-3 font-semibold text-secondary-foreground" aria-live="polite">
            {placed ? "Walk around it. It is full size." : ready ? "Tap where the middle of the front wall goes" : "Point at the ground and move slowly"}
          </p>
          <Button variant="secondary" className="h-12 w-12 px-0" aria-label="Close" onClick={() => running.current?.end()}><X /></Button>
        </div>
        {placed && (
          <div className="space-y-3 rounded-3xl bg-card p-3 text-card-foreground">
            <div className="grid grid-cols-6 gap-2 [&>button]:h-12 [&>button]:min-w-0 [&>button]:px-0">
              <Button variant="outline" aria-label="Turn left" onClick={() => running.current?.turn(-5)}><RotateCcw /></Button>
              <Button variant="outline" aria-label="Turn right" onClick={() => running.current?.turn(5)}><RotateCw /></Button>
              {([["Move left half a metre", -0.5, 0, ArrowLeft], ["Move right half a metre", 0.5, 0, ArrowRight], ["Move further away", 0, 0.5, ArrowUp], ["Move nearer", 0, -0.5, ArrowDown]] as const).map(([label, x, z, Icon]) => <Button key={label} variant="outline" aria-label={label} onClick={() => running.current?.move(x, z)}><Icon /></Button>)}
            </div>
            <Choice legend="Show" name="stand-show" value={show} onChange={change} options={[{ value: "house", label: "House" }, { value: "walls", label: "Walls only" }, { value: "ground", label: "Outline" }]} />
            <Button variant="outline" className="h-12 w-full" onClick={() => running.current?.again()}><Move /> Put it somewhere else</Button>
          </div>
        )}
      </div>
      {sending && <ShareHouse code={sent ? code : houseCode(shared)} onClose={() => setSending(false)} />}
    </>
  );
};

export default Stand;
