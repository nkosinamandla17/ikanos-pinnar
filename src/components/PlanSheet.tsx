import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal, SelectField } from "@/components/kit";
import { FLOORS } from "@/lib/floor-plan";
import type { Found, OpenPlan, Part } from "@/lib/open-plan";

/** A plan on the sheet, and which floor it is: 0 for the ground, or null to leave it out */
interface Mark { plan: Found; page: number; floor: number | null }
interface PlanSheetProps {
  open: OpenPlan;
  /** Plans already found on it */
  found: Found[];
  /** Name of the floor to choose a plan for. Without it, people choose every floor of the house. */
  only?: string;
  onBuild: (open: OpenPlan, floors: Found[]) => void;
  onClose: () => void;
}

/** Gives each plan the next free floor, or the one written beside it */
const place = (marks: Mark[], found: Found[], page: number): Mark[] => {
  const next = [...marks];
  const free = (floor: number) => floor < FLOORS.length && !next.some((m) => m.floor === floor);
  for (const plan of found) {
    const floor = plan.level !== undefined && free(plan.level) ? plan.level : FLOORS.findIndex((_, i) => free(i));
    next.push({ plan, page, floor: floor < 0 ? null : floor });
  }
  return next;
};

/** How much of the smaller plan the two share */
const shared = (a: Part, b: Part) => {
  const [w, h] = [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)];
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
};
/** A box drawn over a plan we had already found is a better try at the same floor */
const again = (marks: Mark[], found: Found[], page: number): Mark[] => {
  const old = marks.filter((m) => m.page === page && found.some((f) => shared(m.plan.part, f.part) > 0.5));
  return place(marks.filter((m) => !old.includes(m)), found.map((f) => ({ ...f, level: old.find((m) => m.floor !== null && shared(m.plan.part, f.part) > 0.5)?.floor ?? f.level })), page);
};

/** The whole drawing with every floor plan we found on it, to say which floor is which */
const PlanSheet = ({ open, found, only, onBuild, onClose }: PlanSheetProps) => {
  const [sheet, setSheet] = useState(open);
  const [picture, setPicture] = useState("");
  const [marks, setMarks] = useState<Mark[]>(() => place([], found, open.page));
  const [box, setBox] = useState<Part | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const from = useRef<[number, number] | null>(null);
  const image = useRef<HTMLDivElement>(null);
  const turn = useRef(0);

  const look = async (on: OpenPlan, part?: Part) => {
    const mine = ++turn.current;
    setBusy(true); setSaid("");
    try {
      const { read, readSheet } = await import("@/lib/open-plan");
      const list = part ? await read(on, part) : await readSheet(on);
      if (mine !== turn.current) return;
      if (list.length) setMarks((now) => (part ? again : place)(now, list, on.page));
      else setSaid(part ? "We couldn't find walls in that box. Try again with a little space around the plan." : "We found no floor plan on this page. Try another page, or drag a box around the plan.");
    } catch {
      if (mine === turn.current) setSaid("Something went wrong while reading the drawing. Please try again.");
    } finally {
      if (mine === turn.current) { setBusy(false); setBox(null); }
    }
  };
  useEffect(() => {
    let gone = false;
    setPicture("");
    void sheet.paint({ x: 0, y: 0, w: sheet.w, h: sheet.h }, 1100 / Math.max(sheet.w, sheet.h), 0).then((c) => { if (!gone) setPicture(c.toDataURL("image/jpeg", 0.7)); });
    return () => { gone = true; };
  }, [sheet]);
  // A PDF may have a cover, so its first page is only read once this is open
  const began = useRef(false);
  useEffect(() => {
    if (began.current) return;
    began.current = true;
    if (found.length) return;
    if (open.pages > 1) void look(open); else setSaid("We couldn't find the walls by ourselves. Drag a box around one floor plan and we'll look closer.");
  }, [found, open]);

  const spot = (e: PointerEvent): [number, number] => {
    const b = image.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * sheet.w, Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) * sheet.h];
  };
  const between = ([x, y]: [number, number], [a, b]: [number, number]): Part => ({ x: Math.min(x, a), y: Math.min(y, b), w: Math.abs(a - x), h: Math.abs(b - y) });
  const up = (e: PointerEvent) => {
    if (!from.current) return;
    const part = between(from.current, spot(e));
    from.current = null;
    if (part.w > sheet.w * 0.06 && part.h > sheet.h * 0.06) { setBox(part); void look(sheet, part); } else setBox(null);
  };
  const choose = (at: number, floor: number | null) => setMarks((now) => now.map((m, i) => (i === at ? { ...m, floor } : floor !== null && m.floor === floor ? { ...m, floor: now[at].floor } : m)));
  const chosen = marks.filter((m) => m.floor !== null).sort((a, b) => a.floor! - b.floor!);
  const style = (p: Part) => ({ left: `${(p.x / sheet.w) * 100}%`, top: `${(p.y / sheet.h) * 100}%`, width: `${(p.w / sheet.w) * 100}%`, height: `${(p.h / sheet.h) * 100}%` });
  const count = marks.length;

  return (
    <Modal
      title={only ? `Which plan is the ${only.toLowerCase()}?` : "Which floor is which?"} onClose={onClose}
      note={`${count ? `We found ${count} floor plan${count > 1 ? "s" : ""}. ` : ""}${only ? "Choose the one to add." : count > 1 ? "Check the floor beside each one." : ""} Did we miss one, or get one wrong? Drag a box around it on the drawing.`}
    >
      {sheet.pages > 1 && (
        <SelectField id="plan-page" label="Page" value={String(sheet.page)} onChange={(n) => void sheet.turnTo(Number(n)).then((next) => { setBox(null); setSheet(next); if (!marks.some((m) => m.page === next.page)) void look(next); })}>
          {Array.from({ length: Math.min(60, sheet.pages) }, (_, i) => <option key={i} value={i + 1}>Page {i + 1}</option>)}
        </SelectField>
      )}
      <div
        ref={image} className="relative mx-auto w-fit max-w-full cursor-crosshair touch-none select-none overflow-hidden border border-border"
        onPointerDown={(e) => { if (e.button || busy) return; from.current = spot(e); setBox(null); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (from.current) setBox(between(from.current, spot(e))); }} onPointerUp={up} onPointerCancel={() => { from.current = null; setBox(null); }}
      >
        {picture ? <img src={picture} alt="Your whole drawing" draggable={false} className="block max-h-[42vh] max-w-full" /> : <p className="p-10">Opening the page…</p>}
        {marks.map((m, i) => m.page === sheet.page && (
          <div key={i} aria-hidden className={`pointer-events-none absolute border-[3px] ${only || m.floor !== null ? "border-[#1d4ed8] bg-[#1d4ed8]/10" : "border-[#6b7280]"}`} style={style(m.plan.part)}>
            <span className={`absolute left-0 top-0 grid h-8 min-w-8 place-items-center px-1 text-lg font-bold text-white ${only || m.floor !== null ? "bg-[#1d4ed8]" : "bg-[#4b5563]"}`}>{i + 1}</span>
          </div>
        ))}
        {box && <div className="pointer-events-none absolute border-[3px] border-dashed border-[#c2410c] bg-[#c2410c]/10" style={style(box)} />}
      </div>
      <p role="status" className={busy || said ? "rounded-xl bg-muted px-4 py-3" : "sr-only"}>{busy ? "Looking for walls, doors and windows…" : said}</p>
      {count > 0 && (
        <ul className="divide-y divide-border">
          {marks.map((m, i) => (
            <li key={i} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4 py-3">
              <img src={m.plan.plan.picture} alt="" className="h-20 w-full border border-border bg-white object-contain" />
              {only
                ? <div className="flex flex-wrap items-center justify-between gap-3"><span className="font-semibold">Plan {i + 1}{sheet.pages > 1 ? `, page ${m.page}` : ""}</span><Button className="h-11" disabled={busy} onClick={() => onBuild(sheet, [m.plan])}>Add this one</Button></div>
                : (
                  <SelectField id={`plan-floor-${i}`} label={`Plan ${i + 1}${sheet.pages > 1 ? `, page ${m.page}` : ""}`} value={m.floor === null ? "" : String(m.floor)} onChange={(v) => choose(i, v === "" ? null : Number(v))}>
                    {FLOORS.map((name, f) => <option key={name} value={f}>{name}</option>)}
                    <option value="">Leave out</option>
                  </SelectField>
                )}
            </li>
          ))}
        </ul>
      )}
      {!only && <Button size="lg" className="w-full px-5 sm:w-fit" disabled={busy || !chosen.length} onClick={() => onBuild(sheet, chosen.map((m) => m.plan))}>{chosen.length > 1 ? `Build the house with ${chosen.length} floors` : "Build the house"}</Button>}
    </Modal>
  );
};

export default PlanSheet;
