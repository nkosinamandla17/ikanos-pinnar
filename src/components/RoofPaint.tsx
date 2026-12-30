import { facingOf, type P3, type RoofPart, type RoofShape } from "@/lib/roof-shape";

export const TILT = (27 * Math.PI) / 180;
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];
const LIGHT: P3 = [-0.75, 0.61, 0.25];

export const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * f)));
  return `rgb(${c.join(",")})`;
};

/** Looks at a shape from one side, a little from above. Points are x to the right, y up and z to the front. */
export const eyeAt = (degrees: number) => {
  const [ca, sa] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const turn = ([x, y, z]: P3): P3 => [x * ca - z * sa, y, x * sa + z * ca];
  const depth = (p: P3) => { const t = turn(p); return t[2] * COS + t[1] * SIN; };
  return {
    depth,
    path: (points: P3[]) => points.map((p) => { const [x, y, z] = turn(p); return `${x.toFixed(2)},${(z * SIN - y * COS).toFixed(2)}`; }).join(" "),
    seen: (n: P3) => depth(n) > 0.001,
    lit: (color: string, n: P3) => { const t = turn(n); return shade(color, 0.76 + 0.27 * Math.max(0, t[0] * LIGHT[0] + t[1] * LIGHT[1] + t[2] * LIGHT[2])); },
  };
};
export type Eye = ReturnType<typeof eyeAt>;

const middle = (points: P3[]): P3 => [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length) as P3;

export const Posts = ({ shape, eye, front, width = 1 }: { shape: RoofShape; eye: Eye; front: boolean; width?: number }) => (
  <>{shape.posts.filter((p) => eye.depth([p.x, 0, p.z]) > 0 === front).map((p) => <polyline key={`${p.x},${p.z}`} points={eye.path([[p.x, 0, p.z], [p.x, p.h, p.z]])} stroke="#efeae1" strokeWidth={width} />)}</>
);

/** The roof as flat shapes, those furthest away first */
const RoofPaint = ({ shape, eye, roof, wall, edge, thick = 0.8 }: { shape: RoofShape; eye: Eye; roof: string; wall: string; edge: string; thick?: number }) => {
  const order = <T,>(list: T[], at: (item: T) => P3[]) => [...list].sort((a, b) => eye.depth(middle(at(a))) - eye.depth(middle(at(b))));
  const lift = ([x, y, z]: P3): P3 => [x, y + thick, z];
  const mid = (a: P3, b: P3) => middle([a, b]).map((v) => v.toFixed(1)).join();
  const paint = (part: RoofPart, k: number) => {
    // Edges where two slopes meet can't be seen
    const met = new Map<string, number>();
    for (const p of part.slopes) p.forEach((a, i) => { const key = mid(a, p[(i + 1) % p.length]); met.set(key, (met.get(key) ?? 0) + 1); });
    return (
    <g key={k}>
      {order(part.walls, (p) => p).filter((p) => eye.seen(facingOf(p))).map((p, i) => <polygon key={`w${i}`} points={eye.path(p)} fill={eye.lit(wall, facingOf(p))} />)}
      {order(part.glass, (p) => p).filter((p) => eye.seen(facingOf(p))).map((p, i) => <polygon key={`g${i}`} points={eye.path(p)} fill={eye.lit("#5d7f8c", facingOf(p))} stroke={shade(edge, 0.9)} strokeWidth={0.35} />)}
      {order(part.slopes, (p) => p).map((p, i) => {
        const n = facingOf(p);
        const top = p.map(lift);
        // The edges of the sheet that turn towards us
        const sides = p.flatMap((a, j) => { const next = (j + 1) % p.length; if (met.get(mid(a, p[next]))! > 1) return []; const quad = [a, p[next], top[next], top[j]]; const out = facingOf(quad); return eye.seen(out) ? [<polygon key={j} points={eye.path(quad)} fill={eye.lit(edge, out)} />] : []; });
        const fill = eye.lit(roof, n);
        return <g key={i}>{sides}{eye.seen(n) && <polygon points={eye.path(top)} fill={fill} stroke={fill} strokeWidth={0.15} strokeLinejoin="round" />}</g>;
      })}
    </g>
    );
  };
  return <>{order(shape.parts, (p) => p.slopes.flat()).map(paint)}</>;
};

export default RoofPaint;
