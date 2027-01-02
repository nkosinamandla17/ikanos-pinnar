import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import { lengthOf, type FloorPlan, type Kind, type Opening, type PlanWall } from "@/lib/floor-plan";
import { showLength, toFeet } from "@/lib/units";

type Tool = "wall" | Kind | "erase";
const TOOLS: { value: Tool; label: string }[] = [{ value: "wall", label: "Add wall" }, { value: "door", label: "Door" }, { value: "window", label: "Window" }, { value: "gap", label: "Open gap" }, { value: "erase", label: "Remove" }];
const HELP: Record<Tool, string> = {
  wall: "Drag along the drawing to add a wall. It lines up with the walls it meets.",
  door: "Tap a wall to put a door there, or drag along the wall to set its width. Tap a door again to turn it. One wider than 2.1 m in an outside wall becomes a garage door.",
  window: "Tap a wall to put a window there, or drag along the wall to set its width.",
  gap: "Tap a wall to open it up with no door, or drag along the wall to set the width.",
  erase: "Tap a door, a window or a wall to remove it.",
};
const UPSTAIRS = "Tap a wall to put a door there, or drag along the wall to set its width. Tap a door again to turn it. In an outside wall it becomes a glass door with a balcony, or it opens onto the roof below.";
const COLOURS: Record<Kind, string> = { door: "#c2410c", window: "#0e7490", gap: "#a16207" };
const NAMES: Record<Kind, string> = { door: "door", window: "window", gap: "open gap" };
const WIDTHS: Record<Kind, number> = { door: toFeet(0.85), window: toFeet(1.5), gap: toFeet(1.2) };

type Point = [number, number];
const along = (w: PlanWall, [x, y]: Point) => {
  const len = lengthOf(w) || 1;
  const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
  const [dx, dy] = [x - w.a[0], y - w.a[1]];
  return { len, at: dx * ux + dy * uy, off: Math.abs(dx * uy - dy * ux), ux, uy };
};
const spotOn = (w: PlanWall, at: number): Point => { const { ux, uy } = along(w, w.a); return [w.a[0] + ux * at, w.a[1] + uy * at]; };

interface PlanEditorProps { plan: FloorPlan; /** Where to write the number of each room */ rooms: { x: number; y: number }[]; /** Walls of the floor below, when there is one */ below?: PlanWall[]; onWalls: (walls: PlanWall[]) => void; onUndo?: () => void }

/** The drawing with the walls we found on top, to check and correct */
const PlanEditor = ({ plan, rooms, below, onWalls, onUndo }: PlanEditorProps) => {
  const { walls, w, h, feet } = plan;
  const [tool, setTool] = useState<Tool>("wall");
  const [large, setLarge] = useState(false);
  const [draft, setDraft] = useState<{ from: Point; to: Point } | null>(null);
  const [mark, setMark] = useState<{ wall: number; from: number; to: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const usual = [...walls].map((x) => x.t).sort((a, b) => a - b)[walls.length >> 1] ?? toFeet(0.15) / feet;

  /** Where a tap landed on the drawing, and how many points a finger covers */
  const spot = (e: PointerEvent): { p: Point; reach: number } => {
    const box = svg.current!.getBoundingClientRect();
    const k = w / box.width;
    return { p: [(e.clientX - box.left) * k, (e.clientY - box.top) * k], reach: 16 * k };
  };
  const nearest = (p: Point, reach: number) => {
    let best: { i: number; at: number; off: number } | null = null;
    walls.forEach((x, i) => { const { len, at, off } = along(x, p); const d = Math.max(0, off - x.t / 2, -at, at - len); if (d < reach && (!best || d < best.off)) best = { i, at: Math.min(len, Math.max(0, at)), off: d }; });
    return best as { i: number; at: number; off: number } | null;
  };
  const change = (i: number, openings: Opening[]) => onWalls(walls.map((x, n) => (n === i ? { ...x, openings: openings.sort((a, b) => a.at - b.at) } : x)));
  const remove = (i: number) => onWalls(walls.filter((_, n) => n !== i));

  /** Lines a new wall up with level and upright, and with the walls it starts or ends on */
  const snapped = (from: Point, to: Point, reach: number): [Point, Point] => {
    const pull = (p: Point): Point => {
      for (const x of walls) for (const end of [x.a, x.b]) if (Math.hypot(end[0] - p[0], end[1] - p[1]) < reach) return end;
      const near = nearest(p, reach);
      return near ? spotOn(walls[near.i], near.at) : p;
    };
    const a = pull(from);
    let b: Point = to;
    const lean = Math.abs((Math.atan2(to[1] - a[1], to[0] - a[0]) * 180) / Math.PI) % 180;
    const [level, upright] = [lean < 10 || lean > 170, Math.abs(lean - 90) < 10];
    if (level) b = [to[0], a[1]];
    if (upright) b = [a[0], to[1]];
    const end = pull(b);
    return [a, level ? [end[0], a[1]] : upright ? [a[0], end[1]] : end];
  };

  const place = (i: number, from: number, to: number, kind: Kind) => {
    const wall = walls[i];
    const len = lengthOf(wall);
    const there = wall.openings.findIndex((o) => Math.abs(o.at - (from + to) / 2) < o.w / 2);
    const dragged = Math.abs(to - from) * feet > 1.2;
    if (there >= 0 && !dragged) {
      const now = wall.openings[there];
      const next: Opening = now.kind === kind && kind === "door" ? { ...now, turn: (((now.turn ?? 0) + 1) % 4) as Opening["turn"] } : { ...now, kind };
      return change(i, wall.openings.map((o, n) => (n === there ? next : o)));
    }
    const wide = Math.min(len, dragged ? Math.abs(to - from) : WIDTHS[kind] / feet);
    const at = Math.min(len - wide / 2, Math.max(wide / 2, (from + to) / 2));
    change(i, [...wall.openings.filter((o) => Math.abs(o.at - at) >= (o.w + wide) / 2 - 0.5), { at, w: wide, kind, ...(kind === "door" ? { turn: 0 as const } : {}) }]);
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    const { p, reach } = spot(e);
    if (tool === "wall") { e.currentTarget.setPointerCapture(e.pointerId); setDraft({ from: p, to: p }); return; }
    const near = nearest(p, reach);
    if (!near) return;
    if (tool === "erase") {
      const there = walls[near.i].openings.findIndex((o) => Math.abs(o.at - near.at) < o.w / 2);
      if (there >= 0) change(near.i, walls[near.i].openings.filter((_, n) => n !== there)); else remove(near.i);
      return;
    }
    if (e.pointerType !== "touch") e.currentTarget.setPointerCapture(e.pointerId);
    setMark({ wall: near.i, from: near.at, to: near.at });
  };
  /** How far along a wall a point is, kept between its two ends */
  const within = (i: number, p: Point) => { const { len, at } = along(walls[i], p); return Math.min(len, Math.max(0, at)); };
  const move = (e: PointerEvent) => {
    const { p } = spot(e);
    if (draft) setDraft({ ...draft, to: p });
    if (mark) setMark({ ...mark, to: within(mark.wall, p) });
  };
  // The end is where the finger lifts: on a quick drag the last move may not have been drawn yet
  const up = (e: PointerEvent) => {
    const { p, reach } = spot(e);
    if (draft) {
      const [a, b] = snapped(draft.from, p, reach * 0.8);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * feet > 1) onWalls([...walls, { a, b, t: usual, openings: [] }]);
    }
    if (mark && tool !== "wall" && tool !== "erase") place(mark.wall, mark.from, within(mark.wall, p), tool);
    setDraft(null); setMark(null);
  };
  const cancel = () => { setDraft(null); setMark(null); };
  const key = (i: number, opening?: number) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (tool === "erase") { if (opening === undefined) remove(i); else change(i, walls[i].openings.filter((_, n) => n !== opening)); }
    else if (tool !== "wall") { const at = opening === undefined ? lengthOf(walls[i]) / 2 : walls[i].openings[opening].at; place(i, at, at, tool); }
  };
  const label = (x: PlanWall) => {
    const count = (["door", "window", "gap"] as Kind[]).map((k) => [x.openings.filter((o) => o.kind === k).length, NAMES[k]] as const).filter(([n]) => n).map(([n, name]) => `${n} ${name}${n > 1 ? "s" : ""}`);
    return `Wall, ${showLength(lengthOf(x) * feet)}${count.length ? `, with ${count.join(" and ")}` : ""}`;
  };
  /** Lines can be picked with the keyboard, except while drawing a new wall */
  const usable = (name: string) => (tool === "wall" ? {} : { tabIndex: 0, role: "button", "aria-label": name });
  const line = draft && snapped(draft.from, draft.to, 12);

  return (
    <div className="space-y-3">
      <Choice legend="What do you want to change?" name="plan-tool" value={tool} onChange={(next) => setTool(next)} options={TOOLS} />
      <p className="min-h-[3em] text-muted-foreground">{below && tool === "door" ? UPSTAIRS : HELP[tool]}</p>
      <div className="overflow-auto rounded-2xl border border-border bg-white" tabIndex={large ? 0 : undefined} role={large ? "region" : undefined} aria-label={large ? "Your floor plan, enlarged" : undefined}>
        <svg
          ref={svg} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={`Your floor plan with ${walls.length} walls marked on it`}
          className={`block select-none ${large ? "w-[220%] max-w-none" : "w-full"} ${tool === "wall" ? "cursor-crosshair touch-none" : "cursor-pointer"}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
        >
          {plan.picture && <image href={plan.picture} width={w} height={h} opacity={0.5} />}
          {below?.map((x, i) => <line key={`below-${i}`} x1={x.a[0]} y1={x.a[1]} x2={x.b[0]} y2={x.b[1]} stroke="#7c3aed" strokeOpacity={0.55} strokeWidth={w / 260} strokeDasharray={`${w / 90} ${w / 140}`} pointerEvents="none" />)}
          {walls.map((x, i) => (
            <g key={i}>
              <line x1={x.a[0]} y1={x.a[1]} x2={x.b[0]} y2={x.b[1]} stroke="#1d4ed8" strokeOpacity={0.75} strokeWidth={Math.max(x.t, w / 160)} strokeLinecap="square" {...usable(label(x))} onKeyDown={key(i)} className="outline-offset-2 focus-visible:outline focus-visible:outline-4" />
              {x.openings.map((o, n) => {
                const [p, q] = [spotOn(x, o.at - o.w / 2), spotOn(x, o.at + o.w / 2)];
                return <line key={n} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={COLOURS[o.kind]} strokeWidth={Math.max(x.t, w / 160) * 1.25} {...usable(`${NAMES[o.kind][0].toUpperCase()}${NAMES[o.kind].slice(1)}, ${showLength(o.w * feet)} wide`)} onKeyDown={key(i, n)} className="outline-offset-2 focus-visible:outline focus-visible:outline-4" />;
              })}
            </g>
          ))}
          {rooms.map((r, i) => (
            <g key={i} pointerEvents="none" aria-hidden>
              <circle cx={r.x} cy={r.y} r={w / 48} fill="#111" />
              <text x={r.x} y={r.y} dy="0.36em" textAnchor="middle" fontSize={w / 36} fontWeight={600} fill="#fff">{i + 1}</text>
            </g>
          ))}
          {line && <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} stroke="#1d4ed8" strokeWidth={usual} strokeDasharray={`${w / 60} ${w / 120}`} />}
          {mark && (() => { const [p, q] = [spotOn(walls[mark.wall], mark.from), spotOn(walls[mark.wall], mark.to)]; return <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={tool === "wall" || tool === "erase" ? "#000" : COLOURS[tool]} strokeWidth={usual * 1.6} />; })()}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {([["Wall", "#1d4ed8"], ["Door", COLOURS.door], ["Window", COLOURS.window], ["Open gap", COLOURS.gap], ...(below ? [["Floor below", "#7c3aed"]] : [])] as [string, string][]).map(([name, colour]) => <li key={name} className="flex items-center gap-2"><span className="h-3 w-6 rounded-sm" style={{ background: colour }} />{name}</li>)}
        </ul>
        <div className="flex gap-2">
          <Button variant="outline" className="h-11" onClick={onUndo} disabled={!onUndo}><Undo2 /> Undo</Button>
          <Button variant="outline" className="h-11" onClick={() => setLarge(!large)}>{large ? <ZoomOut /> : <ZoomIn />} {large ? "Smaller" : "Larger"}</Button>
        </div>
      </div>
    </div>
  );
};

export default PlanEditor;
