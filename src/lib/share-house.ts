import { DESIGNS, type Design } from "@/lib/design";
import { FLOORS, ROOMS, inFeet, isHousePlan, middleOf, moved, spanOf, type HousePlan, type Kind, type PlanWall, type Plot, type RoomKind } from "@/lib/floor-plan";
import { LIMITS, WALLS, isPlan, type Plan, type Wall } from "@/lib/plan";
import { colourOf, coverOf, isRoofChoice, type RoofChoice } from "@/lib/roof";
import { toFeet, toMetres } from "@/lib/units";

/**
 * A house written into a link, so that it needs no account and we keep no copy. It goes behind the #,
 * which browsers never send to a server. Prices and names stay out of it.
 */

export interface Look extends RoofChoice { wall: Wall; design: Design }
export type SharedHouse = { kind: "plan"; plan: Plan } | { kind: "floors"; house: HousePlan; look: Look };

const CM = 30.48;
const KINDS: Kind[] = ["door", "window", "gap"];
const ROOM_KINDS = Object.keys(ROOMS) as RoomKind[];

const toText = (bytes: number[]) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text: string) => Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Whole numbers, small ones in one byte. Those that can be negative take turns: 0, -1, 1, -2… */
const writer = () => {
  const bytes: number[] = [];
  const add = (n: number) => { let v = Math.max(0, Math.round(n)); while (v > 127) { bytes.push((v & 127) | 128); v = Math.floor(v / 128); } bytes.push(v); };
  return { bytes, add, signed: (n: number) => { const v = Math.round(n); add(v < 0 ? -v * 2 - 1 : v * 2); } };
};
const reader = (bytes: number[]) => {
  let i = 0;
  const next = () => {
    let [v, by] = [0, 1];
    for (;;) {
      if (i >= bytes.length || by > 1e9) throw new Error("cut short");
      const b = bytes[i++];
      v += (b & 127) * by; by *= 128;
      if (b < 128) return v;
    }
  };
  /** How many of something, refused when it can't be right */
  const count = (most: number) => { const n = next(); if (n > most) throw new Error("too many"); return n; };
  return { next, count, signed: () => { const v = next(); return v % 2 ? -(v + 1) / 2 : v / 2; } };
};

const styleOf = (look: RoofChoice & { wall: Wall }) => [look.roof, coverOf(look), colourOf(look), look.wall];

export const houseCode = (shared: SharedHouse): string => {
  if (shared.kind === "plan") {
    const { plan: p } = shared;
    return ["p", p.type, Math.round(toMetres(p.width) * 100), Math.round(toMetres(p.depth) * 100), p.floors, ...styleOf(p), p.quality].join(".");
  }
  const { house, look } = shared;
  const out = writer();
  const laid = house.floors.map(inFeet);
  const [cx, cy] = middleOf(laid.flat());
  out.add(laid.length);
  laid.forEach((walls, f) => {
    const { feet, at, names } = house.floors[f];
    out.add(walls.length);
    for (const w of moved(walls, [-cx, -cy])) {
      const [ax, ay] = [Math.round(w.a[0] * CM), Math.round(w.a[1] * CM)];
      out.signed(ax); out.signed(ay);
      // Most walls run straight across or down, so one of these is usually nothing
      out.signed(Math.round(w.b[0] * CM) - ax); out.signed(Math.round(w.b[1] * CM) - ay);
      out.add(w.t * CM); out.add(w.openings.length);
      for (const o of w.openings) { out.add(o.at * CM); out.add(o.w * CM); out.add(KINDS.indexOf(o.kind) + (o.turn === undefined ? 0 : (o.turn + 1) * 4)); }
    }
    out.add(names.length);
    for (const n of names) { out.signed((n.x * feet + at[0] - cx) * CM); out.signed((n.y * feet + at[1] - cy) * CM); out.add(ROOM_KINDS.indexOf(n.kind)); }
  });
  return ["f", look.design, ...styleOf(look), toText(out.bytes), ...(house.plot ? [plotCode(house.plot, [cx, cy])] : [])].join(".");
};

const BESIDE = [null, "left", "right"] as const;
/** The stand around the middle of the house */
const plotCode = ({ corners, road, beside, later }: Plot, [cx, cy]: [number, number]) => {
  const out = writer();
  out.add(corners.length); out.add(road); out.add(BESIDE.indexOf(beside)); out.add(later ? 1 : 0);
  for (const [x, y] of [...corners, ...(later ? [[later[0], later[1]], [later[2], later[3]]] : [])]) { out.signed((x - cx) * CM); out.signed((y - cy) * CM); }
  return toText(out.bytes);
};
const readPlot = (text: string): Plot => {
  const read = reader(toBytes(text));
  const [many, road, beside, later] = [read.count(24), read.count(23), read.count(2), read.count(1)];
  const spot = (): [number, number] => [read.signed() / CM, read.signed() / CM];
  return { corners: Array.from({ length: many }, spot), road, beside: BESIDE[beside], later: later ? [...spot(), ...spot()] : null };
};

/** Null when the link was cut off or changed */
export const readHouse = (code: string): SharedHouse | null => {
  try {
    const part = code.split(".");
    if (part.some((p) => p in {})) return null; // names every object has, such as toString, are no roof or wall
    if (part[0] === "p") {
      const [, type, width, depth, floors, roof, cover, roofColour, wall, quality] = part;
      const side = (cm: string, [least, most]: readonly [number, number]) => Math.min(most, Math.max(least, toFeet(Number(cm) / 100)));
      const plan = { type, width: side(width, LIMITS.width), depth: side(depth, LIMITS.depth), floors: Number(floors), roof, cover, roofColour, wall, quality, customRate: null };
      return isPlan(plan) ? { kind: "plan", plan } : null;
    }
    if (part[0] !== "f") return null;
    const [, design, roof, cover, roofColour, wall, data, stand] = part;
    const look = { design, roof, cover, roofColour, wall } as Look;
    if (!(design in DESIGNS) || !(wall in WALLS) || !isRoofChoice(look)) return null;
    const read = reader(toBytes(data));
    const floors = Array.from({ length: read.count(FLOORS.length) }, () => {
      const walls = Array.from({ length: read.count(600) }, (): PlanWall => {
        const [ax, ay] = [read.signed(), read.signed()];
        const b: [number, number] = [(ax + read.signed()) / CM, (ay + read.signed()) / CM];
        const t = read.next() / CM;
        return { a: [ax / CM, ay / CM], b, t, openings: Array.from({ length: read.count(60) }, () => {
          const [at, w, kind] = [read.next() / CM, read.next() / CM, read.next()];
          return { at, w, kind: KINDS[kind % 4], ...(kind > 3 ? { turn: (Math.floor(kind / 4) - 1) as 0 | 1 | 2 | 3 } : {}) };
        }) };
      });
      const names = Array.from({ length: read.count(200) }, () => ({ x: read.signed() / CM, y: read.signed() / CM, kind: ROOM_KINDS[read.next()] }));
      return { walls, feet: 1, at: [0, 0] as [number, number], w: 1, h: 1, picture: "", names };
    });
    const house: HousePlan = { floors, sized: true, ...(stand && { plot: readPlot(stand) }) };
    // Nobody builds a house of 100 metres, but a changed link could ask the phone to draw one
    const size = Math.max(...floors.flatMap((f) => spanOf(f.walls)));
    return isHousePlan(house) && floors[0].walls.length > 2 && size > 6 && size < 330 ? { kind: "floors", house, look } : null;
  } catch {
    return null;
  }
};

export const standPath = (code: string) => `/stand#${code}`;
export const standLink = (code: string) => `${location.origin}${standPath(code)}`;

/** Outside size of the ground floor, in metres */
export const footprint = (shared: SharedHouse): [across: number, down: number] =>
  (shared.kind === "plan" ? [shared.plan.width, shared.plan.depth] : spanOf(inFeet(shared.house.floors[0]))).map(toMetres) as [number, number];
