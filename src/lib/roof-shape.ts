import type { Area } from "@/lib/outline";
import type { Roof } from "@/lib/roof";

/**
 * Works out the shape of every roof design, for a plain box or for a building made of several rectangles.
 * Sizes are in feet: x to the right, y up, z towards the front. Surfaces are the underside of the roof, which meets
 * the outside of the walls at their full height. Whoever draws it adds the thickness.
 */
export type P3 = [x: number, y: number, z: number];
type P2 = [number, number];
type Line = [P3, P3];
export type Side = "front" | "back" | "left" | "right";

/** A piece of roof that is drawn together. Every shape turns its outside to the viewer; a slope starts with its lower edge. */
export interface RoofPart { slopes: P3[][]; walls: P3[][]; glass: P3[][] }
export interface RoofShape {
  parts: RoofPart[];
  /** Ridges and hips that show, to be capped */
  ridges: Line[];
  /** Lower edges that show, to carry a gutter */
  eaves: Line[];
  posts: { x: number; z: number; h: number }[];
  top: number;
}

export interface RoofSize {
  /** The building as rectangles, largest first */
  areas: Area[];
  /** Height of the walls */
  height: number;
  /** How far the roof reaches past the walls */
  over: number;
  /** Where the extra wing goes on a cross gable or a hip and valley roof, and how far it reaches past the wall */
  wing?: { side: Side; at: number; half: number; reach: number };
  /** Extra reach at the front of a shed roof, over the balconies */
  front?: number;
}

/** Rise over run */
const S3 = 3 / 12, S4 = 4 / 12, S5 = 5 / 12, S6 = 6 / 12, S8 = 8 / 12, S10 = 10 / 12, S24 = 24 / 12;
/** How far a bonnet roof covers the veranda */
export const VERANDA = 6.5;

const newell = (p: P3[]): P3 => {
  const n: P3 = [0, 0, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); });
  return n;
};
/** The direction a flat shape faces */
export const facingOf = (p: P3[]): P3 => { const n = newell(p); const long = Math.hypot(...n) || 1; return [n[0] / long, n[1] / long, n[2] / long]; };
const same = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.02;
/** Turned over, still starting with its lower edge */
const flip = ([a, b, ...rest]: P3[]): P3[] => [b, a, ...rest.reverse()];
const part = (): RoofPart => ({ slopes: [], walls: [], glass: [] });
const addSlope = (to: RoofPart, points: P3[]) => {
  const p = points.filter((v, i) => !same(v, points[(i + 1) % points.length]) || i === 0);
  if (p.length < 3) return;
  const n = newell(p);
  if (Math.hypot(...n) > 0.1) to.slopes.push(n[1] < 0 ? flip(p) : p);
};
const upright = (points: P3[], out: P3) => { const n = newell(points); return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [...points].reverse() : points; };
const addWall = (to: RoofPart, points: P3[], out: P3) => { if (points.length > 2 && Math.hypot(...newell(points)) > 0.1) to.walls.push(upright(points, out)); };
const addGlass = (to: RoofPart, points: P3[], out: P3) => to.glass.push(upright(points, out));

/* ---------- Buildings made of several rectangles ---------- */

/** The same ground covered by rectangles that don't overlap, and the line around it */
export const ground = (areas: Area[]) => {
  const sorted = (list: number[]) => [...list].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 0.01);
  const [xs, zs] = [sorted(areas.flatMap((a) => [a[0], a[2]])), sorted(areas.flatMap((a) => [a[1], a[3]]))];
  const full = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1) return false;
    const [x, z] = [(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2];
    return areas.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
  };
  const tiles: Area[] = [];
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (!full(i, j)) continue;
    let end = i;
    while (full(end + 1, j)) end++;
    const above = tiles.find((t) => t[0] === xs[i] && t[2] === xs[end + 1] && t[3] === zs[j]);
    if (above) above[3] = zs[j + 1]; else tiles.push([xs[i], zs[j], xs[end + 1], zs[j + 1]]);
    i = end;
  }
  const edges: { from: P2; to: P2; out: P2 }[] = [];
  const run = (from: P2, to: P2, out: P2) => {
    const last = edges[edges.length - 1];
    if (last && last.out[0] === out[0] && last.out[1] === out[1] && last.to[0] === from[0] && last.to[1] === from[1]) last.to = to; else edges.push({ from, to, out });
  };
  for (let j = 0; j < zs.length; j++) for (const s of [-1, 1]) for (let i = 0; i < xs.length - 1; i++)
    if (full(i, s < 0 ? j : j - 1) && !full(i, s < 0 ? j - 1 : j)) run([xs[i], zs[j]], [xs[i + 1], zs[j]], [0, s]);
  for (let i = 0; i < xs.length; i++) for (const s of [-1, 1]) for (let j = 0; j < zs.length - 1; j++)
    if (full(s < 0 ? i : i - 1, j) && !full(s < 0 ? i - 1 : i, j)) run([xs[i], zs[j]], [xs[i], zs[j + 1]], [s, 0]);
  return { tiles, edges };
};
const wider = ([a, b, c, d]: Area, by: number, front = 0): Area => [a - by, b - by, c + by, d + by + front];

/** One straight length of roof. "Along" follows its ridge; "across" goes from low to high x or z. */
interface Run { alongX: boolean; a0: number; a1: number; b0: number; b1: number; /** Whether each end shows */ open: [boolean, boolean]; main: boolean }

/** The main roof first, then one over each part that sticks out. `stop` says how far each runs into the main roof. */
const runsOf = (areas: Area[], stop: Record<Side, number>): Run[] => {
  const used: Area[] = [];
  const covered = (x: number, z: number) => used.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
  const [main] = areas;
  const out: Run[] = [];
  for (const area of areas) {
    let [x0, z0, x1, z1] = area;
    let bare = 0;
    for (let i = 0.05; i < 1; i += 0.1) for (let j = 0.05; j < 1; j += 0.1) if (!covered(x0 + (x1 - x0) * i, z0 + (z1 - z0) * j)) bare++;
    if (used.length && bare < 4) continue;
    let alongX = x1 - x0 >= z1 - z0;
    const open: [boolean, boolean] = [true, true];
    if (area !== main) {
      const [a, b, c, d] = main;
      alongX = Math.max(a - x0, x1 - c) > Math.max(b - z0, z1 - d);
      if (alongX && x0 < c && x1 > a) { if (x1 > c && x0 >= a - 0.5) { x0 = Math.max(x0, stop.right); open[0] = false; } else if (x0 < a && x1 <= c + 0.5) { x1 = Math.min(x1, stop.left); open[1] = false; } }
      if (!alongX && z0 < d && z1 > b) { if (z1 > d && z0 >= b - 0.5) { z0 = Math.max(z0, stop.front); open[0] = false; } else if (z0 < b && z1 <= d + 0.5) { z1 = Math.min(z1, stop.back); open[1] = false; } }
    }
    used.push(area);
    const [a0, a1, b0, b1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    if (a1 - a0 > 0.5) out.push({ alongX, a0, a1, b0, b1, open, main: area === main });
  }
  return out;
};

/* ---------- Roofs that keep the same outline from end to end ---------- */

/** What you see when you cut a roof across: points are [across, height] */
interface Section { /** Each starts at its lower end */ slopes: [P2, P2][]; /** Wall under the roof, from low to high */ wall: P2[]; ridges: P2[]; eaves: P2[]; /** Upright bands with windows */ bands: { b: number; y0: number; y1: number; out: number }[]; rise: number }

/** A steep roof would hang over the windows, so it reaches out less */
const reach = (over: number, slope: number) => Math.min(over, 1.3 / slope);

/** Two slopes and a ridge; `scale` presses it flatter */
const tent = (b0: number, b1: number, H: number, over: number, p: number, q = p, scale = 1): Section => {
  const r = b0 + ((b1 - b0) * q) / (p + q);
  const [k, l] = [p * scale, q * scale];
  const rise = (r - b0) * k;
  const [o, u] = [reach(over, p), reach(over, q)];
  const [low, high]: P2[] = [[b0 - o, H - o * k], [b1 + u, H - u * l]];
  return { slopes: [[low, [r, H + rise]], [high, [r, H + rise]]], wall: [[b0, H], [r, H + rise], [b1, H]], ridges: [[r, H + rise]], eaves: [low, high], bands: [], rise };
};

const barn = (b0: number, b1: number, H: number, over: number, scale = 1): Section => {
  const [half, m] = [(b1 - b0) / 2, (b0 + b1) / 2];
  const side = Math.min(half * 0.22, 3.75);
  const [knee, rise] = [side * S24 * scale, (side * S24 + (half - side) * S4) * scale];
  const o = reach(over, S24);
  const [low, high]: P2[] = [[b0 - o, H - o * S24 * scale], [b1 + o, H - o * S24 * scale]];
  const [l, r]: P2[] = [[b0 + side, H + knee], [b1 - side, H + knee]];
  return { slopes: [[low, l], [high, r], [l, [m, H + rise]], [r, [m, H + rise]]], wall: [[b0, H], l, [m, H + rise], r, [b1, H]], ridges: [[m, H + rise]], eaves: [low, high], bands: [], rise };
};

const arch = (b0: number, b1: number, H: number, most = 11): Section => {
  const [half, m] = [(b1 - b0) / 2, (b0 + b1) / 2];
  const rise = Math.min(half * 0.64, most);
  const [strips, wide] = [20, half + 0.55];
  const on = (i: number, w: number, y: number): P2 => { const t = (Math.PI * i) / strips; return [m - Math.cos(t) * w, y + Math.sin(t) * (H + rise - y)]; };
  const slopes = Array.from({ length: strips }, (_, i): [P2, P2] => { const [p, q] = [on(i, wide, H - 0.5), on(i + 1, wide, H - 0.5)]; return p[1] <= q[1] ? [p, q] : [q, p]; });
  return { slopes, wall: Array.from({ length: strips + 1 }, (_, i) => on(i, half, H)), ridges: [], eaves: [], bands: [], rise };
};

/** From front to back: a steep slope, a band of windows, a gentle slope on top, then the back of the house */
const monitor = (b0: number, b1: number, H: number, over: number): Section => {
  const D = b1 - b0;
  const o = reach(over, S8);
  const [low, high]: P2[] = [[b0 - o, H - o * S8], [b1 + o, H - o * S8]];
  const [front, back] = [b1 - D * 0.36, b0 + D * 0.3];
  const [sill, head, step, lip] = [H + D * 0.24, H + D * 0.24 + Math.max(2.6, D * 0.1), H + D * 0.2, 1.1];
  const tail = head - (front - back) * S4;
  return {
    slopes: [[high, [front, sill]], [[back - 0.6, tail - 0.6 * S4], [front + lip, head + lip * S4]], [low, [back, step]]],
    wall: [[b0, H], [back, step], [back, tail], [front, head], [front, sill], [b1, H]],
    ridges: [], eaves: [low, high], bands: [{ b: front, y0: sill, y1: head, out: 1 }, { b: back, y0: step, y1: tail, out: -1 }], rise: head - H,
  };
};

const spot = (run: Run, a: number, [b, y]: P2): P3 => (run.alongX ? [a, y, b] : [b, y, a]);
const outward = (run: Run, a: number, b = 0): P3 => (run.alongX ? [a, 0, b] : [b, 0, a]);

/** A window in the wall under a gable, where there is room for one */
const attic = (to: RoofPart, run: Run, a: number, out: P3, s: Section, H: number) => {
  const b = s.ridges[0]?.[0] ?? (run.b0 + run.b1) / 2;
  if (!s.ridges.length && !s.bands.length) {
    if (s.rise > 4.5) addGlass(to, Array.from({ length: 16 }, (_, i) => { const t = (i * Math.PI) / 8; return spot(run, a, [b + Math.cos(t) * 1.4, H + s.rise * 0.48 + Math.sin(t) * 1.4]); }), out);
    return;
  }
  const [w, h, y] = [Math.min(2.4, s.rise * 0.36), Math.min(2.8, s.rise * 0.38), H + s.rise * 0.2];
  if (s.bands.length || s.rise < 3.6) return;
  addGlass(to, [[b - w / 2, y], [b + w / 2, y], [b + w / 2, y + h], [b - w / 2, y + h]].map((p) => spot(run, a, p as P2)), out);
};

/** A row of windows along an upright band, between two ends */
const windows = (to: RoofPart, at: (along: number, y: number) => P3, from: number, end: number, y0: number, y1: number, out: P3) => {
  const [long, tall] = [end - from - 1.6, y1 - y0];
  if (long < 2 || tall < 1) return;
  const n = Math.max(1, Math.round(long / 5));
  for (let i = 0; i < n; i++) {
    const [p, q] = [from + 0.8 + (long * i) / n + 0.3, from + 0.8 + (long * (i + 1)) / n - 0.3];
    addGlass(to, [at(p, y0), at(q, y0), at(q, y1), at(p, y1)], out);
  }
};

interface Lines { ridges: Line[]; eaves: Line[] }
/** Pulls a section along its run and closes the ends */
const pull = (run: Run, s: Section, H: number, lines: Lines, lip = 1.4): RoofPart => {
  const to = part();
  const [e0, e1] = [run.a0 - (run.open[0] ? lip : 0), run.a1 + (run.open[1] ? lip : 0)];
  for (const [low, high] of s.slopes) addSlope(to, [spot(run, e0, low), spot(run, e1, low), spot(run, e1, high), spot(run, e0, high)]);
  for (const r of s.ridges) lines.ridges.push([spot(run, e0, r), spot(run, e1, r)]);
  for (const r of s.eaves) lines.eaves.push([spot(run, e0, r), spot(run, e1, r)]);
  for (const [i, a] of [run.a0, run.a1].entries()) {
    const out = outward(run, i ? 1 : -1);
    addWall(to, s.wall.map((p) => spot(run, a, p)), out);
    if (run.open[i]) attic(to, run, a, out, s, H);
  }
  for (const { b, y0, y1, out } of s.bands) {
    if (y1 - y0 < 0.1) continue;
    addWall(to, [spot(run, run.a0, [b, y0]), spot(run, run.a1, [b, y0]), spot(run, run.a1, [b, y1]), spot(run, run.a0, [b, y1])], outward(run, 0, out));
    windows(to, (a, y) => spot(run, a, [b, y]), run.a0, run.a1, y0 + 0.75, y1 - 0.35, outward(run, 0, out));
  }
  return to;
};

/** A gable with its two points cut back into small slopes */
const clipped = (run: Run, s: Section, H: number, lines: Lines): RoofPart => {
  const to = part();
  const [r, peak] = s.ridges[0];
  const [e0, e1] = [run.a0 - (run.open[0] ? 1.4 : 0), run.a1 + (run.open[1] ? 1.4 : 0)];
  const [keep, steep] = [0.62, 0.8];
  const y = H + s.rise * keep;
  const back = (s.rise * (1 - keep)) / steep;
  const [r0, r1] = [run.open[0] ? e0 + back : e0, run.open[1] ? e1 - back : e1];
  for (const [low] of s.slopes) {
    const b = r + (low[0] - r) * ((peak - y) / (peak - low[1]));
    const end = (a: number, i: 0 | 1): P3[] => (run.open[i] ? [spot(run, a, [b, y])] : []);
    addSlope(to, [spot(run, e0, low), spot(run, e1, low), ...end(e1, 1), spot(run, r1, [r, peak]), spot(run, r0, [r, peak]), ...end(e0, 0)]);
  }
  const wide = (r - s.slopes[0][0][0]) * ((peak - y) / (peak - s.slopes[0][0][1]));
  for (const [i, a, e, in_] of [[0, run.a0, e0, r0], [1, run.a1, e1, r1]] as const) {
    const out = outward(run, i ? 1 : -1);
    if (!run.open[i]) { addWall(to, s.wall.map((p) => spot(run, a, p)), out); continue; }
    addSlope(to, [spot(run, e, [r - wide, y]), spot(run, e, [r + wide, y]), spot(run, in_, [r, peak])]);
    lines.ridges.push([spot(run, e, [r - wide, y]), spot(run, in_, [r, peak])], [spot(run, e, [r + wide, y]), spot(run, in_, [r, peak])]);
    lines.eaves.push([spot(run, e, [r - wide, y]), spot(run, e, [r + wide, y])]);
    const top = Math.min(peak, y + Math.abs(a - e) * steep);
    const half = (run.b1 - run.b0) / 2 * ((peak - top) / s.rise);
    addWall(to, [[run.b0, H], [run.b1, H], [r + half, top], [r - half, top]].map((p) => spot(run, a, p as P2)), out);
    attic(to, run, a, out, { ...s, rise: s.rise * 0.8 }, H);
  }
  lines.ridges.push([spot(run, r0, [r, peak]), spot(run, r1, [r, peak])]);
  lines.eaves.push(...s.eaves.map((p): Line => [spot(run, e0, p), spot(run, e1, p)]));
  return to;
};

/* ---------- Roofs that slope on every side ---------- */

/** Slopes from one rectangle up to a smaller one, which may be only a line or a point */
const rim = (to: RoofPart, low: Area, y0: number, high: Area, y1: number, lines: Lines, gutter = true) => {
  const corners = ([a, b, c, d]: Area, y: number): P3[] => [[a, y, b], [c, y, b], [c, y, d], [a, y, d]];
  const [p, q] = [corners(low, y0), corners(high, y1)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    addSlope(to, [p[i], p[j], q[j], q[i]]);
    lines.ridges.push([p[i], q[i]]);
    if (gutter) lines.eaves.push([p[i], p[j]]);
  }
};
const halfOf = ([a, b, c, d]: Area) => Math.min(c - a, d - b) / 2;
const ridgeOf = (area: Area): Area => wider(area, -halfOf(area));
const hipped = (to: RoofPart, area: Area, H: number, over: number, slope: number, lines: Lines) => {
  const ridge = ridgeOf(area);
  const top = H + halfOf(area) * slope;
  rim(to, wider(area, over), H - over * slope, ridge, top, lines);
  lines.ridges.push([[ridge[0], top, ridge[1]], [ridge[2], top, ridge[3]]]);
};

/** A smaller roof running out over one side of the main one, cut where the two meet */
const wingOn = ([x0, z0, x1, z1]: Area, { side, at: c, half, reach: far }: NonNullable<RoofSize["wing"]>, H: number, over: number, slope: number, hip: boolean, lines: Lines, posts: RoofShape["posts"]): RoofPart => {
  const to = part();
  const place = (u: number, v: number, y: number): P3 => (side === "front" ? [u, y, z1 + v] : side === "back" ? [u, y, z0 - v] : side === "left" ? [x0 - v, y, u] : [x1 + v, y, u]);
  const out: P3 = side === "front" ? [0, 0, 1] : side === "back" ? [0, 0, -1] : side === "left" ? [-1, 0, 0] : [1, 0, 0];
  const wide = half + over;
  const [low, top] = [H - over * slope, H + half * slope];
  const end = far + over;
  const tip = hip ? end - wide : end; // where the wing's ridge stops
  for (const s of [-1, 1]) {
    addSlope(to, [place(c + s * wide, over, low), place(c + s * wide, end, low), place(c, tip, top), place(c, over - wide, top)]);
    lines.eaves.push([place(c + s * wide, over, low), place(c + s * wide, end, low)]);
    if (hip) { lines.ridges.push([place(c + s * wide, end, low), place(c, tip, top)]); posts.push({ x: place(c + s * (half - 0.6), far - 0.6, 0)[0], z: place(c + s * (half - 0.6), far - 0.6, 0)[2], h: H }); }
  }
  lines.ridges.push([place(c, tip, top), place(c, over - wide, top)]);
  if (hip) {
    addSlope(to, [place(c - wide, end, low), place(c + wide, end, low), place(c, tip, top)]);
    lines.eaves.push([place(c - wide, end, low), place(c + wide, end, low)]);
    return to;
  }
  // The gable stands on the wall, with glass up to the rafters
  addWall(to, [place(c - half, 0.03, H), place(c + half, 0.03, H), place(c, 0.03, top)], out);
  const up = half * slope;
  if (up > 2.5) for (const s of [-1, 1]) addGlass(to, [place(c + s * 0.12, 0.03, H + up * 0.1), place(c + s * half * 0.62, 0.03, H + up * 0.1), place(c + s * 0.12, 0.03, H + up * 0.72)], out);
  return to;
};

/* ---------- One or two slopes over the whole building ---------- */

/** Folds one sheet over everything. `fold` gives its height at each point along x or z, from low to high. */
const sheet = (areas: Area[], H: number, over: number, alongX: boolean, fold: P2[], lines: Lines, front = 0): RoofPart => {
  const to = part();
  const y = (v: number) => {
    const i = Math.max(1, fold.findIndex((f, n) => n > 0 && (v <= f[0] + 1e-6 || n === fold.length - 1)));
    const [[v0, y0], [v1, y1]] = [fold[i - 1], fold[i]];
    return y0 + ((v - v0) * (y1 - y0)) / (v1 - v0);
  };
  const cuts = fold.slice(1, -1).map((f) => f[0]);
  const at = (v: number, u: number, h: number): P3 => (alongX ? [v, h, u] : [u, h, v]);
  const last = Math.max(...areas.map((a) => a[3]));
  const roofed = ground(areas.map((a) => wider(a, over, a[3] > last - 0.5 ? front : 0)));
  for (const [x0, z0, x1, z1] of roofed.tiles) {
    const [v0, v1, u0, u1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    const marks = [v0, ...cuts.filter((v) => v > v0 + 0.05 && v < v1 - 0.05), v1];
    for (let i = 1; i < marks.length; i++) {
      const [p, q] = y(marks[i - 1]) <= y(marks[i]) ? [marks[i - 1], marks[i]] : [marks[i], marks[i - 1]];
      addSlope(to, [at(p, u0, y(p)), at(p, u1, y(p)), at(q, u1, y(q)), at(q, u0, y(q))]);
    }
  }
  for (const { from, to: end, out } of roofed.edges) {
    const across = alongX ? out[0] : out[1];
    const v = alongX ? from[0] : from[1];
    if (across && y(v + across) < y(v)) lines.eaves.push([[from[0], y(v), from[1]], [end[0], y(v), end[1]]]);
  }
  for (const { from, to: end, out } of ground(areas).edges) {
    const [face, across] = [[out[0], 0, out[1]] as P3, alongX ? out[0] : out[1]];
    const [p, q] = alongX ? [from[0], end[0]] : [from[1], end[1]];
    const u = alongX ? from[1] : from[0];
    if (across) {
      const h = y(p);
      addWall(to, [[from[0], H, from[1]], [end[0], H, end[1]], [end[0], h, end[1]], [from[0], h, from[1]]], face);
      const [a, b] = alongX ? [from[1], end[1]] : [from[0], end[0]];
      if (h - H > 3.2) windows(to, (n, t) => at(p, n, t), a, b, H + 0.9, Math.min(h - 0.9, H + 5.4), face);
    } else {
      const over = cuts.filter((v) => v > p + 0.05 && v < q - 0.05).reverse();
      addWall(to, [at(p, u, H), at(q, u, H), at(q, u, y(q)), ...over.map((v) => at(v, u, y(v))), at(p, u, y(p))], face);
    }
  }
  return to;
};

/* ---------- Putting it together ---------- */

/** Height of the highest slope over a spot, or minus infinity outside the roof */
export const roofAbove = (parts: RoofPart[]) => {
  const list = parts.flatMap((p) => p.slopes).map((p) => {
    const n = facingOf(p);
    return { p, n, d: n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2], x0: Math.min(...p.map((v) => v[0])), x1: Math.max(...p.map((v) => v[0])), z0: Math.min(...p.map((v) => v[2])), z1: Math.max(...p.map((v) => v[2])) };
  }).filter((s) => s.n[1] > 0.02);
  return (x: number, z: number) => {
    let best = -Infinity;
    for (const { p, n, d, x0, x1, z0, z1 } of list) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      // Slopes are wound so that their outside faces up, which puts the inside on the same hand of every edge
      if (!p.every((a, i) => { const b = p[(i + 1) % p.length]; return (b[2] - a[2]) * (x - a[0]) - (b[0] - a[0]) * (z - a[2]) >= -1e-6; })) continue;
      best = Math.max(best, (d - n[0] * x - n[2] * z) / n[1]);
    }
    return best;
  };
};

/** The lengths of a line that pass a test, looking to both sides of it */
const showing = (lines: Line[], test: (y: number, here: number, left: number, right: number) => boolean, above: (x: number, z: number) => number, aside: number) => lines.flatMap(([p, q]): Line[] => {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const flat = Math.hypot(q[0] - p[0], q[2] - p[2]);
  if (long < 0.3 || flat < 0.1) return [];
  const [nx, nz] = [(-(q[2] - p[2]) / flat) * aside, ((q[0] - p[0]) / flat) * aside];
  const n = Math.max(1, Math.ceil(long / 0.8));
  const on = (t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const out: Line[] = [];
  let start = -1;
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = on(Math.min(1, (i + 0.5) / n));
    if (i < n && test(y, above(x, z), above(x + nx, z + nz), above(x - nx, z - nz))) { if (start < 0) start = i; continue; }
    if (start >= 0) out.push([on(start / n), on(i / n)]);
    start = -1;
  }
  return out;
});

/** Posts along the edge of a veranda, one at every corner and never more than about 3 m apart */
const postsAround = (areas: Area[], h: number) => {
  const found = new Map<string, { x: number; z: number; h: number }>();
  for (const { from, to } of ground(areas).edges) {
    const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 10.5));
    for (let i = 0; i <= n; i++) { const [x, z] = [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]; found.set(`${x.toFixed(1)},${z.toFixed(1)}`, { x, z, h }); }
  }
  return [...found.values()];
};

/** Where an extra wing goes when nobody says: over the front, a third of the way along */
const usualWing = ([x0, z0, x1, z1]: Area): NonNullable<RoofSize["wing"]> => {
  const [w, d] = [x1 - x0, z1 - z0];
  return { side: "front", at: x0 + w * 0.34, half: Math.min(w * 0.24, d * 0.36), reach: 4 };
};

export const roofShape = (roof: Roof, { areas, height: H, over, wing, front }: RoofSize): RoofShape => {
  const lines: Lines = { ridges: [], eaves: [] };
  const parts: RoofPart[] = [];
  const posts: RoofShape["posts"] = [];
  const done = (): RoofShape => {
    const above = roofAbove(parts);
    return {
      parts, posts,
      ridges: showing(lines.ridges, (y, here, a, b) => y > here - 0.1 && y - (Math.max(a, y - 1) + Math.max(b, y - 1)) / 2 > 0.07, above, 0.8),
      eaves: showing(lines.eaves, (y, _, a, b) => Math.min(a, b) < y - 0.12, above, 0.5),
      top: Math.max(H, ...parts.flatMap((p) => p.slopes).flat().map((p) => p[1])),
    };
  };
  if (!areas.length) return done();
  const [main] = areas;
  const [x0, z0, x1, z1] = main;
  const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
  const long = w >= d;
  const middle = { left: cx, right: cx, back: cz, front: cz };
  const box: Area = [Math.min(...areas.map((a) => a[0])), Math.min(...areas.map((a) => a[1])), Math.max(...areas.map((a) => a[2])), Math.max(...areas.map((a) => a[3]))];

  /** The main roof, then lower gables over the parts that stick out, never higher than `most` */
  const lengths = (stop: Record<Side, number>, first: (run: Run) => RoofPart, slope: number, most: (rise: number) => number, other?: (run: Run, scale: number) => RoofPart) => {
    const [head, ...rest] = runsOf(areas, stop);
    parts.push(first(head));
    const limit = most(Math.max(...parts[0].slopes.flat().map((p) => p[1])) - H);
    for (const run of rest) {
      const scale = Math.min(1, limit / (((run.b1 - run.b0) / 2) * slope));
      parts.push(other ? other(run, scale) : pull(run, tent(run.b0, run.b1, H, over, slope, slope, scale), H, lines));
    }
  };

  switch (roof) {
    case "flat": {
      const to = part();
      const tops = areas.map((a) => wider(a, over, front));
      for (const [a, b, c, e] of ground(tops).tiles) addSlope(to, [[a, H + 1.2, b], [c, H + 1.2, b], [c, H + 1.2, e], [a, H + 1.2, e]]);
      for (const { from, to: end, out } of ground(tops).edges) addWall(to, [[from[0], H, from[1]], [end[0], H, end[1]], [end[0], H + 1.2, end[1]], [from[0], H + 1.2, from[1]]], [out[0], 0, out[1]]);
      parts.push(to);
      break;
    }
    case "gable": case "cross":
      lengths(middle, (run) => pull(run, tent(run.b0, run.b1, H, over, S6), H, lines), S6, (rise) => rise);
      if (roof === "cross" && areas.length === 1) {
        // The wing goes across the ridge, on both sides of the house
        const way = wing && (long ? wing.side === "front" || wing.side === "back" : wing.side === "left" || wing.side === "right") ? wing : { side: long ? "front" : "right", at: long ? x0 + w * 0.34 : cz, half: Math.min((long ? w : d) * 0.24, (long ? d : w) * 0.42), reach: 0.6 } as const;
        const other = { front: "back", back: "front", left: "right", right: "left" } as const;
        const o = reach(over, S6);
        parts.push(wingOn(main, { ...way, reach: Math.max(0.6, way.reach) }, H, o, S6, false, lines, posts), wingOn(main, { ...way, side: other[way.side], reach: 0.6 }, H, o, S6, false, lines, posts));
      }
      break;
    case "gambrel":
      lengths(middle, (run) => pull(run, barn(run.b0, run.b1, H, over), H, lines), S24, (rise) => rise, (run) => {
        const s = barn(run.b0, run.b1, H, over);
        const most = Math.max(...parts[0].slopes.flat().map((p) => p[1])) - H;
        return pull(run, s.rise > most ? barn(run.b0, run.b1, H, over, most / s.rise) : s, H, lines);
      });
      break;
    case "arched":
      lengths(middle, (run) => pull(run, arch(run.b0, run.b1, H), H, lines, 1.2), S6, (rise) => rise, (run) => pull(run, arch(run.b0, run.b1, H, Math.max(...parts[0].slopes.flat().map((p) => p[1])) - H), H, lines, 1.2));
      break;
    case "saltbox":
      // The short steep slope is at the front, or on the right of a deep house
      lengths(long ? { ...middle, back: z1 - d * 0.29, front: z1 - d * 0.29 } : { ...middle, left: x1 - w * 0.29, right: x1 - w * 0.29 }, (run) => pull(run, tent(run.b0, run.b1, H, over, S4, S10), H, lines), S4, (rise) => rise * 0.95);
      break;
    case "clerestory":
      lengths(middle, (run) => pull(run, monitor(run.b0, run.b1, H, over), H, lines), S4, () => Math.min(w, d) * 0.19);
      break;
    case "jerkinhead":
      lengths(middle, (run) => clipped(run, tent(run.b0, run.b1, H, over, S5), H, lines), S5, (rise) => rise, (run, scale) => clipped(run, tent(run.b0, run.b1, H, over, S5, S5, scale), H, lines));
      break;
    case "m": {
      const [, ...rest] = runsOf(areas, { left: x0 + w / 4, right: x1 - w / 4, front: z1 + 0.04, back: z0 - 0.04 });
      const run: Run = { alongX: false, a0: z0, a1: z1, b0: x0, b1: x1, open: [true, true], main: true };
      const [l, r] = [tent(x0, cx, H, over, S6), tent(cx, x1, H, over, S6)];
      const valley: P2 = [cx, H];
      const s: Section = { slopes: [l.slopes[0], [valley, l.slopes[1][1]], [valley, r.slopes[0][1]], r.slopes[1]], wall: [[x0, H], l.ridges[0], [cx, H], r.ridges[0], [x1, H]], ridges: [l.ridges[0], r.ridges[0]], eaves: [l.eaves[0], r.eaves[1]], bands: [], rise: l.rise };
      const both = pull(run, { ...s, ridges: [] }, H, lines);
      both.glass = [];
      for (const t of [l, r]) for (const [i, a] of [z0, z1].entries()) attic(both, run, a, [0, 0, i ? 1 : -1], t, H);
      for (const [b, y] of s.ridges) lines.ridges.push([[b, y, z0 - 1.4], [b, y, z1 + 1.4]]);
      parts.push(both);
      for (const other of rest) parts.push(pull(other, tent(other.b0, other.b1, H, over, S6, S6, Math.min(1, l.rise / (((other.b1 - other.b0) / 2) * S6))), H, lines));
      break;
    }
    case "hip": case "valley":
      for (const a of areas) { const to = part(); hipped(to, a, H, over, S4, lines); parts.push(to); }
      if (roof === "valley" && areas.length === 1) parts.push(wingOn(main, wing ?? usualWing(main), H, over, S4, true, lines, posts));
      break;
    case "pyramid": {
      const to = part();
      const rise = halfOf(main) * S8;
      const o = reach(over, S8);
      const [across, deep] = [rise / (w / 2), rise / (d / 2)];
      // Every edge hangs equally low, so the longer sides reach out a little further
      const low = o * Math.max(across, deep);
      rim(to, [x0 - low / across, z0 - low / deep, x1 + low / across, z1 + low / deep], H - low, [cx, cz, cx, cz], H + rise, lines);
      parts.push(to);
      for (const a of areas.slice(1)) { const wingPart = part(); hipped(wingPart, a, H, o, Math.min(S4, across, deep), lines); parts.push(wingPart); }
      break;
    }
    case "bonnet":
      for (const a of areas) {
        const to = part();
        rim(to, wider(a, VERANDA), H - VERANDA * S3, a, H, lines);
        hipped(to, a, H, 0, S6, { ridges: lines.ridges, eaves: [] });
        parts.push(to);
      }
      posts.push(...postsAround(areas.map((a) => wider(a, VERANDA - 0.9)), H - (VERANDA - 0.9) * S3));
      break;
    case "dutch": {
      const to = part();
      const inset = Math.min(halfOf(main) * 0.32, 5.5);
      const inner = wider(main, -inset);
      rim(to, wider(main, over), H - over * S4, inner, H + inset * S4, lines);
      const base = H + inset * S4;
      const run: Run = long ? { alongX: true, a0: inner[0], a1: inner[2], b0: inner[1], b1: inner[3], open: [true, true], main: true } : { alongX: false, a0: inner[1], a1: inner[3], b0: inner[0], b1: inner[2], open: [true, true], main: true };
      parts.push(to, pull(run, { ...tent(run.b0, run.b1, base, 0, S6), eaves: [] }, base, lines, 0.9));
      for (const a of areas.slice(1)) { const other = part(); hipped(other, a, H, over, S4, lines); parts.push(other); }
      break;
    }
    case "butterfly": {
      const rise = Math.min(((box[2] - box[0]) / 2) * S4, 8.5);
      const [mid, half] = [(box[0] + box[2]) / 2, (box[2] - box[0]) / 2];
      const low = 0.35; // the valley stays clear of the walls
      const far = half + over + 1;
      const y = H + low + (rise * far) / half;
      parts.push(sheet(areas, H, over, true, [[mid - far, y], [mid, H + low], [mid + far, y]], lines));
      break;
    }
    case "shed": {
      // The high side is at the front, or on the right of a deep house
      const across = box[2] - box[0] < box[3] - box[1];
      const [from, to] = across ? [box[0], box[2]] : [box[1], box[3]];
      const slope = Math.min(S3, 8.5 / (to - from));
      const far = over + (front ?? 0) + 1;
      parts.push(sheet(areas, H, over, across, [[from - far, H - far * slope], [to + far, H + (to - from + far) * slope]], lines, front));
      break;
    }
  }
  return done();
};
