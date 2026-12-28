import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import HouseModel from "@/components/HouseModel";
import No3D from "@/components/No3D";
import RangeField from "@/components/RangeField";
import type { Plan } from "@/lib/plan";
import { DEFAULT_LIGHT, SKIES, readLight, type Sky } from "@/lib/site-light";

const clamp = (v: number) => Math.min(100, Math.max(0, v));

const SiteView = ({ plan }: { plan: Plan }) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [pos, setPos] = useState({ x: 50, y: 58 });
  const [size, setSize] = useState(110);
  const [angle, setAngle] = useState(330);
  const [tilt, setTilt] = useState(9);
  const [light, setLight] = useState(DEFAULT_LIGHT);
  const [problem, setProblem] = useState(false);
  const site = useMemo(() => ({ tilt, light }), [tilt, light]);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!stream) return;
    if (video.current) video.current.srcObject = stream;
    return () => stream.getTracks().forEach((t) => t.stop());
  }, [stream]);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("The camera needs a secure (https) address. Use a photo instead.");
      return;
    }
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (!mounted.current) return next.getTracks().forEach((t) => t.stop());
      setPhoto(null);
      setStream(next);
    } catch {
      toast.error("Couldn't open the camera. Allow camera access in your browser, or use a photo instead.");
    }
  };

  const pickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!picked.type.startsWith("image/")) {
      toast.error("That file isn't an image. Choose a photo of your site.");
      return;
    }
    setStream(null);
    setPhoto(URL.createObjectURL(picked));
  };

  const point = (e: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 };
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const p = point(e);
    grab.current = { x: p.x - pos.x, y: p.y - pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!grab.current) return;
    const p = point(e);
    setPos({ x: clamp(p.x - grab.current.x), y: clamp(p.y - grab.current.y) });
  };
  const onEnd = () => { grab.current = null; };

  return (
    <section id="site" aria-labelledby="site-title" className="bg-background">
      <div className="wrap py-14 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="site-title" className="font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none">See it on your site</h2>
            <p className="mt-3 max-w-[58ch] text-muted-foreground">
              Point your camera at the plot, or add a photo, then drag your house into place. Photos and video stay on your device. We match the light to your photo, and you can adjust it. Size it by eye: this view doesn't measure the ground.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" className="px-5" onClick={startCamera}><Camera /> Use camera</Button>
            <Button size="lg" variant="outline" className="px-5" onClick={() => file.current?.click()}><ImagePlus /> Add a photo</Button>
            <input ref={file} id="site-photo" type="file" accept="image/*" onChange={pickPhoto} className="hidden" aria-label="Photo of your site" />
          </div>
        </div>
        <div ref={stage} className="relative mt-8 aspect-[4/5] overflow-hidden rounded-3xl bg-secondary sm:aspect-[2/1]">
          {stream ? (
            <video ref={video} autoPlay playsInline muted onPlaying={(e) => setLight(readLight(e.currentTarget))} className="absolute inset-0 h-full w-full object-cover" />
          ) : photo ? (
            <img src={photo} alt="Your site" onLoad={(e) => setLight(readLight(e.currentTarget))} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <img src={`${import.meta.env.BASE_URL}3d/site.webp`} alt="Sample site: a garden with a lawn" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none"
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${size}%` }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}
          >
            <HouseModel plan={plan} angle={angle} plot={false} site={site} onProblem={() => setProblem(true)} label="Your planned house placed on the site" className="block w-full" />
          </div>
          {(stream || photo) && (
            <Button variant="secondary" className="absolute right-3 top-3 h-11" onClick={() => { setStream(null); setPhoto(null); setLight(DEFAULT_LIGHT); }}>
              <X /> {stream ? "Stop camera" : "Remove photo"}
            </Button>
          )}
        </div>
        {problem && <No3D />}
        <div className="mt-5 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          <RangeField id="site-size" label="Size" value={size} min={10} max={250} display={`${size}%`} onChange={setSize} />
          <RangeField id="site-angle" label="Turn" value={angle} min={0} max={360} step={5} display={`${angle}°`} onChange={setAngle} />
          <RangeField id="site-x" label="Left to right" value={Math.round(pos.x)} min={0} max={100} display={`${Math.round(pos.x)}%`} onChange={(x) => setPos({ ...pos, x })} />
          <RangeField id="site-y" label="Top to bottom" value={Math.round(pos.y)} min={0} max={100} display={`${Math.round(pos.y)}%`} onChange={(y) => setPos({ ...pos, y })} />
          {!problem && (
            <>
              <RangeField id="site-tilt" label="Camera height" value={tilt} min={2} max={40} display={tilt < 7 ? "Eye level" : tilt < 18 ? "Raised" : "From above"} onChange={setTilt} />
              <RangeField id="site-sun" label="Sun direction" value={light.sun} min={0} max={360} step={5} display={`${light.sun}°`} onChange={(sun) => setLight({ ...light, sun })} />
              <div className="sm:col-span-2"><Choice legend="Light" name="site-sky" value={light.sky} onChange={(sky) => setLight({ ...light, sky })} options={(Object.keys(SKIES) as Sky[]).map((value) => ({ value, label: SKIES[value] }))} /></div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default SiteView;
