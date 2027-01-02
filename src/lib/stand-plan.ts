import { billOf, sizesOfFloors } from "@/lib/bill";
import { builtFloors } from "@/lib/built";
import { spanOf, type Plot } from "@/lib/floor-plan";
import type { HouseStyle } from "@/lib/house-style";
import { LAYOUT, bestLayout, garageWide, housePlanOf, mirrored, usualArea, usualBaths, type Layout } from "@/lib/layout";
import { money } from "@/lib/plan";
import type { OwnPrices } from "@/lib/prices";
import { coverOf } from "@/lib/roof";
import { toSquareMetres } from "@/lib/units";

/**
 * Finds houses that fit on a stand. Everything is in metres, seen from above, with the road at the bottom.
 */

export type Spot = [x: number, y: number];
/** Corners in order. Side `n` runs from corner `n` to the next one. */
export interface Stand { corners: Spot[]; /** The side along the road */ road: number }
export type Compass = "north" | "east" | "south" | "west";
/** How far a house must stay from each side */
export interface Gaps { road: number; side: number; back: number }
export interface Needs { beds: number; cars: 0 | 1 | 2; /** US dollars, or null when there is no limit */ budget: number | null; gaps: Gaps; /** The side of the stand where the road is. Null when someone doesn't know. */ facing: Compass | null; /** A second road along the left or the right of the stand */ corner: "left" | "right" | null }

/** Only a start: every council sets its own, and we found no list of them that covers Zimbabwe */
export const usualGaps = (area: number): Gaps => (area < 400 ? { road: 3, side: 1.5, back: 1.5 } : { road: 5, side: 2, back: 3 });

/* ---------- Shapes ---------- */

export const rectangle = (front: number, deep: number): Stand => ({ corners: [[0, 0], [front, 0], [front, deep], [0, deep]], road: 2 });
/** The left and right sides run straight back from the road, and may have different lengths */
export const uneven = (front: number, left: number, right: number): Stand => { const deep = Math.max(left, right); return { corners: [[0, deep - left], [front, deep - right], [front, deep], [0, deep]], road: 2 }; };
export type Cut = "back-left" | "back-right" | "front-left" | "front-right";
/** A rectangle with one corner missing. `cut` is the size of the missing piece. */
export const lShape = (wide: number, deep: number, [cw, cd]: Spot, where: Cut): Stand => {
  const list: Spot[] = where === "back-right" ? [[0, 0], [wide - cw, 0], [wide - cw, cd], [wide, cd], [wide, deep], [0, deep]]
    : where === "back-left" ? [[cw, 0], [wide, 0], [wide, deep], [0, deep], [0, cd], [cw, cd]]
      : where === "front-right" ? [[0, 0], [wide, 0], [wide, deep - cd], [wide - cw, deep - cd], [wide - cw, deep], [0, deep]]
        : [[0, 0], [wide, 0], [wide, deep], [cw, deep], [cw, deep - cd], [0, deep - cd]];
  const road = list.findIndex(([x0, y0], i) => { const [x1, y1] = list[(i + 1) % list.length]; return y0 === deep && y1 === deep && x0 !== x1; });
  return { corners: list, road };
};

const turn = ([ax, ay]: Spot, [bx, by]: Spot, [cx, cy]: Spot) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
export const areaOf = (c: Spot[]) => Math.abs(c.reduce((s, [x, y], i) => { const [p, q] = c[(i + 1) % c.length]; return s + x * q - p * y; }, 0)) / 2;
export const sideLengths = (c: Spot[]) => c.map(([x, y], i) => { const [p, q] = c[(i + 1) % c.length]; return Math.hypot(p - x, q - y); });
/** Two sides that cross mean the corners were marked in the wrong order */
export const crosses = (c: Spot[]) => c.some((a, i) => c.some((d, j) => {
  const n = c.length;
  if (Math.abs(i - j) < 2 || Math.abs(i - j) === n - 1) return false;
  const [b, e] = [c[(i + 1) % n], c[(j + 1) % n]];
  return turn(a, b, d) * turn(a, b, e) < 0 && turn(d, e, a) * turn(d, e, b) < 0;
}));

/** Turns corners marked on a picture into a stand of the right size, with the road at the bottom */
export const traced = (points: Spot[], road: number, length: number): Stand => {
  const n = points.length;
  const [a, b] = [points[road], points[(road + 1) % n]];
  const k = length / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  const angle = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  const spin = ([x, y]: Spot, by: number): Spot => [(x * Math.cos(by) - y * Math.sin(by)) * k, (x * Math.sin(by) + y * Math.cos(by)) * k];
  let list = points.map((p) => spin(p, angle));
  // The rest of the stand must lie above the road
  const middle = list.reduce((s, p) => s + p[1], 0) / n;
  if (middle > list[road][1]) list = points.map((p) => spin(p, angle + Math.PI));
  const [x0, y0] = [Math.min(...list.map((p) => p[0])), Math.min(...list.map((p) => p[1]))];
  return { corners: list.map(([x, y]): Spot => [Math.round((x - x0) * 100) / 100, Math.round((y - y0) * 100) / 100]), road };
};

export const isStand = (v: unknown): v is Stand => { const s = v as Stand; return !!s && Array.isArray(s.corners) && s.corners.length > 2 && s.corners.length < 25 && s.corners.every((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite)) && s.corners[s.road] !== undefined; };

/* ---------- Where a house may stand ---------- */

export type Way = "road" | "side" | "back";
/** What each side is: along the road, beside the stand, or behind it */
export const waysOf = ({ corners: c, road }: Stand, corner: Needs["corner"]): Way[] => {
  const clockwise = c.reduce((s, [x, y], i) => { const [p, q] = c[(i + 1) % c.length]; return s + x * q - p * y; }, 0) > 0;
  return c.map(([x, y], i) => {
    if (i === road) return "road";
    const [p, q] = c[(i + 1) % c.length];
    const len = Math.hypot(p - x, q - y) || 1;
    // Points out of the stand
    const [ox, oy] = clockwise ? [(q - y) / len, (x - p) / len] : [(y - q) / len, (p - x) / len];
    if (corner && (corner === "left" ? ox < -0.7 : ox > 0.7)) return "road";
    return oy < -0.7 ? "back" : oy > 0.7 ? "road" : "side";
  });
};

export interface Ground { cell: number; w: number; h: number; /** 1 where a house may stand */ free: Uint8Array; /** Free cells above and to the left of each corner */ sum: Int32Array }

/** Checks the stand in small squares: inside, and far enough from every side */
export const groundOf = (stand: Stand, { gaps, corner }: Pick<Needs, "gaps" | "corner">): Ground => {
  const c = stand.corners, ways = waysOf(stand, corner);
  const [wide, deep] = [Math.max(...c.map((p) => p[0])), Math.max(...c.map((p) => p[1]))];
  const cell = Math.max(0.25, Math.max(wide, deep) / 240);
  const [w, h] = [Math.ceil(wide / cell), Math.ceil(deep / cell)];
  const free = new Uint8Array(w * h), sum = new Int32Array((w + 1) * (h + 1));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [x, y] = [(i + 0.5) * cell, (j + 0.5) * cell];
    let inside = false, far = true;
    for (let n = 0; n < c.length && far; n++) {
      const [[ax, ay], [bx, by]] = [c[n], c[(n + 1) % c.length]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const [dx, dy] = [bx - ax, by - ay];
      const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - ax - dx * k, y - ay - dy * k) < gaps[ways[n]] + cell / 2 - 1e-6) far = false;
    }
    free[j * w + i] = inside && far ? 1 : 0;
    sum[(j + 1) * (w + 1) + i + 1] = free[j * w + i] + sum[j * (w + 1) + i + 1] + sum[(j + 1) * (w + 1) + i] - sum[j * (w + 1) + i];
  }
  return { cell, w, h, free, sum };
};

export interface Place { x: number; y: number; w: number; d: number }
/** For each place from left to right, the spot nearest to the road where a house of this size can stand, or the one furthest from it */
const spotsFor = ({ cell, w, h, sum }: Ground, wide: number, deep: number, behind: boolean): Spot[] => {
  const [cw, cd] = [Math.ceil(wide / cell - 1e-6), Math.ceil(deep / cell - 1e-6)];
  const out: Spot[] = [];
  const at = (x: number, y: number) => sum[y * (w + 1) + x];
  for (let i = 0; i + cw <= w; i++) for (let n = 0; n <= h - cd; n++) {
    const j = behind ? n : h - cd - n;
    if (at(i + cw, j + cd) - at(i, j + cd) - at(i + cw, j) + at(i, j) === cw * cd) { out.push([i * cell, j * cell]); break; }
  }
  return out;
};
/** The same ground with a house on it and some room around that house */
const without = (ground: Ground, { x, y, w, d }: Place, room: number): Ground => {
  const free = ground.free.slice(), sum = new Int32Array(ground.sum.length), { cell } = ground;
  for (let j = 0; j < ground.h; j++) for (let i = 0; i < ground.w; i++) {
    const [px, py] = [(i + 0.5) * cell, (j + 0.5) * cell], at = j * ground.w + i;
    if (px > x - room && px < x + w + room && py > y - room && py < y + d + room) free[at] = 0;
    sum[(j + 1) * (ground.w + 1) + i + 1] = free[at] + sum[j * (ground.w + 1) + i + 1] + sum[(j + 1) * (ground.w + 1) + i] - sum[j * (ground.w + 1) + i];
  }
  return { ...ground, free, sum };
};

/* ---------- The sun ---------- */

/** Where north is in the drawing, which has the road at the bottom */
export const northOf = (facing: Compass): "up" | "down" | "left" | "right" => ({ south: "up", north: "down", east: "right", west: "left" } as const)[facing];
/** Zimbabwe lies south of the equator, so on winter days the sun stands in the north. Does the living room have an outside wall there? */
const sunny = (layout: Layout, facing: Compass): boolean => {
  const { rooms } = layout.floors[0];
  const living = rooms.find((r) => r.id === "living")?.box;
  if (!living) return false;
  const north = northOf(facing);
  const [k, sign] = north === "left" ? [0, -1] : north === "right" ? [2, 1] : north === "up" ? [1, -1] : [3, 1];
  return rooms.every((r) => r.box === living || (r.box[k] - living[k]) * sign < 0.01 || (k % 2 ? r.box[2] <= living[0] + 0.3 || r.box[0] >= living[2] - 0.3 : r.box[3] <= living[1] + 0.3 || r.box[1] >= living[3] - 0.3));
};

/* ---------- Choices ---------- */

export type OptionId = "one" | "long" | "two" | "start";
export interface Option {
  id: OptionId;
  title: string;
  idea: string;
  layout: Layout;
  place: Place;
  /** Room kept for the main house, when this is a small one to start with */
  later: Place | null;
  /** Square metres on all floors, with the garage */
  area: number;
  /** Part of the stand under the house, from 0 to 1 */
  covered: number;
  garden: number;
  cost: number;
  good: string[];
  bad: string[];
  score: number;
}
/** The stand as it lies around a house on it, in the same metres as the rooms of that house */
export const plotAround = ({ corners, road }: Stand, beside: Needs["corner"], { layout, place, later }: Pick<Option, "layout" | "place" | "later">): Plot => {
  const rooms = layout.floors[0].rooms.map((r) => r.box);
  // Rooms are measured to the middle of the walls, and the outside walls are 23 cm thick
  const [x, y] = [Math.min(...rooms.map((b) => b[0])) - 0.115 - place.x, Math.max(...rooms.map((b) => b[3])) + 0.115 - place.y - place.d];
  return { corners: corners.map(([a, b]) => [a + x, b + y]), road, beside, later: later && [later.x + x, later.y + y, later.x + later.w + x, later.y + later.d + y] };
};
export interface Answer { options: Option[]; /** Why something is missing */ notes: string[]; best: OptionId | null; why: string; /** Square metres where a house may stand */ room: number }
export interface Question { stand: Stand; needs: Needs; style: HouseStyle; prices: OwnPrices }

const round = (n: number, by = 1) => Math.round(n / by) * by;
const people = (n: number) => Math.round(n).toLocaleString("en-US");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What it costs, and its floor area in square metres */
const costOf = (layout: Layout, { wall, roof, cover, quality }: HouseStyle, prices: OwnPrices) => {
  const built = builtFloors(housePlanOf(layout).floors);
  return { cost: billOf(sizesOfFloors(built, { roof }, spanOf(built[0].walls)), { wall, cover: coverOf({ roof, cover }), quality }, prices).total, area: toSquareMetres(built.reduce((s, f) => s + f.area, 0)) };
};

interface Wish { beds: number; baths: number; floors: number; cars: 0 | 1 | 2; /** Width compared to depth */ shape: number; least?: number; most?: number }
/** The best house of this kind that fits on the ground, and where it stands */
const houseOn = (ground: Ground, { beds, baths, floors, cars, shape, least = 0, most = 99 }: Wish, facing: Compass | null, behind = false): { layout: Layout; place: Place } | null => {
  const target = usualArea(beds, floors) / floors;
  const garage = garageWide(cars);
  const sizes: { w: number; d: number; off: number }[] = [];
  for (let w = LAYOUT.least; w <= LAYOUT.most; w += 0.5) for (let d = LAYOUT.least; d <= 20; d += 0.5) {
    const size = (w * d) / target, ratio = w / d;
    if (Math.min(w, d) > LAYOUT.deep || size < 0.68 || size > 1.22 || ratio < least || ratio > most) continue;
    // Stairs and two rows of rooms need about 8 m, so smaller ones come last
    sizes.push({ w, d, off: Math.log(size) ** 2 * (size < 1 ? 5 : 3) + Math.log(ratio / shape) ** 2 * 0.8 + (floors > 1 ? Math.max(0, 8 - Math.min(w, d)) * 0.4 : 0) });
  }
  sizes.sort((a, b) => a.off - b.off);
  let best: { layout: Layout; place: Place; cost: number } | null = null;
  let tried = 0;
  const failed: Spot[] = [];
  for (const { w, d, off } of sizes) {
    if (tried === 7 || (best && off > best.cost)) break;
    const deep = Math.max(d, cars ? 6 : 0);
    // What is larger than a size that didn't fit won't fit either
    if (failed.some(([fw, fd]) => w >= fw && deep >= fd)) continue;
    const spots = spotsFor(ground, w + garage, deep, behind);
    if (!spots.length) { failed.push([w, deep]); continue; }
    tried++;
    const first = bestLayout({ width: w, depth: d, floors, beds, baths, cars, garage: "left" });
    if (!first || first.brief.beds < beds) continue;
    const layout = facing && !sunny(first, facing) && sunny(mirrored(first), facing) ? mirrored(first) : first;
    const cost = first.cost / floors + off;
    if (best && cost >= best.cost) continue;
    // As far to one side as it may be leaves one wide garden instead of two narrow strips. The garden goes to the sunny side.
    const north = facing && northOf(facing);
    const edge = north === "left" ? spots.at(-1)! : north === "right" ? spots[0] : layout.brief.garage === "right" ? spots.at(-1)! : spots[0];
    const line = behind ? Math.min(...spots.map((s) => s[1])) : Math.max(...spots.map((s) => s[1]));
    const near = spots.filter((s) => Math.abs(s[1] - line) < 1);
    const [x, y] = near.includes(edge) ? edge : near.reduce((a, b) => (Math.abs(b[0] - edge[0]) < Math.abs(a[0] - edge[0]) ? b : a));
    best = { layout, cost, place: { x, y, w: w + garage, d: deep } };
  }
  return best;
};

/** The houses that suit this stand and these people, the best first */
export const answer = ({ stand, needs, style, prices }: Question): Answer => {
  const { beds, cars, budget, facing } = needs;
  const ground = groundOf(stand, needs);
  const size = areaOf(stand.corners);
  const room = ground.sum.at(-1)! * ground.cell ** 2;
  const notes: string[] = [];
  const baths = usualBaths(beds);
  const found: Option[] = [];

  const add = (id: OptionId, title: string, idea: string, { layout, place }: { layout: Layout; place: Place }, good: (string | false)[], bad: (string | false)[], later: Place | null = null) => {
    const { cost, area } = costOf(layout, style, prices);
    const under = layout.brief.width * layout.brief.depth + (layout.brief.cars ? garageWide(layout.brief.cars) * 6 : 0);
    const covered = under / size;
    found.push({ id, title, idea, layout, place, later, area: round(area), covered, garden: round(size - under), cost, good: good.filter((g): g is string => !!g), bad: bad.filter((g): g is string => !!g), score: 0 });
  };
  const light = (layout: Layout) => !!facing && sunny(layout, facing);
  const SUN = "The living room has a wall to the north, so it gets sun on winter days.";
  const SHADE = "The living room gets little winter sun, because it faces the road and north is on another side.";

  const one = houseOn(ground, { beds, baths, floors: 1, cars, shape: 1.45, least: 0.95 }, facing);
  if (one) add("one", "Everything on one floor", "The simplest house to build and to live in.", one, [
    "No stairs, which is easier for children and older people.", "No slab between floors, so there is less to design and less that can go wrong.", light(one.layout) && SUN,
  ], [!!facing && !light(one.layout) && SHADE]);

  const long = houseOn(ground, { beds, baths, floors: 1, cars, shape: 0.6, most: 0.85 }, facing);
  if (long) add("long", "Long, along the side of the stand", "The short end faces the road, and the rooms look onto a garden beside the house.", long, [
    "One wide garden beside the house instead of narrow strips around it.", "A short front, so it also suits a narrow stand.", light(long.layout) && SUN,
  ], ["A long passage, and bedrooms further from the kitchen.", !!facing && !light(long.layout) && SHADE]);

  const two = beds > 1 ? houseOn(ground, { beds, baths: usualBaths(beds, 2), floors: 2, cars, shape: 1.25, least: 0.8 }, facing) : null;
  if (two) add("two", "Two floors", "Bedrooms upstairs, living downstairs, and more garden around the house.", two, [
    "Uses the least ground, so the most garden is left.", "The bedrooms are away from the road and the living room.", light(two.layout) && SUN,
  ], ["An engineer has to design the slab, the beams and the stairs.", "Hard to do in steps: both floors need to be finished to use the bedrooms.", !!facing && !light(two.layout) && SHADE]);

  // A small house at the back to live in, with room kept for the main one
  const main = one ?? two;
  if (main && beds > 2) {
    const rest = without(ground, main.place, 3);
    const small = houseOn(rest, { beds: 2, baths: 1, floors: 1, cars: 0, shape: 1.3 }, facing, true) ?? houseOn(rest, { beds: 1, baths: 1, floors: 1, cars: 0, shape: 1.2 }, facing, true);
    if (small) add("start", "Start small, build the main house later", `A house with ${plural(small.layout.brief.beds, "bedroom")} first. The place for a main house with ${beds} bedrooms stays free, and you build it when the money is there.`, small, [
      "You can move in, or rent it out, long before the main house is paid for.", "Later it becomes a cottage for family, guests or a tenant.",
    ], ["Ask the council first whether you may live in the small house before the main one is built.", "Two buildings cost more in the end than one."], main.place);
  }

  if (!one && !long) notes.push(`A house with ${plural(beds, "bedroom")}${cars ? ` and a garage for ${plural(cars, "car")}` : ""} on one floor doesn't fit here with these distances to the sides.`);
  if (!two && beds > 1) notes.push(`A house with two floors and ${plural(beds, "bedroom")} doesn't fit${one || long ? "" : " either"}.`);

  const single = found.find((o) => o.id === "one");
  const cheapest = Math.min(...found.filter((o) => o.id !== "start").map((o) => o.cost));
  /** Without a budget, or when a full house stays within it, nobody has to start small */
  const inReach = !budget || cheapest <= budget;
  for (const o of found) {
    if (o.covered > 0.5) o.bad.unshift(`It covers ${Math.round(o.covered * 100)}% of the stand. Ask the council how much they allow.`);
    if (o.id === "two" && single) { const more = o.cost - single.cost; if (Math.abs(more) > single.cost * 0.03) (more > 0 ? o.bad : o.good).unshift(`About ${money(round(Math.abs(more), 500))} ${more > 0 ? "more" : "less"} than the house on one floor.`); }
    if (o.id === "two" && single && o.garden - single.garden > 15) o.good.unshift(`${people(o.garden - single.garden)} m² more garden than the house on one floor.`);
    if (budget && o.cost > budget) o.bad.unshift(`About ${money(round(o.cost - budget, 500))} over your budget.`);
    if (budget && o.cost <= budget) o.good.unshift("It fits your budget.");
    // Points for what people notice every day. Money weighs most.
    o.score = (o.id !== "start" ? 2 : inReach ? 0 : 3) + (budget ? (o.cost <= budget ? 4 : -Math.min(4, ((o.cost - budget) / budget) * 8)) : 0) - (o.covered > 0.5 ? 2.5 : o.covered > 0.4 ? 1 : 0) + (light(o.layout) ? 0.8 : 0) - (o.id === "long" ? (single ? 0.9 : 0.2) : o.id === "two" ? 0.9 : 0) - Math.min(1.5, o.layout.cost / o.layout.floors.length / 2) - (o.id === "start" ? 0 : (o.cost / cheapest - 1) * 0.8);
  }
  found.sort((a, b) => b.score - a.score);
  const best = found[0] ?? null;
  const why = !best ? "" : [
    budget ? (best.cost <= budget ? "it stays within your budget" : "it is the nearest to your budget") : best.cost === cheapest && found.length > 1 ? "it costs the least of the full houses" : "",
    best.id === "start" ? "you can live there while you save for the main house" : "",
    best.id !== "start" && best.covered <= 0.4 ? `it leaves ${people(best.garden)} m² of the stand open` : "",
    best.id === "one" ? "it has no stairs" : best.id === "two" && single && single.covered > 0.4 ? "on one floor the house would fill too much of the stand" : "",
    light(best.layout) ? "the living room gets winter sun" : "",
  ].filter(Boolean).slice(0, 3).join(", ").replace(/, ([^,]*)$/, " and $1");
  return { options: found, notes, best: best?.id ?? null, why, room: round(room) };
};
