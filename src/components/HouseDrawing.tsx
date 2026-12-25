import { useId, useRef, type PointerEvent } from "react";
import { WALLS, type Plan } from "@/lib/plan";
import { showLength } from "@/lib/units";

type P3 = [number, number, number];
type P2 = [number, number];

const FLOOR = 10; // feet per storey
const TILT = (27 * Math.PI) / 180;
const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);
const LIGHT: P3 = [-0.75, 0.25, 0.61];
const ROOF = "#3a3431";

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * f)));
  return `rgb(${c.join(",")})`;
};

/** Convex hull, for the shadow on the ground */
const hull = (points: P2[]) => {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const out: P2[] = [];
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
};

export interface HouseProps {
  plan: Plan;
  /** Turn in degrees */
  angle: number;
  /** When given, dragging sideways turns the house */
  onAngleChange?: (angle: number) => void;
  /** Draw the plot, trees and path under the house */
  plot?: boolean;
  dimensions?: boolean;
  label: string;
  className?: string;
}

/** Flat drawing of the plan, shown while the 3D model loads or where a browser has no 3D */
const HouseDrawing = ({ plan, angle, onAngleChange, plot = true, dimensions, label, className }: HouseProps) => {
  const clip = useId();
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const { width: W, depth: D, floors } = plan;
  const H = floors * FLOOR;
  const wall = WALLS[plan.wall].color;
  const rad = (angle * Math.PI) / 180;
  const [ca, sa] = [Math.cos(rad), Math.sin(rad)];

  const turn = ([x, y, z]: P3): P3 => [x * ca - y * sa, x * sa + y * ca, z];
  const project = (p: P3): P2 => {
    const [x, y, z] = turn(p);
    return [x, y * SIN - z * COS];
  };
  const path = (points: P3[]) => points.map((p) => project(p).map((v) => v.toFixed(2)).join(",")).join(" ");
  const facing = (n: P3) => {
    const t = turn(n);
    return t[1] * COS + t[2] * SIN > 0.001;
  };
  const lit = (color: string, n: P3) => {
    const size = Math.hypot(...n);
    const t = turn(n);
    const dot = (t[0] * LIGHT[0] + t[1] * LIGHT[1] + t[2] * LIGHT[2]) / size;
    return shade(color, 0.76 + 0.27 * Math.max(0, dot));
  };

  // Roof. "Along" is the ridge direction, always the longer side.
  const alongX = W >= D;
  const at = (a: number, b: number, z: number): P3 => (alongX ? [a, b, z] : [b, a, z]);
  const A = Math.max(W, D) / 2;
  const B = Math.min(W, D) / 2;
  const over = 1.8;
  const rise = plan.roof === "flat" ? 1.4 : B * 0.68;
  const eave = H - (over * rise) / B;
  const top = H + rise;
  const roof: { points: P3[]; normal: P3 }[] = [];
  const boards: { points: P3[]; normal: P3 }[] = []; // roof edges at the gable ends
  const gables: { points: P3[]; normal: P3 }[] = [];
  for (const s of [1, -1]) {
    if (plan.roof === "flat") {
      const [a, b] = [A + over, B + over];
      roof.push({ points: [at(-a, s * b, H), at(a, s * b, H), at(a, s * b, top), at(-a, s * b, top)], normal: at(0, s, 0) });
      roof.push({ points: [at(s * a, -b, H), at(s * a, b, H), at(s * a, b, top), at(s * a, -b, top)], normal: at(s, 0, 0) });
      if (s === 1) roof.push({ points: [at(-a, -b, top), at(a, -b, top), at(a, b, top), at(-a, b, top)], normal: [0, 0, 1] });
    } else {
      const ridge = plan.roof === "hip" ? A - B : A + over;
      const [a, b] = [A + over, s * (B + over)];
      roof.push({ points: [at(-a, b, eave), at(a, b, eave), at(ridge, 0, top), at(-ridge, 0, top)], normal: at(0, s * rise, B) });
      if (plan.roof === "hip") {
        roof.push({ points: [at(s * a, -B - over, eave), at(s * a, B + over, eave), at(s * ridge, 0, top)], normal: at(s * rise, 0, B) });
      } else {
        for (const side of [1, -1]) {
          const [e, y] = [s * (A + over), side * (B + over)];
          boards.push({ points: [at(e, y, eave), at(e, 0, top), at(e, 0, top - 1.1), at(e, y, eave - 1.1)], normal: at(s, 0, 0) });
        }
        gables.push({ points: [at(s * A, -B, H), at(s * A, B, H), at(s * A, 0, top)], normal: at(s, 0, 0) });
      }
    }
  }

  const walls = [
    { n: [0, 1, 0] as P3, len: W, half: D / 2 },
    { n: [1, 0, 0] as P3, len: D, half: W / 2 },
    { n: [0, -1, 0] as P3, len: W, half: D / 2 },
    { n: [-1, 0, 0] as P3, len: D, half: W / 2 },
  ].filter((w) => facing(w.n));

  // Plot and shadow
  const [pw, pd] = [W / 2 + 15, D / 2 + 15];
  const ground: P3[] = [[-pw, -pd, 0], [pw, -pd, 0], [pw, pd, 0], [-pw, pd, 0]];
  const cast = (z: number): P2 => {
    const [sx, sy] = [z * 0.5, -z * 0.12]; // away from the light, in view space
    return [sx * ca + sy * sa, -sx * sa + sy * ca];
  };
  const [shx, shy] = cast(H);
  const [rx, ry] = cast(top);
  const base: P2[] = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
  const ridgeEnds: P2[] = [at(-A * 0.9, 0, 0), at(A * 0.9, 0, 0)].map((p) => [p[0] + rx, p[1] + ry]);
  const shadow = hull([...base, ...base.map(([x, y]): P2 => [x + shx, y + shy]), ...ridgeEnds]);

  const grid: [P3, P3][] = [];
  for (let x = -Math.floor(pw / 10) * 10; x < pw; x += 10) grid.push([[x, -pd, 0], [x, pd, 0]]);
  for (let y = -Math.floor(pd / 10) * 10; y < pd; y += 10) grid.push([[-pw, y, 0], [pw, y, 0]]);

  const trees = ([[-pw + 5, -pd + 5, 1.1], [pw - 5, -pd + 6, 0.85], [-pw + 6, pd - 5, 0.75]] as P3[]).map(([x, y, size]) => ({
    x, y, size, front: turn([x, y, 0])[1] > 0,
  }));
  const tree = ({ x, y, size }: (typeof trees)[number]) => {
    const [tx, ty] = project([x, y, 0]);
    const r = 5 * size;
    return (
      <g key={`${x}${y}`}>
        <ellipse cx={tx + r * 0.7} cy={ty} rx={r * 1.1} ry={r * 0.4} fill="#1c1715" opacity={0.18} />
        <rect x={tx - 0.5} y={ty - r * 1.5} width={1} height={r * 1.5} fill="#5b4332" />
        <circle cx={tx} cy={ty - r * 2} r={r} fill="#3f6f45" />
        <circle cx={tx - r * 0.25} cy={ty - r * 2.25} r={r * 0.68} fill="#5c9159" />
      </g>
    );
  };

  // A frame that fits every angle, so the house keeps its size while turning
  const R = plot ? Math.hypot(pw, pd) : Math.hypot(W / 2 + over, D / 2 + over) + H * 0.3;
  const up = Math.max(top * COS + (Math.hypot(W, D) / 2) * SIN, R * SIN + (plot ? 14 : 0)) + 2;
  const down = R * SIN + 5;
  const text = R * 0.062;

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    drag.current = { x: e.clientX, angle };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag.current || !onAngleChange) return;
    const next = drag.current.angle - (e.clientX - drag.current.x) * 0.45;
    onAngleChange(Math.round(((next % 360) + 360) % 360));
  };
  const onEnd = () => {
    drag.current = null;
  };

  return (
    <svg
      viewBox={`${-R - 2} ${-up} ${2 * R + 4} ${up + down}`}
      role="img"
      aria-label={label}
      className={`${className ?? ""} ${onAngleChange ? "cursor-grab touch-pan-y select-none active:cursor-grabbing" : ""}`}
      {...(onAngleChange && { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onEnd, onPointerCancel: onEnd })}
    >
      {plot && (
        <>
          <clipPath id={clip}>
            <polygon points={path(ground)} />
          </clipPath>
          {([[0, 1], [1, 0], [0, -1], [-1, 0]] as P2[]).filter(([x, y]) => facing([x, y, 0])).map(([x, y]) => {
            const [a, b]: P2[] = x ? [[x * pw, -pd], [x * pw, pd]] : [[-pw, y * pd], [pw, y * pd]];
            return <polygon key={`${x}${y}`} points={path([[...a, 0], [...b, 0], [...b, -2], [...a, -2]])} fill={lit("#d9d2c8", [x, y, 0])} />;
          })}
          <polygon points={path(ground)} fill="#fffdf9" />
          {grid.map(([a, b], i) => {
            const [p, q] = [project(a), project(b)];
            return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#e3dbd0" strokeWidth={0.25} />;
          })}
          <polygon points={path([[-2.5, D / 2, 0], [2.5, D / 2, 0], [2.5, pd, 0], [-2.5, pd, 0]])} fill="#d8cfc2" />
        </>
      )}
      <polygon points={path(shadow.map(([x, y]) => [x, y, 0]))} fill="#1c1715" opacity={plot ? 0.2 : 0.3} clipPath={plot ? `url(#${clip})` : undefined} />
      {plot && trees.filter((t) => !t.front).map(tree)}

      {/* Undersides of roof planes that face away */}
      {plan.roof !== "flat" && roof.filter((f) => !facing(f.normal)).map((f, i) => <polygon key={i} points={path(f.points)} fill="#211d1b" />)}

      {walls.map(({ n, len, half }) => {
        const on = (u: number, z: number): P3 => [n[0] * half - n[1] * u, n[1] * half + n[0] * u, z];
        const quad = (u0: number, u1: number, z0: number, z1: number) => path([on(u0, z0), on(u1, z0), on(u1, z1), on(u0, z1)]);
        const count = Math.max(2, Math.round(len / 11));
        const gap = len / count;
        const half_ = Math.min(gap * 0.3, plan.type === "apartment" ? 3.6 : 2.6);
        const front = n[1] === 1;
        return (
          <g key={n.join()}>
            <polygon points={quad(-len / 2, len / 2, 0, H)} fill={lit(wall, n)} />
            <polygon points={quad(-len / 2, len / 2, 0, 1)} fill={lit("#8d857c", n)} />
            {Array.from({ length: floors - 1 }, (_, i) => (
              <polygon key={i} points={quad(-len / 2, len / 2, (i + 1) * FLOOR - 0.3, (i + 1) * FLOOR + 0.3)} fill={lit("#d9d2c8", n)} />
            ))}
            {Array.from({ length: floors * count }, (_, i) => {
              const u = -len / 2 + gap * ((i % count) + 0.5);
              const z = Math.floor(i / count) * FLOOR;
              if (front && z === 0 && Math.abs(u) < half_ + 3) return null;
              return (
                <g key={i}>
                  <polygon points={quad(u - half_ - 0.4, u + half_ + 0.4, z + 2.8, z + 8.2)} fill={lit("#fffdf9", n)} />
                  <polygon points={quad(u - half_, u + half_, z + 3.2, z + 7.8)} fill={lit("#5d7f8c", n)} />
                  <polygon points={quad(u - half_, u - half_ * 0.15, z + 3.2, z + 7.8)} fill={lit("#86a9b4", n)} />
                </g>
              );
            })}
            {front && (
              <>
                <polygon points={quad(-2.3, 2.3, 0, 8)} fill={lit("#fffdf9", n)} />
                <polygon points={quad(-1.8, 1.8, 0, 7.5)} fill={lit("#4a5a60", n)} />
              </>
            )}
          </g>
        );
      })}
      {gables.filter((f) => facing(f.normal)).map((f, i) => <polygon key={i} points={path(f.points)} fill={lit(wall, f.normal)} />)}
      {boards.filter((f) => facing(f.normal)).map((f, i) => <polygon key={i} points={path(f.points)} fill={shade(ROOF, 1.25)} />)}
      {roof.filter((f) => facing(f.normal)).map((f, i) => {
        const fill = lit(plan.roof === "flat" ? "#5a524d" : ROOF, f.normal);
        return <polygon key={i} points={path(f.points)} fill={fill} stroke={shade(ROOF, 1.25)} strokeWidth={0.4} strokeLinejoin="round" />;
      })}
      {plot && trees.filter((t) => t.front).map(tree)}

      {dimensions && walls.map(({ n, len, half }) => {
        const on = (u: number, off: number) => project([n[0] * (half + off) - n[1] * u, n[1] * (half + off) + n[0] * u, 0]);
        // Skip a side seen almost edge-on: its label would sit on the house
        if (turn(n)[1] < 0.3) return null;
        const [a, b, c] = [on(-len / 2, 7), on(len / 2, 7), on(0, 7)];
        return (
          <g key={n.join()} stroke="#1c1715" strokeWidth={0.4}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
            <circle cx={a[0]} cy={a[1]} r={0.8} fill="#1c1715" />
            <circle cx={b[0]} cy={b[1]} r={0.8} fill="#1c1715" />
            <text x={c[0]} y={c[1] + text * 0.35} textAnchor="middle" fontSize={text} fontWeight={700} fill="#1c1715" stroke="#fffdf9" strokeWidth={text * 0.35} paintOrder="stroke">
              {showLength(len)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export default HouseDrawing;
