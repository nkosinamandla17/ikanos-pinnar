import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Marks, Post } from "@/lib/house-photo";

type End = "top" | "foot";
interface Grip { id: string; post: number; end: End; label: string; x: number; y: number; door: boolean }

const clamp = (n: number, from = 0, to = 1) => Math.min(to, Math.max(from, n));
const NAMES: Record<number, string[]> = { 2: ["left corner", "right corner"], 3: ["left corner", "middle corner", "right corner"] };
/** How far a grip sits from the point it moves, so that a finger doesn't cover it */
const ARM = 30;

interface PhotoPostsProps { src: string; w: number; h: number; marks: Marks; onMarks: (marks: Marks) => void }

/** The photo with a post on every corner of the house and one on the front door. Each has a grip at the top and one at the ground. */
const PhotoPosts = ({ src, w, h, marks, onMarks }: PhotoPostsProps) => {
  const box = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<Grip["id"] | null>(null);
  const from = useRef<{ x: number; y: number; post: Post } | null>(null);
  const { posts, door } = marks;

  const all: Post[] = door ? [...posts, door] : posts;
  const grips = all.flatMap((p, post): Grip[] => {
    const name = post === posts.length ? "front door" : NAMES[posts.length][post];
    return (["top", "foot"] as const).map((end) => ({ id: `${post}-${end}`, post, end, label: `${end === "top" ? "Top" : "Ground"} of the ${name}`, x: p.x, y: p[end], door: post === posts.length }));
  });
  const change = (post: number, next: Post) => onMarks(post === posts.length ? { ...marks, door: next } : { ...marks, posts: posts.map((p, i) => (i === post ? next : p)) });
  const moved = (g: Grip, p: Post, dx: number, dy: number): Post => {
    // Corners keep their order, and the top stays above the ground
    const [left, right] = g.door ? [0, 1] : [(posts[g.post - 1]?.x ?? -0.03) + 0.03, (posts[g.post + 1]?.x ?? 1.03) - 0.03];
    return { ...p, x: clamp(p.x + dx, left, right), [g.end]: g.end === "top" ? clamp(p.top + dy, 0, p.foot - 0.03) : clamp(p.foot + dy, p.top + 0.03, 1) };
  };

  const down = (g: Grip) => (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, y: e.clientY, post: all[g.post] };
    setHeld(g.id);
  };
  const move = (g: Grip) => (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!from.current || !r || held !== g.id) return;
    change(g.post, moved(g, from.current.post, (e.clientX - from.current.x) / r.width, (e.clientY - from.current.y) / r.height));
  };
  const up = () => { from.current = null; setHeld(null); };
  const key = (g: Grip) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.02 : 0.0025;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    change(g.post, moved(g, all[g.post], by[0], by[1]));
  };
  const near = grips.find((g) => g.id === held);

  return (
    <div ref={box} className="relative select-none overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: `${w} / ${h}` }}>
      <img src={src} alt="The house you want" draggable={false} className="absolute inset-0 h-full w-full" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
        {[["#000", 6, 0.45], ["#ffb454", 2.5, 1]].map(([stroke, width, opacity]) => (
          <g key={stroke} fill="none" stroke={stroke as string} strokeWidth={width} strokeOpacity={opacity}>
            {(["top", "foot"] as const).map((end) => <polyline key={end} points={posts.map((p) => `${p.x * 100},${p[end] * 100}`).join(" ")} vectorEffect="non-scaling-stroke" strokeDasharray={stroke === "#000" ? undefined : "7 5"} />)}
            {posts.map((p, i) => <line key={i} x1={p.x * 100} x2={p.x * 100} y1={p.top * 100} y2={p.foot * 100} vectorEffect="non-scaling-stroke" />)}
            {door && <line x1={door.x * 100} x2={door.x * 100} y1={door.top * 100} y2={door.foot * 100} vectorEffect="non-scaling-stroke" stroke={stroke === "#000" ? "#000" : "#5cc8ff"} />}
          </g>
        ))}
      </svg>
      {grips.map((g) => {
        // Away from the wall, unless that would be outside the picture
        const over = g.end === "top" ? `max(24px, calc(${g.y * 100}% - ${ARM}px))` : `min(calc(100% - 24px), calc(${g.y * 100}% + ${ARM}px))`;
        return (
          <button
            key={g.id} type="button" aria-label={`${g.label}. Drag it, or move it with the arrow keys.`} title={g.label}
            onPointerDown={down(g)} onPointerMove={move(g)} onPointerUp={up} onPointerCancel={up} onKeyDown={key(g)}
            className="group absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none place-items-center focus-visible:outline-none"
            style={{ left: `clamp(20px, ${g.x * 100}%, calc(100% - 20px))`, top: over }}
          >
            <span className={`grid h-7 w-7 place-items-center rounded-full border-[3px] border-white text-[11px] font-bold leading-none text-black shadow-[0_0_0_2px_#000] group-focus-visible:ring-4 group-focus-visible:ring-white ${g.door ? "bg-[#5cc8ff]" : "bg-[#ffb454]"}`}>{g.end === "top" ? "▲" : "▼"}</span>
          </button>
        );
      })}
      {near && (
        // Shows what is under the finger, three times as large
        <div aria-hidden className={`pointer-events-none absolute top-2 h-28 w-28 overflow-hidden rounded-full border-4 border-white shadow-[0_0_0_2px_#000] ${near.x < 0.5 ? "right-2" : "left-2"}`}>
          <div className="absolute inset-0" style={{ backgroundImage: `url("${src}")`, backgroundSize: `${(box.current?.clientWidth ?? 0) * 3}px ${(box.current?.clientHeight ?? 0) * 3}px`, backgroundPosition: `${52 - near.x * (box.current?.clientWidth ?? 0) * 3}px ${52 - near.y * (box.current?.clientHeight ?? 0) * 3}px`, backgroundColor: "#000", backgroundRepeat: "no-repeat" }} />
          <span className={`absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 ${near.door ? "bg-[#5cc8ff]" : "bg-[#ffb454]"}`} />
          <span className={`absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 ${near.door ? "bg-[#5cc8ff]" : "bg-[#ffb454]"}`} />
        </div>
      )}
    </div>
  );
};

export default PhotoPosts;
