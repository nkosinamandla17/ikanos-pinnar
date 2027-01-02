import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ArrowDown, ImageUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import HouseStudy from "@/components/HouseStudy";
import PhotoPosts from "@/components/PhotoPosts";
import RangeField from "@/components/RangeField";
import { PageHead } from "@/components/kit";
import { readPhoto } from "@/components/TicketDialog";
import { useStored } from "@/hooks/use-stored";
import { START, STOREY, coloursOf, isMarks, measure, type Marks } from "@/lib/house-photo";
import { isHouseStyle, styled, type HouseStyle } from "@/lib/house-style";
import { LAYOUT, garageWide, nearLayout, usualBaths, usualBeds, usualDepth } from "@/lib/layout";

/** What someone set by hand. Everything else follows from the picture. */
interface Own { width?: number; depth?: number; beds?: number; baths?: number; cars: 0 | 1 | 2; side: "left" | "right" }
interface Saved { picture: string; w: number; h: number; marks: Marks; /** The corners are marked, so the plan can be shown */ ready: boolean; own: Own; style: HouseStyle }
const isSaved = (v: unknown): v is Saved | null => {
  const s = v as Saved;
  return v === null || (!!s && typeof s.picture === "string" && s.picture.startsWith("data:image/") && s.w > 0 && s.h > 0 && isMarks(s.marks) && !!s.own && [0, 1, 2].includes(s.own.cars) && isHouseStyle(s.style));
};

const TIPS = [
  ["A picture from the front", "Stand straight in front of the house, far enough to see both corners and the ground. A little from the side works too."],
  ["You show us the corners", "Put a post on each corner and one on the front door. A door is about 2.03 m high, so from that we know how large the house is."],
  ["What a picture can't show", "Nobody can see the rooms inside, the back or the foundations in a picture. We work out a plan that fits a house of this size. The real one may be different."],
];
const SAMPLE: Marks = { posts: [{ x: 0.175, top: 0.408, foot: 0.662 }, { x: 0.825, top: 0.408, foot: 0.662 }], door: { x: 0.381, top: 0.459, foot: 0.649 }, floors: 1 };

const metres = (n: number) => `${n.toFixed(1)} m`;
const half = (n: number) => Math.round(n * 2) / 2;

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = src; });

const HousePicture = () => {
  const [saved, setSaved] = useStored<Saved | null>("ikainos-house-picture-1", null, isSaved);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);

  const open = async (get: () => Promise<File>, marks = START) => {
    setBusy(true);
    try {
      const picture = await readPhoto(await get());
      const { naturalWidth: w, naturalHeight: h } = await load(picture);
      const before = saved;
      setSaved({ picture, w, h, marks, ready: false, own: { cars: 0, side: "left" }, style: styled("simple") });
      if (before?.ready) toast("New picture opened.", { action: { label: "Undo", onClick: () => setSaved(before) } });
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      toast.error("That file couldn't be read as a picture. Try a JPG or PNG.");
    } finally {
      setBusy(false);
    }
  };
  const take = (chosen?: File | null) => { if (chosen) void open(async () => chosen); };
  const sample = () => void open(async () => {
    const answer = await fetch(`${import.meta.env.BASE_URL}sample-house.webp`);
    if (!answer.ok) throw new Error("no sample");
    return new File([await answer.blob()], "house.webp", { type: "image/webp" });
  }, SAMPLE);

  const size = useMemo(() => (saved ? measure(saved.marks, saved.w, saved.h) : null), [saved]);
  const floors = saved?.marks.floors ?? 1;
  const own = saved?.own;
  const cars = own?.cars ?? 0;
  const side = own?.side ?? "left";
  /** The whole front, with a garage when there is one */
  const width = half(Math.min(LAYOUT.most, Math.max(LAYOUT.least + garageWide(cars), own?.width ?? size?.width ?? 12)));
  const main = width - garageWide(cars);
  const depth = half(Math.min(main > LAYOUT.deep ? LAYOUT.deep : LAYOUT.most, Math.max(LAYOUT.least, own?.depth ?? size?.depth ?? usualDepth(main, floors))));
  const beds = own?.beds ?? usualBeds(main * depth * floors, floors);
  const baths = own?.baths ?? usualBaths(beds, floors);
  const brief = useDeferredValue(useMemo(() => ({ width: main, depth, floors, beds, baths, cars, garage: side }), [main, depth, floors, beds, baths, cars, side]));
  const ready = !!saved?.ready;
  const layout = useMemo(() => (ready ? nearLayout(brief) : null), [brief, ready]);

  /** Once the house is there, go to it */
  const jump = useRef(false);
  useEffect(() => {
    if (!layout || !jump.current) return;
    jump.current = false;
    result.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    result.current?.focus({ preventScroll: true });
  }, [layout]);

  const input = <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Picture of the house" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; take(chosen); }} />;

  if (!saved) {
    return (
      <div className="wrap pb-14">
        {input}
        <div className="grid gap-8 rounded-[2rem] bg-[#c9cfd1] p-5 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <div className="flex flex-col justify-center">
            <h1 className="max-w-[15ch] font-display text-[clamp(2.6rem,5.4vw,4.25rem)] leading-[0.98]">Seen a house you like? See what it takes to build</h1>
            <p className="mt-4 max-w-[48ch] text-lg">Upload a picture of it. You get its size, a plan that could be behind it, and every material it needs with the price in US dollars.</p>
            <div
              onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
              className={`mt-6 rounded-3xl border-2 border-dashed p-5 sm:p-7 ${over ? "border-foreground bg-card" : "border-foreground/40 bg-card/60"}`}
            >
              {busy ? <p role="status" className="py-3 text-lg font-semibold">Opening the picture…</p> : (
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" className="px-5" onClick={() => file.current?.click()}><ImageUp /> Choose a picture</Button>
                  <Button size="lg" variant="outline" className="px-5" onClick={sample}>Try our sample house</Button>
                </div>
              )}
              <p className="mt-4 text-sm"><span className="max-lg:hidden">You can also drop a picture here. </span>It stays on this device: nothing is sent to us.</p>
            </div>
          </div>
          <img src={`${import.meta.env.BASE_URL}house-picture.webp`} width={1100} height={860} alt="A picture of a house with posts on its corners, next to the plan and the list of materials made from it" className="w-full self-center rounded-3xl" />
        </div>
        <ul className="mt-10 grid gap-8 md:grid-cols-3">
          {TIPS.map(([title, text]) => <li key={title}><h2 className="font-display text-2xl leading-tight">{title}</h2><p className="mt-2 max-w-[42ch] text-muted-foreground">{text}</p></li>)}
        </ul>
      </div>
    );
  }

  const { marks, picture, w, h, style } = saved;
  const change = (part: Partial<Saved>) => setSaved({ ...saved, ...part });
  /** New marks give a new size, so a size set by hand no longer counts */
  const setMarks = (next: Marks) => change({ marks: next, own: { ...saved.own, width: undefined, depth: undefined } });
  const setOwn = (part: Partial<Own>) => change({ own: { ...saved.own, ...part } });
  const corners = (many: string) => {
    const [a, b] = [marks.posts[0], marks.posts.at(-1)!];
    setMarks({ ...marks, posts: many === "2" ? [a, b] : [a, { x: a.x + (b.x - a.x) * 0.66, top: (a.top + b.top) / 2, foot: (a.foot + b.foot) / 2 }, b] });
  };
  const show = async () => {
    let next = style;
    try {
      const image = await load(picture);
      const [cw, ch] = [120, Math.round((120 * h) / w)];
      const canvas = Object.assign(document.createElement("canvas"), { width: cw, height: ch });
      const c = canvas.getContext("2d")!;
      c.drawImage(image, 0, 0, cw, ch);
      const { wall, roof } = coloursOf(c.getImageData(0, 0, cw, ch).data, cw, ch, marks);
      next = { ...style, wall, ...(roof ? { roof: "hip" as const, roofColour: roof, cover: undefined } : { roof: "flat" as const, roofColour: undefined, cover: undefined }) };
    } catch {
      // The colours are only a help: people can set them
    }
    jump.current = true;
    change({ ready: true, style: next });
  };
  const remove = () => { const before = saved; setSaved(null); toast("Picture removed from this browser.", { action: { label: "Undo", onClick: () => setSaved(before) } }); };
  const fewer = layout && layout.brief.beds < brief.beds ? layout.brief.beds : 0;
  const grown = layout && (layout.brief.width > brief.width || layout.brief.depth > brief.depth) ? layout.brief : null;

  return (
    <>
      {input}
      <PageHead title={ready ? "What this house takes to build" : "Mark the house in your picture"} action={ready
        ? <Button variant="outline" className="h-11" onClick={() => file.current?.click()} disabled={busy}><ImageUp /> Another picture</Button>
        : <Button size="lg" className="h-11" onClick={show} disabled={!size}><ArrowDown /> Show the plan and the cost</Button>}>
        {ready ? "Move a post and everything below follows." : "Drag every post to a corner of the house: ▲ to the edge of the roof, ▼ to the ground. Then put the blue one on the front door."}
      </PageHead>
      <div className="wrap grid gap-6 pb-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
        <div className="mx-auto w-full" style={{ maxWidth: `min(100%, ${(70 * w) / h}vh)` }}><PhotoPosts src={picture} w={w} h={h} marks={marks} onMarks={setMarks} /></div>
        <div className="space-y-5 self-start rounded-3xl bg-card p-5 sm:p-7">
          <Choice legend="What does the picture show?" name="photo-sides" value={String(marks.posts.length)} onChange={corners} options={[{ value: "2", label: "Only the front" }, { value: "3", label: "The front and a side" }]} />
          <Choice legend="Can you see the front door?" name="photo-door" value={marks.door ? "yes" : "no"} onChange={(v) => setMarks({ ...marks, door: v === "yes" ? START.door : null })} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
          <Choice legend="How many floors?" name="photo-floors" value={String(marks.floors)} onChange={(v) => setMarks({ ...marks, floors: Number(v) })} options={["1", "2", "3"].map((v) => ({ value: v, label: v }))} />
          <div aria-live="polite" className="border-t border-border pt-4">
            {size ? (
              <>
                <p className="text-sm font-semibold">Measured from your picture</p>
                <p className="font-display text-4xl leading-tight tabular-nums">{metres(size.width)} wide{size.depth !== null && <>, {metres(size.depth)} deep</>}</p>
                <p className="mt-1 text-muted-foreground">
                  {marks.door ? `The walls are ${metres(size.height)} high, counted from a door of 2.03 m.` : `Counted from walls of ${metres(floors * STOREY)}, which is usual for ${floors === 1 ? "one floor" : `${floors} floors`}. With the front door in sight it gets more exact.`}
                  {size.depth === null && " We can't see how deep the house is, so we start with a usual depth."}
                </p>
              </>
            ) : <p className="font-semibold text-[#8a1c12]">These marks don't make a house yet. Put ▲ at the roof and ▼ at the ground on every corner.</p>}
          </div>
          {ready && <Button variant="outline" className="h-11" onClick={remove}><Trash2 /> Remove this picture</Button>}
        </div>
      </div>

      {ready && (
        <div ref={result} tabIndex={-1} className="scroll-mt-20 outline-none">
          {layout ? (
            <HouseStudy
              layout={layout} style={style} onStyle={(next) => change({ style: next })} title="Built from your picture" file="from a picture"
              planTitle="A plan that could be behind it"
              planNote="The outside comes from your picture. The rooms are our suggestion for a house of this size: the plan it was really built from may be different."
            >
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">Colours are read from your picture. Nobody can see the back or the inside, so change what you know.</p>
                <RangeField id="picture-width" label="Width of the front" value={width} min={LAYOUT.least + garageWide(cars)} max={LAYOUT.most} step={0.5} display={metres(width)} onChange={(n) => setOwn({ width: n })} />
                <RangeField id="picture-depth" label="Front to back" value={depth} min={LAYOUT.least} max={main > LAYOUT.deep ? LAYOUT.deep : LAYOUT.most} step={0.5} display={metres(depth)} onChange={(n) => setOwn({ depth: n })} />
                <RangeField id="picture-beds" label="Bedrooms" value={beds} min={1} max={7} display={String(beds)} onChange={(n) => setOwn({ beds: n, baths: undefined })} />
                <RangeField id="picture-baths" label="Bathrooms" value={baths} min={1} max={4} display={String(baths)} onChange={(n) => setOwn({ baths: n })} />
                {grown && <p role="status" className="rounded-xl bg-[#fde9c4] p-3 text-sm text-[#6b3d00]">{brief.floors > 1 ? "With stairs inside, this" : "This"} size is too small for a plan. We drew it {metres(grown.width + garageWide(cars))} wide and {metres(grown.depth)} deep.</p>}
                {(fewer > 0 || layout.brief.baths < brief.baths) && <p role="status" className="rounded-xl bg-[#fde9c4] p-3 text-sm text-[#6b3d00]">{fewer ? `Only ${fewer} bedroom${fewer > 1 ? "s" : ""} and ${layout.brief.baths} bathroom${layout.brief.baths > 1 ? "s" : ""} fit` : `Only ${layout.brief.baths} bathroom${layout.brief.baths > 1 ? "s fit" : " fits"}`} in this size. Make the house larger for more.</p>}
                <Choice legend="Garage in the front" name="picture-cars" value={String(cars)} onChange={(v) => setOwn({ cars: Number(v) as Own["cars"] })} options={[{ value: "0", label: "None" }, { value: "1", label: "1 car" }, { value: "2", label: "2 cars" }]} />
                <Choice legend={cars ? "Side of the garage and the living room" : "Side of the living room"} name="picture-side" value={side} onChange={(v) => setOwn({ side: v as Own["side"] })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
              </div>
            </HouseStudy>
          ) : <div className="wrap pb-14"><p className="rounded-3xl bg-card p-6 text-lg">We found no plan for a house of this size. Check the posts on the picture, above all the one on the door.</p></div>}
        </div>
      )}
    </>
  );
};

export default HousePicture;
