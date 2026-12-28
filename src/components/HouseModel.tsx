import { useEffect, useRef, useState, type PointerEvent } from "react";
import HouseDrawing, { type HouseProps } from "@/components/HouseDrawing";
import type { SiteLight } from "@/lib/site-light";
import type { createHouse } from "@/tour/house";

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** One dropped download shouldn't cost someone the 3D house */
const load3D = async () => {
  for (const wait of [1500, 4000]) {
    try { return await import("@/tour/house"); } catch { await later(wait); }
  }
  return import("@/tour/house");
};

interface ModelProps extends HouseProps {
  evening?: boolean;
  /** To place the house in a photo: camera height in degrees, and the photo's light */
  site?: { tilt: number; light: SiteLight };
  /** Told when only the flat drawing can be shown */
  onProblem?: () => void;
}

/** The plan as a realistic 3D house. A drawing stands in while it loads, or if it can't. */
const HouseModel = ({ evening = false, site, onProblem, ...props }: ModelProps) => {
  const { plan, angle, onAngleChange, plot = true, dimensions = false, label, className } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const house = useRef<ReturnType<typeof createHouse> | null>(null);
  const [mode, setMode] = useState<"loading" | "ready" | "drawing">("loading");
  const latest = useRef({ ...props, site, onProblem });
  latest.current = { ...props, site, onProblem };
  const drag = useRef<{ x: number; angle: number } | null>(null);

  // A 3D house is a lot of work, so each one waits until it is nearly on screen
  const [near, setNear] = useState(false);
  useEffect(() => {
    const drawing = canvas.current?.previousElementSibling;
    if (!drawing) return;
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: "500px" });
    watch.observe(drawing);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let gone = false;
    const fail = () => { if (!gone) { setMode("drawing"); latest.current.onProblem?.(); } };
    setMode((now) => (now === "ready" ? now : "loading")); // the last picture stays up while the light changes
    load3D().then(({ createHouse }) => {
      if (gone || !canvas.current) return;
      try {
        const { plan, angle, site } = latest.current;
        house.current = createHouse(canvas.current, { plot, dimensions, evening, onReady: () => { if (!gone) setMode("ready"); } });
        if (site) house.current.setSite(site.tilt, site.light);
        house.current.setPlan(plan);
        house.current.setAngle(angle);
      } catch { fail(); }
    }, fail);
    return () => { gone = true; house.current?.destroy(); house.current = null; };
  }, [near, plot, dimensions, evening]);
  useEffect(() => { house.current?.setPlan(plan); }, [plan]);
  useEffect(() => { house.current?.setAngle(angle); }, [angle]);
  useEffect(() => { if (site) house.current?.setSite(site.tilt, site.light); }, [site]);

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

  // While it loads the canvas already has its size, but can't be seen: the drawing is on top until the house is there
  return (
    <>
      {mode !== "ready" && <HouseDrawing {...props} />}
      {mode !== "drawing" && (
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          className={`${mode === "ready" ? "" : "pointer-events-none invisible absolute inset-x-0 top-0"} object-contain ${className ?? ""} ${onAngleChange ? "cursor-grab touch-pan-y select-none active:cursor-grabbing" : ""}`}
          {...(onAngleChange && { onPointerDown: down, onPointerMove: move, onPointerUp: end, onPointerCancel: end })}
        />
      )}
    </>
  );
};

export default HouseModel;
