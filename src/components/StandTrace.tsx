import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Plus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Spot } from "@/lib/stand-plan";

const MOST = 12;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

interface StandTraceProps {
  src: string;
  w: number;
  h: number;
  /** Corners as parts of the picture, from 0 to 1, in the order they were tapped */
  points: Spot[];
  /** The side along the road, drawn in another colour */
  road: number;
  onPoints: (points: Spot[]) => void;
}

/** A picture of the stand's drawing. Tap its corners one after another, and drag them until they fit. */
const StandTrace = ({ src, w, h, points, road, onPoints }: StandTraceProps) => {
  const box = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  const from = useRef<{ x: number; y: number; at: Spot } | null>(null);
  const full = points.length >= MOST;

  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (full || (e.target as HTMLElement).closest("button")) return;
    const r = e.currentTarget.getBoundingClientRect();
    onPoints([...points, [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]]);
  };
  const put = (i: number, [x, y]: Spot) => onPoints(points.map((p, n) => (n === i ? [clamp(x), clamp(y)] : p)));
  const down = (i: number) => (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, at: points[i] }; setHeld(i); };
  const move = (i: number) => (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (from.current && r && held === i) put(i, [from.current.at[0] + (e.clientX - from.current.x) / r.width, from.current.at[1] + (e.clientY - from.current.y) / r.height]);
  };
  const up = () => { from.current = null; setHeld(null); };
  const key = (i: number) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.02 : 0.0025;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    put(i, [points[i][0] + by[0], points[i][1] + by[1]]);
  };
  const near = held === null ? null : points[held];
  const [cw, ch] = [(box.current?.clientWidth ?? 0) * 3, (box.current?.clientHeight ?? 0) * 3];

  return (
    <div className="space-y-3">
      {/* The button below adds a corner without a pointer */}
      <div ref={box} onClick={tap} className="relative cursor-crosshair touch-manipulation select-none overflow-hidden rounded-2xl bg-white ring-1 ring-border" style={{ aspectRatio: `${w} / ${h}` }}>
        <img src={src} alt="The drawing of your stand" draggable={false} className="absolute inset-0 h-full w-full" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
          {points.length > 2 && <polygon points={points.map(([x, y]) => `${x * 100},${y * 100}`).join(" ")} fill="#1d4ed8" fillOpacity={0.14} />}
          {points.map(([x, y], i) => {
            const last = i === points.length - 1;
            if (last && points.length < 3) return null;
            const [p, q] = points[(i + 1) % points.length];
            return <line key={i} x1={x * 100} y1={y * 100} x2={p * 100} y2={q * 100} stroke={i === road ? "#b45309" : "#1d4ed8"} strokeWidth={i === road ? 6 : 3} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>
        {points.map(([x, y], i) => (
          <button
            key={i} type="button" aria-label={`Corner ${i + 1}. Drag it, or move it with the arrow keys.`}
            onPointerDown={down(i)} onPointerMove={move(i)} onPointerUp={up} onPointerCancel={up} onKeyDown={key(i)}
            className="group absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none place-items-center focus-visible:outline-none" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-[#1d4ed8] text-xs font-bold text-white shadow-[0_0_0_1.5px_#000] group-focus-visible:ring-4 group-focus-visible:ring-[#1d4ed8]/50">{i + 1}</span>
          </button>
        ))}
        {near && (
          <div aria-hidden className={`pointer-events-none absolute top-2 h-28 w-28 overflow-hidden rounded-full border-4 border-white shadow-[0_0_0_2px_#000] ${near[0] < 0.5 ? "right-2" : "left-2"}`}>
            <div className="absolute inset-0 bg-white bg-no-repeat" style={{ backgroundImage: `url("${src}")`, backgroundSize: `${cw}px ${ch}px`, backgroundPosition: `${52 - near[0] * cw}px ${52 - near[1] * ch}px` }} />
            <span className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-[#1d4ed8]" /><span className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-[#1d4ed8]" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={!points.length} onClick={() => onPoints(points.slice(0, -1))}><Undo2 /> Remove the last corner</Button>
        <Button type="button" variant="outline" className="h-11" disabled={full} onClick={() => onPoints([...points, [0.5, 0.5]])}><Plus /> Add a corner in the middle</Button>
      </div>
    </div>
  );
};

export default StandTrace;
