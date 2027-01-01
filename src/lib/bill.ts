import { isOutside, lengthOf, type PlanWall, type RoomKind, type Shape } from "@/lib/floor-plan";
import { floorArea, type Plan, type Quality, type Wall } from "@/lib/plan";
import { roofOf } from "@/lib/plan-roof";
import { PRICES, type OwnPrices, type PriceId } from "@/lib/prices";
import { coverOf, type Cover, type Roof, type RoofChoice } from "@/lib/roof";
import { roofShape, type P3 } from "@/lib/roof-shape";
import { toMetres, toSquareMetres } from "@/lib/units";

/**
 * A list of what a house needs and what it costs, worked out from its walls, rooms and finishes.
 * It is checked against the published cost of a 130 m² house in Harare: every part lands inside its published range.
 */

/** Measured from the plan, in metres and square metres */
export interface Sizes {
  /** The ground floor, and all floors together */
  ground: number;
  area: number;
  /** Length of wall on the ground floor, and on all floors together */
  outsideBelow: number;
  insideBelow: number;
  outside: number;
  inside: number;
  /** Area of the windows */
  glass: number;
  doorsOut: number;
  doorsIn: number;
  baths: number;
  kitchens: number;
  /** The sloping surface, not the floor under it */
  roof: number;
}
export interface Finish { wall: Wall; cover: Cover; quality: Quality }

export interface Line { id: PriceId; amount: number; price: number; own: boolean; total: number }
export interface Part { name: string; lines: Line[]; /** Labour, tools, transport and the builder's margin, where the prices above are for materials only */ work: number; total: number }
export interface Bill { parts: Part[]; total: number; low: number; high: number }

/** Published 2026 prices for the same house differ by 12% either side of the middle. The rest is for prices that moved since. */
export const ACCURACY = 0.15;

/** How the finish quality moves everything that is fitted, so the total lands in the middle of the published range for each level */
const LEVEL: Record<Quality, number> = { basic: 0.67, premium: 1.74, luxury: 2.63 };

/** Nobody publishes what labour costs in Zimbabwe, so this is what is left of the published price of each part after its materials */
const WORK = { ground: 62, wall: 230, ring: 45, slab: 62, slope: 24, flat: 52, plaster: 9.3, clad: 18 };

/** Height of the brickwork on each floor, and how deep it goes into the ground */
const TALL = 2.7, DEEP = 0.5;
/** Bricks in a square metre of wall that is one brick or half a brick thick, with a little for breakage */
const FULL = 106, HALF = 53;

export const billOf = (s: Sizes, { wall, cover, quality }: Finish, own: OwnPrices = {}): Bill => {
  const part = (name: string, amounts: Partial<Record<PriceId, number>>, work = 0): Part => {
    const lines = (Object.keys(amounts) as PriceId[]).filter((id) => amounts[id]! > 0).map((id): Line => {
      const { usd, fitted, unit } = PRICES[id];
      const price = own[id] ?? Math.round(usd * (fitted ? LEVEL[quality] : 1) * 100) / 100;
      // Nobody sells half a bag. Sand, areas and lengths are counted to the nearest one, and bricks by the hundred.
      const amount = unit === "1,000" ? Math.ceil(amounts[id]! * 10) / 10 : /^m[²³]?/.test(unit) ? Math.max(1, Math.round(amounts[id]!)) : Math.ceil(amounts[id]! - 0.01);
      return { id, amount, price, own: own[id] !== undefined, total: amount * price };
    });
    return { name, lines, work, total: lines.reduce((sum, l) => sum + l.total, work) };
  };
  /** Bags of cement, and cubic metres of sand and stone, for some concrete */
  const concrete = (m3: number, bags = 6.4) => ({ cement: m3 * bags, river: m3 * 0.5, stone: m3 * 0.85 });

  // Foundation: a strip of concrete under each wall, brickwork up to the floor, then the slab
  const strips = concrete(s.outsideBelow * 0.138 + s.insideBelow * 0.09, 4.7);
  const slab = concrete(s.ground * 0.1);
  const deepBricks = (s.outsideBelow * FULL + s.insideBelow * HALF) * DEEP;
  const foundation = part("Foundation and floor slab", {
    cement: strips.cement + slab.cement + (deepBricks / 1000) * 2.4, bricks: deepBricks / 1000,
    river: strips.river + slab.river, stone: strips.stone + slab.stone, pit: s.ground * 0.25 + (deepBricks / 1000) * 0.5,
    mesh: s.ground / 13, plastic: s.ground / 180, dpc: (s.outsideBelow + s.insideBelow) / 19,
  }, s.ground * WORK.ground);

  // Walls to roof height, with a ring of concrete and steel on top
  const outer = Math.max(0, s.outside * TALL - s.glass - s.doorsOut * 1.9);
  const inner = Math.max(0, s.inside * TALL - s.doorsIn * 1.7);
  const faced = wall === "brick" ? HALF : 0; // face bricks replace the outer half of the wall
  const common = outer * (FULL - faced) + inner * HALF;
  const ring = concrete(s.outside * 0.053);
  const laid = (common + outer * faced) / 1000;
  const walls = part("Walls to roof height", {
    bricks: common / 1000, face: (outer * faced) / 1000, cement: laid * 2.4 + ring.cement, pit: laid * 0.5, river: ring.river, stone: ring.stone,
    brickforce: (outer + inner) / 0.26 / 19.5, y12: (s.outside * 4.4) / 6, r6: (s.outside * 3.6) / 6,
  }, laid * WORK.wall + s.outside * WORK.ring);

  const upper = Math.max(0, s.area - s.ground);
  const deck = concrete(upper * 0.17);
  const upstairs = part("Upper floors and stairs", { ...deck, y12: upper * 3 }, upper * WORK.slab);

  const flat = cover === "plain" || cover === "planted";
  const lid = concrete(flat ? s.roof * 0.15 : 0);
  const roof = part(flat ? "Flat concrete roof" : "Roof and ceilings", flat
    ? { ...lid, y12: s.roof * 2.8, sealer: s.roof / 50 }
    : {
      timber: s.roof * (cover === "metal" ? 2.9 : 4), sheets: cover === "metal" ? (s.roof * 1.05) / 2.47 : 0, ridge: cover === "metal" ? Math.sqrt(s.ground) / 2 : 0,
      tiles: cover === "tiles" ? s.roof * 11 : 0, shingles: cover === "shingles" ? s.roof * 1.05 : 0, ceiling: (s.ground * 0.91 * 1.05) / 1.74,
    }, s.roof * (flat ? WORK.flat : WORK.slope));

  const openings = part("Windows and doors", { windows: s.glass, doorOut: s.doorsOut, doorIn: s.doorsIn });

  // Face brick, slate and timber stay as they are. Everything else is plastered and painted.
  const bare = wall === "brick" || wall === "stone" || wall === "timber";
  const smooth = outer + inner * 2 + (bare ? 0 : outer) + upper + (flat ? s.ground : 0);
  const skin = part("Plaster, paint and wall finish", {
    cement: smooth * 0.096, pit: smooth * 0.019, paint: smooth / 65, cladding: wall === "stone" ? (outer * 1.05) / 0.81 : 0, boards: wall === "timber" ? outer * 9.2 : 0,
  }, smooth * WORK.plaster + (wall === "stone" || wall === "timber" ? outer * WORK.clad : 0));

  const parts = [
    foundation, walls, ...(upper > 0 ? [upstairs] : []), roof, openings, skin,
    part("Floors", { floor: s.area * 0.85 }),
    part("Kitchen and bathrooms", { kitchen: s.kitchens * Math.min(5, Math.max(1.5, s.area / s.kitchens / 43)), bath: s.baths }),
    part("Electricity and water", { power: s.area, pipes: s.area }),
    part("Around the house", { outside: s.ground }),
  ];
  const total = parts.reduce((sum, p) => sum + p.total, 0);
  const round = (n: number) => Math.round(n / 500) * 500;
  return { parts, total: Math.round(total / 100) * 100, low: round(total * (1 - ACCURACY)), high: round(total * (1 + ACCURACY)) };
};

/* ---------- Sizes from the planner ---------- */

const areaOf = (p: P3[]) => {
  const n = [0, 0, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); });
  return Math.hypot(n[0], n[1], n[2]) / 2;
};
const slopes = (parts: { slopes: P3[][] }[]) => parts.reduce((sum, p) => sum + p.slopes.reduce((t, s) => t + areaOf(s), 0), 0);

/** The planner knows the outside of the house. The rooms inside are what a house of this size usually has. */
export const sizesOf = (plan: Plan): Sizes => {
  const [w, d] = [toMetres(plan.width), toMetres(plan.depth)];
  const [ground, area] = [w * d, w * d * plan.floors];
  const house = plan.type === "house";
  const flats = house ? 1 : plan.floors * Math.max(1, Math.round(ground / 80));
  const inside = ground * (house ? 0.34 : 0.45);
  return {
    ground, area, outsideBelow: 2 * (w + d), insideBelow: inside, outside: 2 * (w + d) * plan.floors, inside: inside * plan.floors, glass: area * 0.12,
    doorsOut: house ? 2 : flats + 1, doorsIn: Math.max(2, Math.round(area / 18)), baths: house ? Math.max(1, Math.round(area / 65)) : flats, kitchens: flats,
    roof: toSquareMetres(slopes(roofOf(plan).parts)),
  };
};
export const planBill = (plan: Plan, own?: OwnPrices) => billOf(sizesOf(plan), { wall: plan.wall, cover: coverOf(plan), quality: plan.quality }, own);
/** A builder's own price per square metre wins over our list */
export const planCost = (plan: Plan, own?: OwnPrices) => (plan.customRate === null ? planBill(plan, own).total : floorArea(plan) * plan.customRate);

/* ---------- Sizes from a floor plan ---------- */

export interface MeasuredFloor { walls: PlanWall[]; shape: Shape; rooms: { kind: RoomKind }[] }

/** Roof surface for each square metre of floor under it, for a building of about these sides, in feet */
const steepness = (roof: Roof, across: number, down: number) => {
  const over = 2.4;
  const { parts } = roofShape(roof, { areas: [[-across / 2, -down / 2, across / 2, down / 2]], height: 10, over });
  return slopes(parts) / (across * down);
};

export const sizesOfFloors = (floors: MeasuredFloor[], { roof }: RoofChoice, [across, down]: number[]): Sizes => {
  const s: Sizes = { ground: 0, area: 0, outsideBelow: 0, insideBelow: 0, outside: 0, inside: 0, glass: 0, doorsOut: 0, doorsIn: 0, baths: 0, kitchens: 0, roof: 0 };
  let widest = 0;
  floors.forEach(({ walls, shape, rooms }, f) => {
    const area = toSquareMetres(shape.inside);
    s.area += area;
    widest = Math.max(widest, area);
    let [outside, inside] = [0, 0];
    for (const w of walls) {
      const long = lengthOf(w);
      const steps = Math.max(1, Math.round(long));
      for (let i = 0; i < steps; i++) { const piece = toMetres(long / steps); if (isOutside(shape, w, ((i + 0.5) * long) / steps)) outside += piece; else inside += piece; }
      for (const o of w.openings) {
        const [out, wide] = [isOutside(shape, w, o.at), toMetres(o.w)];
        if (o.kind === "window") s.glass += wide * 1.2;
        // A wide door outside is a garage or a sliding door, so it counts by its width
        else if (o.kind === "door") { if (out) s.doorsOut += Math.max(1, Math.round(wide / 1.2)); else s.doorsIn += 1; }
      }
    }
    s.outside += outside; s.inside += inside;
    if (!f) { s.ground = area; s.outsideBelow = outside; s.insideBelow = inside; }
    s.baths += rooms.filter((r) => r.kind === "bathroom").length;
    s.kitchens += rooms.filter((r) => r.kind === "kitchen").length;
  });
  // Every house needs these, even when we couldn't find them on the drawing
  s.baths = Math.max(1, s.baths); s.kitchens = Math.max(1, s.kitchens); s.doorsOut = Math.max(1, s.doorsOut);
  s.roof = widest * steepness(roof, Math.max(6, across), Math.max(6, down));
  return s;
};
