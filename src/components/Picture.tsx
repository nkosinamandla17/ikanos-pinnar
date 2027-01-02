import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { isSamplePicture } from "@/lib/pictures";

/** Photos already fetched, so that opening something twice doesn't use data twice */
const seen = new Map<string, string>();

/** A photo that is kept apart from the page. It is only fetched when it comes near the screen. `still` leaves out the larger view, for inside a link. */
const Picture = ({ id, alt, still = false }: { id: string; alt: string; still?: boolean }) => {
  const { picture } = usePortfolio();
  const box = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState(seen.get(id));
  const [failed, setFailed] = useState(false);
  const [large, setLarge] = useState(false);
  const ask = useRef(picture);
  ask.current = picture;

  useEffect(() => {
    if (src || failed) return;
    let gone = false;
    const load = () => ask.current(id).then((found) => { if (found) seen.set(id, found); if (!gone) { if (found) setSrc(found); else setFailed(true); } }, () => { if (!gone) setFailed(true); });
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); void load(); } }, { rootMargin: "300px" });
    near.observe(box.current!);
    return () => { gone = true; near.disconnect(); };
  }, [id, src, failed]);

  return (
    <div ref={box} className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted [container-type:inline-size]">
      {src && still ? <img src={src} alt={alt} className="h-full w-full object-cover" /> : src ? <button type="button" className="h-full w-full" onClick={() => setLarge(true)} aria-label={`${alt}. Show it larger`}><img src={src} alt="" className="h-full w-full object-cover" /></button>
        : failed && still ? <p className="grid h-full place-items-center text-sm text-muted-foreground">Photo didn't load</p> : failed ? <button type="button" className="h-full w-full underline underline-offset-4" onClick={() => setFailed(false)}>Photo didn't load. Try again</button>
          : <p className="grid h-full place-items-center text-sm text-muted-foreground">Loading photo…</p>}
      {src && isSamplePicture(id) && <span className="pointer-events-none absolute bottom-2 left-2 whitespace-nowrap rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-medium text-white [@container(max-width:8.25rem)]:hidden">Sample photo</span>}
      {large && <Modal title="Photo" onClose={() => setLarge(false)}><img src={src} alt={alt} className="max-h-[70vh] w-full rounded-xl object-contain" /></Modal>}
    </div>
  );
};

/** A few photos side by side */
export const Pictures = ({ ids, alt }: { ids: string[]; alt: string }) => (ids.length ? (
  <ul className="mt-3 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-3">
    {ids.map((id, i) => <li key={id}><Picture id={id} alt={ids.length > 1 ? `${alt}, photo ${i + 1} of ${ids.length}` : alt} /></li>)}
  </ul>
) : null);

export default Picture;
