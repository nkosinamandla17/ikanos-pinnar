import { ROOMS, type FloorPlan, type HousePlan, type Opening, type PlanWall, type Plot, type RoomKind } from "@/lib/floor-plan";
import { toFeet } from "@/lib/units";

/**
 * Draws a likely plan for a house of a given size: which rooms, where they go, and their walls, doors and windows.
 * It tries many divisions of the same house and keeps the one whose rooms are nearest to their usual sizes.
 * All sizes are in metres. The front of the house is at the bottom of the drawing.
 */

export interface Brief {
  /** Outside measurements of the main part, without the garage */
  width: number;
  depth: number;
  floors: number;
  beds: number;
  baths: number;
  /** Cars under a roof beside the house */
  cars: 0 | 1 | 2;
  /** Which side of the house the garage and the living room are on */
  garage?: "left" | "right";
  /** A narrow house can have the garage in front of it */
  inFront?: boolean;
}
/** Left, top, right and bottom, along the middle of the walls */
export type Box = [x0: number, y0: number, x1: number, y1: number];
export interface PlacedRoom { id: string; kind: RoomKind; name: string; box: Box }
type Way = "door" | "gap" | "front" | "back" | "car";
/** A way through a wall, from one room to another or to the outside */
interface Link { a: string; b: string | null; way: Way }
export interface Layout { floors: { rooms: PlacedRoom[]; links: Link[] }[]; /** How far the rooms are from their usual sizes. 0 is perfect. */ cost: number; brief: Brief }

/** The shorter side is at most 12 m: rooms in the middle of a deeper house would have no window */
export const LAYOUT = { least: 6, most: 30, deep: 12, beds: [1, 7] } as const;

const OUTER = 0.23, INNER = 0.115;
const PASSAGE = 1.2;
/** How much a garage adds to the width of the house */
export const garageWide = (cars: number) => (cars > 1 ? 6 : cars ? 3.5 : 0);
/** The narrowest a room may be, the floor area it usually has, and how much its size matters */
const SIZE: Record<"bed" | "main" | "bath" | "suite" | "kitchen" | "living" | "study" | "stairs" | "lounge" | "store", [least: number, area: number]> = {
  bed: [2.7, 12], main: [3.1, 16], bath: [1.5, 5], suite: [1.5, 4.8], kitchen: [2.5, 12], living: [3.4, 27], study: [2.2, 9], stairs: [2.1, 8.5], lounge: [3.2, 18], store: [1.4, 4],
};
type Use = keyof typeof SIZE;
const KIND: Record<Use, RoomKind> = { bed: "bedroom", main: "bedroom", bath: "bathroom", suite: "bathroom", kitchen: "kitchen", living: "living", study: "study", stairs: "stairs", lounge: "living", store: "store" };
const NAME: Partial<Record<Use, string>> = { main: "Main bedroom", suite: "Bathroom of the main bedroom", lounge: "Family lounge", living: "Living and dining" };

const range = (from: number, to: number, step: number) => Array.from({ length: Math.max(0, Math.floor((to - from) / step + 1e-6) + 1) }, (_, i) => from + i * step);
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/** What is wrong with a room of this size. Too small is worse than too large, and nobody likes a corridor of a bedroom. */
const roomCost = (use: Use, w: number, d: number, k: number, least = SIZE[use][0]) => {
  const area = SIZE[use][1];
  const [slim, long] = w < d ? [w, d] : [d, w];
  if (slim < least) return Infinity;
  const off = Math.log((w * d) / (area * k));
  const stretched = Math.max(0, long / slim - (use === "stairs" ? 2 : use === "bath" || use === "suite" ? 2.1 : 1.55));
  return off * off * (off < 0 ? 2.2 : 1) * (use === "stairs" ? 0.4 : 1) + stretched * stretched * 1.3;
};

interface Cell { use: Use; from: number; to: number }
/** Nobody needs a larger one of these, so the bedrooms and the kitchen get the space */
const MOST: Partial<Record<Use, number>> = { bath: 6.5, suite: 6.5, stairs: 9, store: 6 };
/** Divides a row among its rooms by their usual sizes, none narrower than it may be. Null when they don't fit. */
const fill = (from: number, to: number, uses: Use[], deep: number): Cell[] | null => {
  const long = to - from;
  if (!uses.length) return long < 0.01 ? [] : null;
  const n = uses.length;
  const lo: number[] = [], hi: number[] = [], want: number[] = [];
  let least = 0, most = 0, all = 0;
  for (let i = 0; i < n; i++) {
    const [slim, area] = SIZE[uses[i]], limit = MOST[uses[i]];
    lo[i] = slim; hi[i] = limit ? Math.max(slim, limit / deep) : 99; want[i] = area / deep;
    least += slim; most += hi[i]; all += want[i];
  }
  if (least > long + 1e-6) return null;
  const free = most < long;
  // All rooms grow or shrink by the same factor, except those that reach their limit. Found in a few steps, as only those change the slope.
  let k = long / all, [low, high] = [0, 40];
  for (let step = 0; step < 30; step++) {
    let sum = 0, slope = 0;
    for (let i = 0; i < n; i++) { const w = want[i] * k; if (w < lo[i]) sum += lo[i]; else if (!free && w > hi[i]) sum += hi[i]; else { sum += w; slope += want[i]; } }
    if (Math.abs(sum - long) < 1e-6) break;
    if (sum > long) high = k; else low = k;
    const next = slope ? k + (long - sum) / slope : -1;
    k = next > low && next < high ? next : (low + high) / 2;
  }
  const cells: Cell[] = [];
  let at = from;
  for (let i = 0; i < n; i++) { const next = i === n - 1 ? to : at + Math.max(lo[i], free ? want[i] * k : Math.min(hi[i], want[i] * k)); cells.push({ use: uses[i], from: at, to: next }); at = next; }
  return cells;
};

/** A floor in its own directions: `u` runs along the house and `v` from the back to the front */
interface Draft { rooms: { id: string; use: Use | "passage"; u0: number; u1: number; v0: number; v1: number }[]; links: Link[]; cost: number }

const named = (draft: Draft["rooms"]) => {
  const beds = draft.filter((r) => r.use === "bed").length;
  let n = draft.some((r) => r.use === "main") ? 1 : 0;
  return draft.map((r) => ({ ...r, name: r.use === "passage" ? ROOMS.passage : r.use === "bed" ? (beds + n > 1 || n ? `Bedroom ${(n += 1)}` : "Bedroom") : NAME[r.use] ?? ROOMS[KIND[r.use]] }));
};

/** Every way to share out a number of rooms over two rows */
const shares = (n: number) => range(0, n, 1);

/** How the usual sizes grow in a larger house */
const growth = (area: number, uses: Use[]) => (area * 0.86) / uses.reduce((s, u) => s + SIZE[u][1], 0);

type Stairs = { row: "back" | "front"; from: number; to: number };
type Floor = Draft & { stairsAt?: Stairs; back: number };
const DOOR = 1.05;

/**
 * Rooms on both sides of a passage. On the ground floor the living room and the kitchen take one end.
 * `stairs` is where they stand, when there is another floor. Each row is worked out once for every size of the
 * living room or the kitchen, and then the best two that go together are found.
 */
const passageFloor = (long: number, deep: number, beds: number, baths: number, { ground, stairs, back: only }: { ground: boolean; stairs?: Stairs | "choose"; back?: number }): Floor | null => {
  const suite = baths > 1 && beds > 0 ? 1 : 0;
  const shared = baths - suite;
  if (ground && long < 6.2) return null;
  const must: Use[] = [...(ground ? ["living", "kitchen"] as Use[] : []), ...(stairs ? ["stairs"] as Use[] : []), ...(beds ? ["main"] as Use[] : []), ...Array<Use>(Math.max(0, beds - 1)).fill("bed"), ...Array<Use>(shared).fill("bath"), ...(suite ? ["suite"] as Use[] : [])];
  // With few bedrooms on a large floor, a study or a lounge uses the rest better than huge bedrooms
  const extras: Use[][] = growth(long * deep, must) < 1.12 ? [[]] : ground ? [[], ["study"], ["store"], ["study", "store"]] : [[], ["lounge"], ["study"], ["lounge", "study"]];
  let best: { cost: number; back: number; reach: boolean; rows: [Cell[], Cell[]]; living: number; kitchen: number; end: number } | null = null;
  for (const back of only ? [only] : range(2.7, Math.min(4.9, deep - PASSAGE - 2.7), 0.3)) {
    const front = deep - back - PASSAGE;
    if (front < 2.7 || front > 6.9) continue;
    for (const extra of extras) {
      const k = Math.min(1.9, Math.max(0.72, growth(long * deep, [...must, ...extra])));
      const livings = ground ? range(3.5, Math.min(8.5, long - 1), 0.4).map((at) => ({ at, cost: roomCost("living", at, deep - back, k) * 1.3 })) : [{ at: 0, cost: 0 }];
      const kitchens = ground ? range(2.5, Math.min(5.6, long - 1), 0.4).map((at) => ({ at, cost: roomCost("kitchen", at, back, k) })) : [{ at: 0, cost: 0 }];
      // `reach`: the main bedroom is at the end and takes the last piece of the passage
      for (const reach of beds ? [true, false] : [false]) for (const stairRow of stairs === "choose" ? ["back", "front"] as const : [stairs?.row]) {
        /** The row behind or in front of the passage for every place where it may start */
        const rowsOf = (starts: { at: number; cost: number }[], list: Use[], d: number, mine: boolean) => starts.flatMap(({ at, cost }) => {
          const all: (Cell[] | null)[] = [];
          // The stairs go in the same place on every floor. On the ground floor they start the row, beside the living room.
          if (!stairs || !mine) all.push(fill(at, long, list, d));
          else if (stairs === "choose") all.push(fill(at, long, ["stairs", ...list], d));
          else for (let cut = 0; cut <= list.length; cut++) {
            const a = fill(at, stairs.from, list.slice(0, cut), d), b = a && fill(stairs.to, long, list.slice(cut), d);
            if (a && b) all.push([...a, { use: "stairs", from: stairs.from, to: stairs.to }, ...b]);
          }
          return all.flatMap((cells) => {
            if (!cells) return [];
            let sum = cost;
            for (const c of cells) sum += roomCost(c.use, c.to - c.from, c.use === "main" && reach ? d + PASSAGE : d, k);
            return sum < 1e9 ? [{ at, cells, sum }] : [];
          });
        });
        for (const bedsBack of shares(Math.max(0, beds - 1))) for (const bathsBack of shares(shared)) for (const extraBack of shares(extra.length)) {
          const behind = rowsOf(kitchens, [...Array<Use>(bathsBack).fill("bath"), ...extra.slice(0, extraBack), ...Array<Use>(bedsBack).fill("bed"), ...(suite && !reach ? ["suite"] as Use[] : []), ...(beds ? ["main"] as Use[] : [])], back, stairRow === "back")
            .map((r) => {
              const last = r.cells.at(-1);
              return { ...r, end: reach && last?.use === "main" ? last.from : reach ? 0 : long, most: Math.min(99, ...r.cells.filter((c) => c.use !== "suite" && !(reach && c.use === "main")).map((c) => c.to - DOOR)) };
            });
          if (!behind.length) continue;
          const before = rowsOf(livings, [...Array<Use>(shared - bathsBack).fill("bath"), ...extra.slice(extraBack), ...Array<Use>(Math.max(0, beds - 1 - bedsBack)).fill("bed"), ...(suite && reach ? ["suite"] as Use[] : [])], front, stairRow === "front")
            .map((r) => ({ ...r, least: Math.max(r.at + 1.1, ...r.cells.filter((c) => c.use !== "suite").map((c) => c.from + DOOR)) }));
          for (const b of behind) for (const f of before) {
            if (ground && Math.min(b.at, f.at) < 2.3) continue;
            if (b.end < f.least || f.at > b.most) continue;
            const cost = b.sum + f.sum + (b.end - f.at) * 0.03 + extra.length * 0.12;
            if (cost < (best?.cost ?? 1e9)) best = { cost, back, reach, rows: [b.cells, f.cells], living: f.at, kitchen: b.at, end: b.end };
          }
        }
      }
    }
  }
  if (!best) return null;
  const { cost, back, reach, rows: [behind, before], living, kitchen, end } = best;
  const rooms: Draft["rooms"] = [];
  const links: Link[] = [];
  if (ground) {
    rooms.push({ id: "living", use: "living", u0: 0, u1: living, v0: back, v1: deep }, { id: "kitchen", use: "kitchen", u0: 0, u1: kitchen, v0: 0, v1: back });
    links.push({ a: "living", b: "kitchen", way: "gap" }, { a: "living", b: "passage", way: "gap" }, { a: "living", b: null, way: "front" }, { a: "kitchen", b: null, way: "back" });
  }
  rooms.push({ id: "passage", use: "passage", u0: living, u1: end, v0: back, v1: back + PASSAGE });
  const main = `b${behind.length - 1}`;
  const add = (c: Cell, id: string, v0: number, v1: number) => { rooms.push({ id, use: c.use, u0: c.from, u1: c.to, v0, v1 }); links.push({ a: c.use === "suite" ? main : "passage", b: id, way: c.use === "stairs" ? "gap" : "door" }); };
  behind.forEach((c, i) => add(c, `b${i}`, 0, reach && c.use === "main" ? back + PASSAGE : back));
  before.forEach((c, i) => add(c, `f${i}`, back + PASSAGE, deep));
  const [at, step] = [behind, before].map((list) => list.find((c) => c.use === "stairs")).reduce<[number, Cell | undefined]>((found, c, i) => (c ? [i, c] : found), [0, undefined]);
  return { rooms, links, cost, back, stairsAt: step && { row: at ? "front" : "back", from: step.from, to: step.to } };
};

/** A small house where every room opens into the living room */
const cottage = (long: number, deep: number, beds: number, sides: boolean): Draft | null => {
  let best: Draft | null = null;
  const uses: Use[] = ["living", "kitchen", "bath", "main", ...(beds > 1 ? ["bed"] as Use[] : [])];
  const k = Math.min(1.9, Math.max(0.72, growth(long * deep, uses)));
  for (const back of range(2, Math.min(3.4, deep - 2.8), 0.2)) for (const bath of range(1.5, 2.5, 0.2)) for (const main of range(2.6, 5, 0.2)) for (const second of sides ? range(2.6, 4.4, 0.2) : [0]) {
    const [from, to] = [second, long - main];
    const kitchen = to - bath - from;
    if (kitchen < 1.6 || to - from < 3) continue;
    const half = beds > 1 && !sides ? deep / 2 : 0;
    if (half && half - back < 1) continue;
    // A kitchen along one wall of the living room may be narrower than one with a door
    const cost = roomCost("living", to - from, deep - back, k * 0.8, 2.8) + roomCost("bath", bath, back, 1) + Math.abs(Math.log((kitchen * back) / (8 * k))) * 0.5
      + roomCost("main", main, half || deep, k, 2.6) + (half ? roomCost("bed", main, half, k, 2.6) : 0) + (sides ? roomCost("bed", second, deep, k, 2.6) : 0);
    if (cost >= (best?.cost ?? 1e9)) continue;
    best = {
      cost,
      rooms: [
        { id: "living", use: "living", u0: from, u1: to, v0: back, v1: deep }, { id: "kitchen", use: "kitchen", u0: from, u1: to - bath, v0: 0, v1: back }, { id: "bath", use: "bath", u0: to - bath, u1: to, v0: 0, v1: back },
        { id: "main", use: "main", u0: to, u1: long, v0: half, v1: deep }, ...(half ? [{ id: "bed", use: "bed" as const, u0: to, u1: long, v0: 0, v1: half }] : []), ...(sides ? [{ id: "bed", use: "bed" as const, u0: 0, u1: from, v0: 0, v1: deep }] : []),
      ],
      links: [{ a: "living", b: "kitchen", way: "gap" }, { a: "living", b: "bath", way: "door" }, { a: "living", b: "main", way: "door" }, ...(beds > 1 ? [{ a: "living", b: "bed", way: "door" as const }] : []), { a: "living", b: null, way: "front" }, { a: "kitchen", b: null, way: "back" }],
    };
  }
  return best;
};

/** Several floors, with the stairs in one place */
const draftFloors = (long: number, deep: number, { floors, beds, baths }: Brief, turned: boolean): Draft[] | null => {
  if (floors === 1) {
    const all = [...(beds < 3 && baths < 2 ? [cottage(long, deep, beds, false), ...(beds > 1 && !turned ? [cottage(long, deep, beds, true)] : [])] : []), ...(beds > 1 ? [passageFloor(long, deep, beds, baths, { ground: true })] : [])].filter((d): d is NonNullable<typeof d> => !!d).sort((a, b) => a.cost - b.cost);
    return all[0] ? [all[0]] : null;
  }
  let best: { list: Draft[]; cost: number } | null = null;
  for (const below of shares(Math.min(2, beds - 1))) {
    const bathsBelow = baths > 1 || below ? 1 : 0;
    const first = passageFloor(long, deep, below, bathsBelow, { ground: true, stairs: "choose" });
    if (!first?.stairsAt) continue;
    const list: Draft[] = [first];
    const up = floors - 1;
    for (let f = 0; f < up; f++) {
      const mine = Math.ceil((beds - below - (list.slice(1).reduce((s, d) => s + d.rooms.filter((r) => r.use === "bed" || r.use === "main").length, 0))) / (up - f));
      const next = passageFloor(long, deep, Math.max(1, mine), Math.max(1, Math.ceil((baths - bathsBelow) / up)), { ground: false, stairs: first.stairsAt, back: first.back });
      if (next) list.push(next);
    }
    if (list.length < floors) continue;
    const cost = list.reduce((s, d) => s + d.cost, 0) + below * 0.25;
    if (!best || cost < best.cost) best = { list, cost };
  }
  return best?.list ?? null;
};

/** The likely plan for a house, or null when it can't hold that many rooms */
export const layoutOf = (brief: Brief): Layout | null => {
  const [w, d] = [brief.width - OUTER, brief.depth - OUTER];
  const tries: { list: Draft[]; turned: boolean }[] = [];
  // Along the road, and for a narrow deep house turned so that the living room is still in front
  if (d <= 11.8) { const list = draftFloors(w, d, brief, false); if (list) tries.push({ list, turned: false }); }
  if (w <= 11.8 && d > w * 0.95) { const list = draftFloors(d, w, brief, true); if (list) tries.push({ list, turned: true }); }
  const costOf = (t: (typeof tries)[number]) => t.list.reduce((s, f) => s + f.cost, 0) + (t.turned ? 0.3 : 0);
  const best = tries.sort((a, b) => costOf(a) - costOf(b))[0];
  if (!best) return null;
  const wide = garageWide(brief.cars);
  const floors = best.list.map((draft, f) => {
    const rooms = named(draft.rooms).map((r): PlacedRoom => ({
      id: r.id, kind: r.use === "passage" ? r.use : KIND[r.use], name: r.name, box: best.turned ? [r.v0, d - r.u1, r.v1, d - r.u0] : [r.u0, r.v0, r.u1, r.v1],
    }));
    const links = [...draft.links];
    if (!f && brief.cars) {
      const living = rooms.find((r) => r.id === "living")!.box;
      const box: Box = brief.inFront && w - wide > 3 ? [0, d, wide, d + 6] : [-wide, Math.min(d - 6, best.turned ? d - 6 : living[1]), 0, d];
      rooms.push({ id: "garage", kind: "garage", name: ROOMS.garage, box });
      links.push({ a: "garage", b: null, way: "car" });
      // Straight into the house, where the two touch for long enough
      const beside = ["living", "kitchen", "passage"].find((id) => {
        const r = rooms.find((x) => x.id === id)?.box;
        return r && ((near(r[0], box[2]) && overlap(r[1], r[3], box[1], box[3]) >= 1.1) || (near(r[3], box[1]) && overlap(r[0], r[2], box[0], box[2]) >= 1.1));
      });
      if (beside) links.push({ a: beside, b: "garage", way: "door" });
    }
    return { rooms, links };
  });
  const layout: Layout = { floors, cost: costOf(best), brief: { ...brief, garage: "left" } };
  return brief.garage === "right" ? mirrored(layout) : layout;
};

/* ---------- Walls, doors and windows ---------- */

type Edge = { up: boolean; at: number; from: number; to: number; rooms: string[] };

/** The sides of all rooms, cut wherever another room begins, with the rooms on either side */
const edgesOf = (rooms: PlacedRoom[]): Edge[] => {
  const all: Edge[] = [];
  for (const up of [true, false]) {
    const k = up ? 0 : 1;
    const sides = rooms.flatMap((r) => [k, k + 2].map((i) => ({ at: r.box[i], from: r.box[1 - k], to: r.box[3 - k], room: r.id })));
    const lines = sides.reduce<number[]>((list, s) => (list.some((v) => near(v, s.at)) ? list : [...list, s.at]), []);
    for (const at of lines) {
      const on = sides.filter((s) => near(s.at, at));
      const cuts = [...new Set(on.flatMap((s) => [s.from, s.to]).sort((a, b) => a - b).map((v) => Math.round(v * 1000) / 1000))];
      for (let i = 1; i < cuts.length; i++) {
        const [from, to] = [cuts[i - 1], cuts[i]];
        if (to - from < 0.01) continue;
        const beside = on.filter((s) => s.from < from + 0.006 && s.to > to - 0.006).map((s) => s.room);
        if (beside.length) all.push({ up, at, from, to, rooms: beside });
      }
    }
  }
  return all;
};
/** Touching pieces with the same rooms, or for outside walls the same room, as one */
const joined = (edges: Edge[], same: (a: Edge, b: Edge) => boolean) => {
  const out: Edge[] = [];
  for (const e of [...edges].sort((a, b) => Number(a.up) - Number(b.up) || a.at - b.at || a.from - b.from)) {
    const last = out.at(-1);
    if (last && last.up === e.up && near(last.at, e.at) && near(last.to, e.from) && same(last, e)) last.to = e.to; else out.push({ ...e });
  }
  return out;
};

const GLASS: Partial<Record<RoomKind, [width: number, most: number]>> = { living: [2.4, 3], bedroom: [1.8, 2], kitchen: [1.5, 1], bathroom: [0.6, 1], study: [1.5, 1], stairs: [0.9, 1], passage: [0.9, 1] };
interface Hole { edge: Edge; at: number; w: number; kind: Opening["kind"]; turn?: Opening["turn"] }

/** One floor as walls with openings, in metres */
const wallsOf = ({ rooms, links }: Layout["floors"][number]) => {
  const edges = edgesOf(rooms);
  const faces = joined(edges, (a, b) => a.rooms.length === b.rooms.length && a.rooms.every((r) => b.rooms.includes(r)));
  const roomOf = (id: string) => rooms.find((r) => r.id === id)!;
  const holes: Hole[] = [];
  const free = (e: Edge, at: number, w: number) => at - w / 2 > e.from + 0.1 && at + w / 2 < e.to - 0.1 && holes.every((h) => h.edge !== e || Math.abs(h.at - at) > (h.w + w) / 2 + 0.15);
  const outside = (id: string) => faces.filter((e) => e.rooms.length === 1 && e.rooms[0] === id).sort((a, b) => b.to - b.from - (a.to - a.from));
  const floorFront = Math.max(...rooms.map((r) => r.box[3]));
  /** Doors open into the room, with the hinge at the nearest corner so that the leaf ends up against a wall */
  const turnOf = (e: Edge, at: number, into: string): Opening["turn"] => {
    const { box } = roomOf(into);
    const right = e.up ? (box[0] + box[2]) / 2 < e.at : (box[1] + box[3]) / 2 > e.at;
    return ((at > (e.from + e.to) / 2 ? 1 : 0) + (right ? 2 : 0)) as Opening["turn"];
  };
  const isFront = (e: Edge) => !e.up && e.at > floorFront - 7 && near(e.at, roomOf(e.rooms[0]).box[3]);

  for (const { a, b, way } of links) {
    if (b === null) {
      const list = outside(a);
      if (way === "car") { const e = list.find(isFront)!; holes.push({ edge: e, at: (e.from + e.to) / 2, w: e.to - e.from > 5 ? 4.8 : 2.6, kind: "door" }); continue; }
      const e = way === "front" ? list.find(isFront) ?? list[0] : list.find((x) => !isFront(x));
      // A narrow kitchen needs its wall for a window
      if (!e || (way === "back" && e.to - e.from < 2.4)) continue;
      // Beside a corner, so that a wide window has room next to it. The front door goes to the side of the passage.
      const w = way === "front" ? 1 : 0.9;
      const hall = rooms.find((r) => r.kind === "passage");
      const late = hall ? (hall.box[e.up ? 1 : 0] + hall.box[e.up ? 3 : 2]) / 2 > (e.from + e.to) / 2 : way === "front";
      const at = late === (way === "front") ? e.to - w / 2 - 0.45 : e.from + w / 2 + 0.45;
      holes.push({ edge: e, at, w, kind: "door", turn: turnOf(e, at, a) });
      continue;
    }
    const e = faces.filter((x) => x.rooms.includes(a) && x.rooms.includes(b)).sort((x, y) => y.to - y.from - (x.to - x.from))[0];
    if (!e) continue;
    const long = e.to - e.from;
    const bath = roomOf(b).kind === "bathroom";
    if (way === "gap") { const w = Math.min(roomOf(b).kind === "kitchen" ? 2.2 : 1.05, long - 0.3); holes.push({ edge: e, at: (e.from + e.to) / 2, w, kind: "gap" }); continue; }
    const w = Math.min(bath ? 0.76 : 0.86, long - 0.26);
    // Near the corner, so that the walls stay free for a bed and a wardrobe
    const at = long < 1.6 ? (e.from + e.to) / 2 : e.from + w / 2 + 0.25;
    holes.push({ edge: e, at, w, kind: "door", turn: turnOf(e, at, roomOf(b).kind === "garage" ? a : b) });
  }
  for (const r of rooms) {
    const glass = GLASS[r.kind];
    if (!glass) continue;
    let left = glass[1];
    for (const e of outside(r.id)) {
      if (!left) break;
      const doors = holes.filter((h) => h.edge === e);
      const [from, to] = doors.reduce(([p, q], h) => (h.at - p > q - h.at ? [p, h.at - h.w / 2 - 0.1] : [h.at + h.w / 2 + 0.1, q]), [e.from, e.to]);
      const w = Math.min(glass[0], (to - from) * 0.62);
      if (w < Math.min(0.5, glass[0]) || (r.kind === "passage" && e.to - e.from > 2)) continue;
      if (free(e, (from + to) / 2, w)) { holes.push({ edge: e, at: (from + to) / 2, w, kind: "window" }); left--; }
    }
  }
  const walls = joined(edges, (a, b) => (a.rooms.length === 1) === (b.rooms.length === 1));
  return walls.map((e) => ({
    a: (e.up ? [e.at, e.from] : [e.from, e.at]) as [number, number], b: (e.up ? [e.at, e.to] : [e.to, e.at]) as [number, number], t: e.rooms.length === 1 ? OUTER : INNER,
    openings: holes.filter((h) => h.edge.up === e.up && near(h.edge.at, e.at) && h.at > e.from && h.at < e.to).map(({ at, w, kind, turn }): Opening => ({ at: at - e.from, w, kind, ...(turn === undefined ? {} : { turn }) })),
  }));
};

const CM = 100;
/** The plan in the form the 3D house, the drawing and the list of materials work with. `plot` is the stand, in the same metres as the rooms. */
export const housePlanOf = (layout: Layout, plot?: Plot): HousePlan => {
  const boxes = layout.floors.flatMap((f) => f.rooms.map((r) => r.box));
  const [x0, y0] = [Math.min(...boxes.map((b) => b[0])) - 0.6, Math.min(...boxes.map((b) => b[1])) - 0.6];
  const [x1, y1] = [Math.max(...boxes.map((b) => b[2])) + 0.6, Math.max(...boxes.map((b) => b[3])) + 0.6];
  const p = ([x, y]: [number, number]): [number, number] => [(x - x0) * CM, (y - y0) * CM];
  const feet = (x: number, y: number): [number, number] => [toFeet(x - x0), toFeet(y - y0)];
  return {
    sized: true,
    ...(plot && { plot: { ...plot, corners: plot.corners.map(([x, y]) => feet(x, y)), later: plot.later && [...feet(plot.later[0], plot.later[1]), ...feet(plot.later[2], plot.later[3])] as const } as Plot }),
    floors: layout.floors.map((floor): FloorPlan => ({
      feet: toFeet(1) / CM, at: [0, 0], w: (x1 - x0) * CM, h: (y1 - y0) * CM, picture: "",
      walls: wallsOf(floor).map((w): PlanWall => ({ a: p(w.a), b: p(w.b), t: w.t * CM, openings: w.openings.map((o) => ({ ...o, at: o.at * CM, w: o.w * CM })) })),
      names: floor.rooms.map((r) => { const [x, y] = p([(r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2]); return { x, y, kind: r.kind }; }),
    })),
  };
};

/* ---------- What a house of some size usually has ---------- */

/** Square metres of a comfortable house with this many bedrooms, on all floors together, without a garage */
export const usualArea = (beds: number, floors = 1) => [42, 42, 64, 98, 138, 178, 215, 250][Math.min(7, Math.max(1, beds))] * (floors > 1 ? 1.14 : 1) + (floors > 1 ? Math.max(0, 4 - beds) * 14 : 0);
/** From front to back, when only the front is known */
export const usualDepth = (width: number, floors = 1) => Math.min(floors > 1 ? 10 : 10.5, Math.max(floors > 1 ? 8 : 7.5, width * (floors > 1 ? 0.8 : 0.72)));
export const usualBaths = (beds: number, floors = 1) => Math.max(beds > 4 ? 3 : beds > 2 ? 2 : 1, floors > 1 ? 2 : 1);
export const usualBeds = (area: number, floors = 1) => { let beds = 1; while (beds < 7 && area > (usualArea(beds, floors) + usualArea(beds + 1, floors)) / 2) beds++; return beds; };

/** The same house with left and right changed over */
export const mirrored = (layout: Layout): Layout => {
  const w = layout.brief.width - OUTER;
  return {
    ...layout, brief: { ...layout.brief, garage: layout.brief.garage === "right" ? "left" : "right" },
    floors: layout.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, box: [w - r.box[2], r.box[1], w - r.box[0], r.box[3]] as Box })) })),
  };
};

const made = new Map<string, Layout | null>();
/** The best plan for a size. When that many rooms don't fit, it goes down to the most that do. */
export const bestLayout = (brief: Brief): Layout | null => {
  const key = JSON.stringify([brief.width, brief.depth, brief.floors, brief.beds, brief.baths, brief.cars, brief.garage, brief.inFront]);
  if (made.has(key)) return made.get(key)!;
  let found: Layout | null = null;
  for (let beds = brief.beds; beds > 0 && !found; beds--) for (let baths = Math.min(brief.baths, usualBaths(beds, brief.floors) + 1); baths > 0 && !found; baths--) found = layoutOf({ ...brief, beds, baths });
  if (made.size > 60) made.clear();
  made.set(key, found);
  return found;
};

/** The best plan for a size, or for the next larger size that has one: stairs and two rows of rooms need some space */
export const nearLayout = (brief: Brief): Layout | null => {
  for (let more = 0; more <= 10; more++) for (let i = 0; i <= more; i++) {
    const [width, depth] = [brief.width + i * 0.5, brief.depth + (more - i) * 0.5];
    if (Math.min(width, depth) > LAYOUT.deep || Math.max(width, depth) > LAYOUT.most) continue;
    const found = bestLayout({ ...brief, width, depth });
    if (found) return found;
  }
  return null;
};
