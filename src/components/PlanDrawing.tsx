import { useMemo } from "react";
import { type Layout, type PlacedRoom } from "@/lib/layout";
import { FLOORS, lengthOf, type FloorPlan } from "@/lib/floor-plan";

const INK = "#1c2a33";

/** About how large a room is between its walls, in metres */
export const roomSize = ({ box }: PlacedRoom) => [box[2] - box[0] - 0.17, box[3] - box[1] - 0.17] as const;

/** One floor drawn the way plans are drawn: walls, doors with their swing, windows and a number in every room */
const Floor = ({ plan, rooms, label }: { plan: FloorPlan; rooms: PlacedRoom[]; label: string }) => {
  const { w, h, walls, names } = plan;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="block w-full rounded-2xl bg-white" style={{ maxHeight: "34rem" }}>
      {walls.map((x, i) => {
        const len = lengthOf(x) || 1;
        const [ux, uy] = [(x.b[0] - x.a[0]) / len, (x.b[1] - x.a[1]) / len];
        const p = (s: number, off = 0): [number, number] => [x.a[0] + ux * s - uy * off, x.a[1] + uy * s + ux * off];
        const openings = [...x.openings].sort((a, b) => a.at - b.at);
        // Solid wall between the openings, and a little past its ends so that the corners close
        const edges = [-x.t / 2, ...openings.flatMap((o) => [o.at - o.w / 2, o.at + o.w / 2]), len + x.t / 2];
        return (
          <g key={i}>
            {edges.flatMap((from, n) => (n % 2 ? [] : [<line key={n} x1={p(from)[0]} y1={p(from)[1]} x2={p(edges[n + 1])[0]} y2={p(edges[n + 1])[1]} stroke={INK} strokeWidth={x.t} />]))}
            {openings.map((o, n) => {
              const [a, b] = [o.at - o.w / 2, o.at + o.w / 2];
              if (o.kind === "window") return <g key={n} stroke="#2b7a9b" strokeWidth={4}>{[-1, 1].map((s) => <line key={s} x1={p(a, (s * x.t) / 3)[0]} y1={p(a, (s * x.t) / 3)[1]} x2={p(b, (s * x.t) / 3)[0]} y2={p(b, (s * x.t) / 3)[1]} />)}</g>;
              if (o.kind === "gap") return null;
              if (o.w > 210) return <line key={n} x1={p(a)[0]} y1={p(a)[1]} x2={p(b)[0]} y2={p(b)[1]} stroke="#b45309" strokeWidth={6} strokeDasharray="24 12" />;
              const [far, swing] = [((o.turn ?? 0) & 1) === 1, (o.turn ?? 0) & 2 ? 1 : -1];
              const [hinge, tip, shut] = far ? [p(b), p(b, o.w * swing), p(a)] : [p(a), p(a, o.w * swing), p(b)];
              return <g key={n} fill="none" stroke="#b45309"><line x1={hinge[0]} y1={hinge[1]} x2={tip[0]} y2={tip[1]} strokeWidth={5} /><path d={`M${tip[0]} ${tip[1]}A${o.w} ${o.w} 0 0 ${swing > 0 === far ? 1 : 0} ${shut[0]} ${shut[1]}`} strokeWidth={2.5} /></g>;
            })}
          </g>
        );
      })}
      {names.map(({ x, y }, i) => {
        const [wide, deep] = roomSize(rooms[i]);
        const fits = rooms[i].name.length * 17 < wide * 100 && deep > 1.5;
        return (
          <g key={i} textAnchor="middle">
            <circle cx={x} cy={y} r={34} fill="#fff" stroke={INK} strokeWidth={3} />
            <text x={x} y={y} dy="0.35em" fontSize={42} fontWeight={700} fill={INK}>{i + 1}</text>
            {fits && <text x={x} y={y + 74} fontSize={31} fill={INK} className="max-sm:hidden">{rooms[i].name}</text>}
          </g>
        );
      })}
    </svg>
  );
};

const metres = (n: number) => n.toFixed(1);

/** The plan of every floor with a list of its rooms */
const PlanDrawing = ({ layout, floors }: { layout: Layout; floors: FloorPlan[] }) => {
  const list = useMemo(() => layout.floors.map(({ rooms }) => rooms.map((r) => { const [w, d] = roomSize(r); return { name: r.name, size: `${metres(w)} × ${metres(d)} m`, area: w * d }; })), [layout]);
  return (
    <div className="space-y-10">
      {floors.map((plan, f) => (
        <section key={f} aria-labelledby={`plan-floor-${f}`} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
          <div className="min-w-0">
            <h3 id={`plan-floor-${f}`} className="mb-3 font-display text-2xl leading-none">{FLOORS[f]}</h3>
            <Floor plan={plan} rooms={layout.floors[f].rooms} label={`Plan of the ${FLOORS[f].toLowerCase()} with ${list[f].length} rooms. They are in the list with the same numbers.`} />
          </div>
          <ol className="rounded-3xl bg-card px-5 py-1 lg:mt-9">
            {list[f].map((r, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b border-border py-2.5 last:border-b-0">
                <span className="font-semibold tabular-nums">{i + 1}</span>
                <span><span className="font-semibold">{r.name}</span><span className="block text-sm tabular-nums text-muted-foreground">about {r.size}</span></span>
                <span className="font-semibold tabular-nums">{Math.round(r.area)} m²</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
};

export default PlanDrawing;
