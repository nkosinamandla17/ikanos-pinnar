import { useEffect, useRef, useState, type PointerEvent } from "react";
import HouseDrawing, { type HouseProps } from "@/components/HouseDrawing";
import type { createHouse } from "@/tour/house";

/** The plan as a realistic 3D house. A drawing stands in while it loads, or where a browser has no 3D. */
const HouseModel = ({ evening = false, ...props }: HouseProps & { evening?: boolean }) => {
  const { plan, angle, onAngleChange, plot = true, dimensions = false, label, className } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const house = useRef<ReturnType<typeof createHouse> | null>(null);
  const [mode, setMode] = useState<"loading" | "ready" | "drawing">("loading");
  const latest = useRef(props);
  latest.current = props;
  const drag = useRef<{ x: number; angle: number } | null>(null);

  useEffect(() => {
    let gone = false;
    import("@/tour/house").then(({ createHouse }) => {
      if (gone || !canvas.current) return;
      house.current = createHouse(canvas.current, { plot, dimensions, evening });
      house.current.setPlan(latest.current.plan);
      house.current.setAngle(latest.current.angle);
      setMode("ready");
    }).catch(() => { if (!gone) setMode("drawing"); });
    return () => { gone = true; house.current?.destroy(); house.current = null; };
  }, [plot, dimensions, evening]);
  useEffect(() => { if (mode === "ready") house.current?.setPlan(plan); }, [plan, mode]);
  useEffect(() => { if (mode === "ready") house.current?.setAngle(angle); }, [angle, mode]);

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    drag.current = { x: e.clientX, angle };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current || !onAngleChange) return;
    const next = drag.current.angle - (e.clientX - drag.current.x) * 0.45;
    onAngleChange(Math.round(((next % 360) + 360) % 360));
  };
  const end = () => { drag.current = null; };

  return (
    <>
      {mode !== "ready" && <HouseDrawing {...props} />}
      {mode !== "drawing" && (
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          className={`${mode === "ready" ? "" : "hidden"} object-contain ${className ?? ""} ${onAngleChange ? "cursor-grab touch-pan-y select-none active:cursor-grabbing" : ""}`}
          {...(onAngleChange && { onPointerDown: down, onPointerMove: move, onPointerUp: end, onPointerCancel: end })}
        />
      )}
    </>
  );
};

export default HouseModel;
