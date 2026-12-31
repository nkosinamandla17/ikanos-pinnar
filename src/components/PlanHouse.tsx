import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import No3D from "@/components/No3D";
import type { PlanModel, createPlanHouse } from "@/tour/plan-house";

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** One dropped download shouldn't cost someone the 3D house */
const load3D = async () => {
  for (const wait of [1500, 4000]) {
    try { return await import("@/tour/plan-house"); } catch { await later(wait); }
  }
  return import("@/tour/plan-house");
};

export interface View { angle: number; tilt: number; zoom: number }
interface PlanHouseProps {
  model: PlanModel;
  look: { inside: boolean; evening: boolean; /** The floor to look into */ floor: number };
  view: View;
  onView: (view: View) => void;
  label: string;
  /** Hands over the canvas, to save a picture of it */
  onCanvas?: (canvas: HTMLCanvasElement | null) => void;
}

/** The house in 3D. Drag to turn it; the buttons bring it closer. */
const PlanHouse = ({ model, look, view, onView, label, onCanvas }: PlanHouseProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const house = useRef<ReturnType<typeof createPlanHouse> | null>(null);
  const [mode, setMode] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useRef({ model, look, view, onCanvas });
  latest.current = { model, look, view, onCanvas };
  const drag = useRef<{ x: number; y: number; view: View } | null>(null);

  useEffect(() => {
    let gone = false;
    load3D().then(({ createPlanHouse }) => {
      if (gone || !canvas.current) return;
      const made = createPlanHouse(canvas.current, { onReady: () => { if (!gone) { setMode("ready"); latest.current.onCanvas?.(canvas.current); } } });
      house.current = made;
      made.setLook(latest.current.look);
      made.setView(latest.current.view);
      made.setModel(latest.current.model);
    }).catch(() => { if (!gone) setMode("failed"); });
    return () => { gone = true; house.current?.destroy(); house.current = null; };
  }, []);
  useEffect(() => { house.current?.setModel(model); }, [model]);
  useEffect(() => { house.current?.setLook(look); }, [look]);
  useEffect(() => { house.current?.setView(view); }, [view]);

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, view };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const angle = (((from.view.angle - (e.clientX - from.x) * 0.45) % 360) + 360) % 360;
    // With a finger, up and down scrolls the page
    const tilt = e.pointerType === "touch" ? view.tilt : Math.min(88, Math.max(5, from.view.tilt + (e.clientY - from.y) * 0.3));
    onView({ ...view, angle: Math.round(angle), tilt: Math.round(tilt) });
  };
  const end = () => { drag.current = null; };
  const zoom = (by: number) => onView({ ...view, zoom: Math.min(3, Math.max(0.7, Math.round(view.zoom * by * 100) / 100)) });

  if (mode === "failed") return <No3D />;
  return (
    <div className="relative">
      <canvas
        ref={canvas} role="img" aria-label={label}
        className={`block aspect-[4/3] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing sm:aspect-[3/2] ${mode === "ready" ? "" : "invisible"}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      />
      {mode === "loading" && <p role="status" className="absolute inset-0 grid place-items-center text-lg">Building your house in 3D…</p>}
      {mode === "ready" && (
        <div className="absolute bottom-2 right-2 flex gap-1.5">
          <Button variant="outline" className="h-11 w-11 bg-card px-0" aria-label="Closer" title="Closer" onClick={() => zoom(1.25)}><Plus /></Button>
          <Button variant="outline" className="h-11 w-11 bg-card px-0" aria-label="Further away" title="Further away" onClick={() => zoom(0.8)}><Minus /></Button>
        </div>
      )}
    </div>
  );
};

export default PlanHouse;
