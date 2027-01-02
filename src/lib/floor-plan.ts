export type Kind = "door" | "window" | "gap";
/** `at` is the middle of the opening, measured along the wall from `a`. `turn` adds 1 if the hinge is at the far end, and 2 if it opens to the right of someone walking from `a` to `b`. */
export interface Opening { at: number; w: number; kind: Kind; turn?: 0 | 1 | 2 | 3 }
/** A wall from the middle of one end to the middle of the other */
export interface PlanWall { a: [number, number]; b: [number, number]; t: number; openings: Opening[] }

export const lengthOf = (w: PlanWall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);

/** The plan as small squares: 0 floor, 1 wall, 2 outdoors. `x0`, `y0` is its corner and `cell` the size of a square. */
export interface Shape { x0: number; y0: number; cell: number; w: number; h: number; d: Uint8Array; /** Area of the building and of its walls */ inside: number; solid: number }

const boxOf = (walls: PlanWall[]) => {
  const xs = walls.flatMap((w) => [w.a[0], w.b[0]]);
  const ys = walls.flatMap((w) => [w.a[1], w.b[1]]);
  const t = Math.max(...walls.map((w) => w.t));
  return { x0: Math.min(...xs) - t / 2, y0: Math.min(...ys) - t / 2, x1: Math.max(...xs) + t / 2, y1: Math.max(...ys) + t / 2, t };
};

/** Grows (or shrinks) everything marked by `r` squares in all directions */
export const grow = (from: Uint8Array, w: number, h: number, r: number) => {
  let d = from;
  for (const [n, m, step, jump] of [[h, w, 1, w], [w, h, w, 1]]) {
    const out = new Uint8Array(d.length);
    for (let j = 0; j < n; j++) {
      let last = -1e9;
      for (let i = 0; i < m; i++) { if (d[j * jump + i * step]) last = i; if (i - last <= r) out[j * jump + i * step] = 1; }
      last = 1e9;
      for (let i = m - 1; i >= 0; i--) { if (d[j * jump + i * step]) last = i; if (last - i <= r) out[j * jump + i * step] = 1; }
    }
    d = out;
  }
  return d;
};

/**
 * Works out what is indoors. Doors and windows count as closed, and so do gaps in the outside walls of up to about a metre.
 * A wider opening, of up to about 3 metres, is closed too when it would leave a whole room out in the open.
 */
export const shapeOf = (walls: PlanWall[], squares = 260, wide = true): Shape => {
  if (!walls.length) return { x0: 0, y0: 0, cell: 1, w: 0, h: 0, d: new Uint8Array(), inside: 0, solid: 0 };
  const box = boxOf(walls);
  const cell = Math.max(box.x1 - box.x0, box.y1 - box.y0) / squares;
  const reach = [2.4, ...(wide ? [6.4] : [])].map((n) => Math.max(1, Math.round((box.t * n) / cell)));
  const edge = Math.max(...reach) + 2;
  const [x0, y0] = [box.x0 - edge * cell, box.y0 - edge * cell];
  const [w, h] = [Math.ceil((box.x1 - box.x0) / cell) + edge * 2, Math.ceil((box.y1 - box.y0) / cell) + edge * 2];
  const wall = new Uint8Array(w * h);
  for (const { a, b, t } of walls) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const half = Math.max(t / 2, cell * 0.75);
    const [lx, hx] = [Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half];
    const [ly, hy] = [Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half];
    for (let y = Math.max(0, Math.floor((ly - y0) / cell)); y < h && y0 + y * cell < hy; y++) for (let x = Math.max(0, Math.floor((lx - x0) / cell)); x < w && x0 + x * cell < hx; x++) {
      const [px, py] = [x0 + (x + 0.5) * cell - a[0], y0 + (y + 0.5) * cell - a[1]];
      const along = px * ux + py * uy;
      if (along >= -half && along <= len + half && Math.abs(px * uy - py * ux) <= half) wall[y * w + x] = 1;
    }
  }
  // Pour in from the edge with the walls made thicker, so narrow gaps don't let it through, then give back what they covered
  const [first, second] = reach.map((r) => {
    const thick = grow(wall, w, h, r);
    const out = new Uint8Array(w * h);
    const queue = [0];
    out[0] = 1;
    while (queue.length) {
      const i = queue.pop()!;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < out.length && !out[j] && !thick[j]) { out[j] = 1; queue.push(j); }
    }
    const outdoors = grow(out, w, h, r);
    let indoors = 0;
    for (let i = 0; i < outdoors.length; i++) if (!outdoors[i]) indoors++;
    return { outdoors, indoors };
  });
  const { outdoors } = second && second.indoors > first.indoors * 1.07 ? second : first;
  const d = new Uint8Array(w * h);
  let [inside, solid] = [0, 0];
  for (let i = 0; i < d.length; i++) {
    d[i] = wall[i] ? 1 : outdoors[i] ? 2 : 0;
    if (d[i] !== 2) inside++;
    if (d[i] === 1) solid++;
  }
  return { x0, y0, cell, w, h, d, inside: inside * cell * cell, solid: solid * cell * cell };
};

/* ---------- Rooms ---------- */

export const ROOMS = { living: "Living room", bedroom: "Bedroom", kitchen: "Kitchen", bathroom: "Bathroom", passage: "Passage", garage: "Garage", study: "Study", store: "Store", stairs: "Stairs", balcony: "Veranda or balcony" } as const;
export type RoomKind = keyof typeof ROOMS;
/** A room, with a spot well inside it, its area, and its squares in the shape */
export interface FoundRoom { x: number; y: number; area: number; id: number; /** Its shorter and longer side at that spot */ slim: number; long: number }

/** Floor closed in by walls. `ids` gives the room number of each square, from 1, or 0. */
export const roomsOf = (shape: Shape): { rooms: FoundRoom[]; ids: Uint8Array } => {
  const { w, h, d, cell, x0, y0 } = shape;
  const ids = new Uint8Array(w * h);
  const rooms: FoundRoom[] = [];
  const least = shape.inside * 0.004;
  for (let start = 0; start < d.length && rooms.length < 200; start++) {
    if (d[start] || ids[start]) continue;
    const id = rooms.length + 1;
    const list = [start];
    ids[start] = id;
    for (let n = 0; n < list.length; n++) {
      const i = list[n];
      for (const j of [i - 1, i + 1, i - w, i + w]) if (d[j] === 0 && !ids[j]) { ids[j] = id; list.push(j); }
    }
    const area = list.length * cell * cell;
    if (area < least) { for (const i of list) ids[i] = 255; continue; }
    // The spot furthest from any wall: near the middle, but never outside an L-shaped room
    let [best, spot, slim, long] = [-1, start, 0, 0];
    const free = (i: number, step: number) => { let n = 0; for (let j = i; ids[j] === id; j += step) n++; return n; };
    for (let n = 0; n < list.length; n += Math.max(1, Math.floor(list.length / 400))) {
      const i = list[n];
      const [l, r, u, b] = [free(i, -1), free(i, 1), free(i, -w), free(i, w)];
      const [across, down] = [Math.min(l, r), Math.min(u, b)];
      const score = Math.min(across, down) * 4 + Math.max(across, down);
      if (score > best) { best = score; spot = i; [slim, long] = [l + r - 1, u + b - 1].map((s) => s * cell).sort((p, q) => p - q); }
    }
    rooms.push({ id, area, slim, long, x: x0 + ((spot % w) + 0.5) * cell, y: y0 + (Math.floor(spot / w) + 0.5) * cell });
  }
  for (let i = 0; i < ids.length; i++) if (ids[i] === 255) ids[i] = 0;
  return { rooms, ids };
};

/** What a room called this on the drawing is */
export const kindOf = (words: string): RoomKind | null => {
  const t = words.toLowerCase();
  const found = ([
    ["bathroom", /bath|toilet|shower|en.?suite|\bw\.?c\b|cloak|ablution/], ["bedroom", /bed/], ["kitchen", /kitchen|scullery|pantry/],
    ["garage", /garage|car ?port|parking/], ["balcony", /balcon|verand|patio|terrace|porch|stoep|lanai|sit ?out|\bdeck\b/], ["stairs", /stair/], ["passage", /passage|hall|corridor|lobby|entrance|foyer|landing/], ["study", /study|office|library/],
    ["store", /store|laundry|utility|linen|closet/], ["living", /lounge|living|dining|family|sitting|\btv\b/],
  ] as [RoomKind, RegExp][]).find(([, look]) => look.test(t));
  return found ? found[0] : null;
};

/** Whether an opening leads outdoors */
export const isOutside = (shape: Shape, w: PlanWall, at: number) => {
  const len = lengthOf(w) || 1;
  const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
  const off = w.t / 2 + shape.cell * 2;
  return [1, -1].some((s) => {
    const [i, j] = [Math.floor((w.a[0] + ux * at - uy * off * s - shape.x0) / shape.cell), Math.floor((w.a[1] + uy * at + ux * off * s - shape.y0) / shape.cell)];
    return i < 0 || j < 0 || i >= shape.w || j >= shape.h || shape.d[j * shape.w + i] === 2;
  });
};
/** Rooms within reach of a spot on a wall */
const near = ({ x0, y0, cell, w }: Shape, ids: Uint8Array, x: number, y: number) => {
  const r = 1.4;
  return [[r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => ids[Math.floor((y + dy - y0) / cell) * w + Math.floor((x + dx - x0) / cell)]).filter(Boolean);
};
/** How much of the way around a room is an outside wall */
const edgeShare = ({ w, d, cell }: Shape, ids: Uint8Array, { id }: FoundRoom) => {
  const reach = Math.ceil(1.6 / cell);
  let [edge, out] = [0, 0];
  for (let i = 0; i < ids.length; i++) if (ids[i] === id) for (const step of [1, -1, w, -w]) if (ids[i + step] !== id) { edge++; for (let n = 1; n <= reach; n++) if (d[i + step * n] === 2) { out++; break; } }
  return out / (edge || 1);
};
/** A first guess from the size and shape of each room and its outside doors, for people to correct. In feet. */
export const guessKinds = (shape: Shape, { rooms, ids }: { rooms: FoundRoom[]; ids: Uint8Array }, walls: PlanWall[], upstairs = false): RoomKind[] => {
  const [wide, back] = [new Set<number>(), new Set<number>()];
  /** Doors into each room */
  const ways = new Map<number, number>();
  /** Rooms joined by a wide opening without a door */
  const joined: number[][] = [];
  for (const w of walls) for (const o of w.openings) {
    if (o.kind === "window" || (o.kind === "gap" && o.w < 3)) continue;
    const len = lengthOf(w) || 1;
    const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const sides = [1, -1].map((k) => {
      const r = k * (w.t / 2 + shape.cell * 2);
      const [i, j] = [Math.floor((w.a[0] + ux * o.at - uy * r - shape.x0) / shape.cell), Math.floor((w.a[1] + uy * o.at + ux * r - shape.y0) / shape.cell)];
      return i < 0 || j < 0 || i >= shape.w || j >= shape.h || shape.d[j * shape.w + i] === 2 ? -1 : ids[j * shape.w + i];
    });
    if (o.kind === "gap") { if (Math.min(...sides) > 0 && sides[0] !== sides[1]) joined.push(sides); }
    else if (sides.includes(-1)) (o.w > 7 && !upstairs ? wide : back).add(Math.max(...sides));
    else for (const id of sides) ways.set(id, (ways.get(id) ?? 0) + 1);
  }
  const kinds = rooms.map((r): RoomKind => (wide.has(r.id) ? "garage" : r.slim < 6 && r.long > r.slim * 2.6 && r.area > 24 && r.area < r.slim * r.long * 1.6 ? "passage" : r.area < 16 ? "store" : r.area < 72 ? "bathroom" : "bedroom"));
  /** Picks the smallest or largest of the rooms still called bedrooms */
  const pick = (kind: RoomKind, order: 1 | -1, fits: (r: FoundRoom) => boolean = () => true) => {
    const n = rooms.map((r, i) => ({ r, i })).filter(({ r, i }) => kinds[i] === "bedroom" && fits(r)).sort((a, b) => (a.r.area - b.r.area) * order)[0]?.i;
    if (n !== undefined) kinds[n] = kind;
  };
  // Few houses have more than two bathrooms
  kinds.map((k, i) => ({ k, i })).filter(({ k }) => k === "bathroom").sort((a, b) => rooms[b.i].area - rooms[a.i].area).slice(2).forEach(({ i }) => { kinds[i] = "store"; });
  const left = () => kinds.filter((k) => k === "bedroom").length;
  // Nobody sleeps in a room that has no door
  const share = () => { for (const pair of joined) { const [a, b] = pair.map((id) => rooms.findIndex((r) => r.id === id)); for (const [p, q] of [[a, b], [b, a]]) if (["living", "passage"].includes(kinds[p]) && kinds[q] === "bedroom" && rooms[q].area > 90) kinds[q] = "living"; } };
  if (upstairs) {
    // A narrow strip along the edge of the house without windows is a balcony
    const windows = new Set(walls.flatMap((w) => w.openings.filter((o) => o.kind === "window").map((o) => { const len = lengthOf(w) || 1; return [w.a[0] + ((w.b[0] - w.a[0]) / len) * o.at, w.a[1] + ((w.b[1] - w.a[1]) / len) * o.at]; })).flatMap(([x, y]) => near(shape, ids, x, y)));
    rooms.forEach((r, i) => { if (r.slim < 7 && r.long > r.slim * 1.7 && r.area > 14 && ways.has(r.id) && !windows.has(r.id) && edgeShare(shape, ids, r) > 0.34) kinds[i] = "balcony"; });
    // Upstairs is mostly bedrooms. The room that several others open into is the landing.
    pick(rooms.some((r) => r.area > 190 && (ways.get(r.id) ?? 0) > 2) ? "living" : "passage", -1, (r) => (ways.get(r.id) ?? 0) > 2);
    if (!kinds.includes("bathroom") && left() > 1) pick("bathroom", 1, (r) => r.area < 115);
    share();
    return kinds;
  }
  pick("living", -1);
  share();
  if (!kinds.includes("bathroom") && left() > 1) pick("bathroom", 1, (r) => r.area < 115);
  if (left() > 1 && rooms.some((r, i) => kinds[i] === "bedroom" && back.has(r.id))) pick("kitchen", 1, (r) => back.has(r.id));
  else if (left() > 2) pick("kitchen", 1);
  return kinds;
};

/* ---------- A whole house ---------- */

type Point = [number, number];
/** One floor, as read from a drawing */
export interface FloorPlan {
  walls: PlanWall[];
  /** Feet for each point of the picture. The walls are in points. */
  feet: number;
  /** Where the corner of the picture lies in the house, in feet, so the floors stand in the right place on each other */
  at: Point;
  /** Size of the picture, and a small copy of it to check the walls against */
  w: number;
  h: number;
  picture: string;
  /** What people said a room is, by a spot inside it */
  names: { x: number; y: number; kind: RoomKind }[];
}
/** The stand a house is on, in feet, in the same place as its floors. The road lies along the front. */
export interface Plot {
  corners: Point[];
  /** The side along the road, from this corner to the next one */
  road: number;
  /** A second road, when the stand is on a corner */
  beside: "left" | "right" | null;
  /** Left, back, right and front of the place kept for the main house, when this is a small one to start with */
  later: [number, number, number, number] | null;
}
/** The floors of a house, from the ground up */
export interface HousePlan {
  floors: FloorPlan[];
  /** Only when someone told us the size of their stand */
  plot?: Plot;
  /** Someone typed the real width, so the size is no longer a guess */
  sized?: boolean;
  /** Feet for each point of the sheet the floors came from, to add another floor from it at the same scale */
  sheet?: number;
}
export const FLOORS = ["Ground floor", "First floor", "Second floor"];

const isPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isFloorPlan = (v: unknown): v is FloorPlan => {
  const p = v as FloorPlan;
  return !!p && [p.feet, p.w, p.h].every((n) => Number.isFinite(n) && n > 0) && isPoint(p.at) && typeof p.picture === "string" && Array.isArray(p.names) && p.names.every((n) => n && n.kind in ROOMS && Number.isFinite(n.x) && Number.isFinite(n.y))
    && Array.isArray(p.walls) && p.walls.every((w) => w && isPoint(w.a) && isPoint(w.b) && w.t > 0 && Array.isArray(w.openings) && w.openings.every((o) => o && ["door", "window", "gap"].includes(o.kind) && Number.isFinite(o.at) && o.w > 0));
};
/** 1,100 feet is the longest side of a stand people can type, and a little more */
const isPlot = (v: unknown): v is Plot => {
  const p = v as Plot;
  return !!p && Array.isArray(p.corners) && p.corners.length > 2 && p.corners.length < 25 && p.corners.every((c) => isPoint(c) && c.every((n) => Math.abs(n) < 1500)) && p.corners[p.road] !== undefined
    && (p.beside === null || p.beside === "left" || p.beside === "right") && (p.later === null || (Array.isArray(p.later) && p.later.length === 4 && p.later.every(Number.isFinite)));
};
export const isHousePlan = (v: unknown): v is HousePlan => {
  const h = v as HousePlan;
  return !!h && Array.isArray(h.floors) && h.floors.length > 0 && h.floors.length <= FLOORS.length && h.floors.every(isFloorPlan) && (h.plot === undefined || isPlot(h.plot));
};
/** The same stand somewhere else */
export const movedPlot = ({ corners, later, ...rest }: Plot, [x, y]: Point): Plot => ({ ...rest, corners: corners.map(([a, b]): Point => [a + x, b + y]), later: later && [later[0] + x, later[1] + y, later[2] + x, later[3] + y] });
/** Makes the whole house larger or smaller. Its stand keeps its size, and stays around the middle of the house. */
export const resized = (house: HousePlan, k: number): HousePlan => {
  const middle = house.plot && middleOf(house.floors.flatMap(inFeet));
  return { ...house, sheet: house.sheet && house.sheet * k, ...(house.plot && middle && { plot: movedPlot(house.plot, [middle[0] * (k - 1), middle[1] * (k - 1)]) }), floors: house.floors.map((f) => ({ ...f, feet: f.feet * k, at: [f.at[0] * k, f.at[1] * k] })) };
};
/** The same layout again for the floor above. Doors that lead outside become windows there. */
export const copyAbove = (floor: FloorPlan): FloorPlan => {
  const shape = shapeOf(floor.walls);
  return { ...floor, names: [], walls: floor.walls.map((w) => ({ ...w, openings: w.openings.map(({ at, w: wide, kind, turn }) => (kind === "door" && isOutside(shape, w, at) ? { at, w: wide, kind: "window" as const } : { at, w: wide, kind, ...(turn === undefined ? {} : { turn }) })) })) };
};
/** Plans saved before houses could have different floors held one drawing and how often to repeat it */
export const fromOldPlan = (v: unknown): HousePlan | null => {
  const old = v as FloorPlan & { floors: number; sized?: boolean };
  const floor = old && { walls: old.walls, feet: old.feet, at: [0, 0], w: old.w, h: old.h, picture: old.picture, names: old.names };
  const house = floor && { floors: Array.from({ length: Math.min(FLOORS.length, old.floors || 1) }, () => floor), sized: old.sized };
  return isHousePlan(house) ? house : null;
};

/** The walls of a floor in feet, where they stand in the house */
export const inFeet = ({ walls, feet, at }: Pick<FloorPlan, "walls" | "feet" | "at">): PlanWall[] => {
  const move = (p: Point): Point => [p[0] * feet + at[0], p[1] * feet + at[1]];
  return walls.map((w) => ({ a: move(w.a), b: move(w.b), t: Math.min(1.5, Math.max(0.36, w.t * feet)), openings: w.openings.map((o) => ({ ...o, at: o.at * feet, w: o.w * feet })) }));
};
/** The middle of everything built with these walls */
export const middleOf = (walls: PlanWall[]): Point => { if (!walls.length) return [0, 0]; const b = boxOf(walls); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
export const moved = (walls: PlanWall[], [dx, dy]: Point): PlanWall[] => walls.map((w) => ({ ...w, a: [w.a[0] + dx, w.a[1] + dy], b: [w.b[0] + dx, w.b[1] + dy] }));

/** Outside measurements: across and down the picture */
export const spanOf = (walls: PlanWall[]) => { if (!walls.length) return [0, 0]; const b = boxOf(walls); return [b.x1 - b.x0, b.y1 - b.y0]; };

/** Feet for each point, judged by the doors: an ordinary one is about 0.85 m wide. Without doors, by brick walls of 230 mm. */
export const guessScale = (walls: PlanWall[], wide = Math.max(...spanOf(walls))) => {
  const doors = walls.flatMap((w) => w.openings).filter((o) => o.kind === "door" && o.turn !== undefined).map((o) => o.w).sort((a, b) => a - b);
  const thick = walls.map((w) => w.t).sort((a, b) => b - a);
  const guess = doors.length > 1 ? 2.79 / doors[doors.length >> 1] : 0.755 / (thick[Math.floor(thick.length * 0.25)] || 1);
  return Math.min(150 / wide, Math.max(13 / wide, guess));
};

/* ---------- One floor on another ---------- */

interface Line { at: number; from: number; to: number; out: number }
/** Walls that run up or across the drawing. Outside walls count for more, because they usually stand on each other. */
const linesOf = (walls: PlanWall[]) => {
  const box = walls.length ? boxOf(walls) : { x0: 0, y0: 0, x1: 0, y1: 0, t: 0 };
  const [ups, levels]: [Line[], Line[]] = [[], []];
  for (const { a, b, t } of walls) {
    const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    if (Math.min(dx, dy) > 0.12 * Math.max(dx, dy)) continue;
    const up = dy > dx;
    const k = up ? 0 : 1;
    const at = (a[k] + b[k]) / 2;
    const edge = Math.min(at - (up ? box.x0 : box.y0), (up ? box.x1 : box.y1) - at) < t * 1.5;
    (up ? ups : levels).push({ at, from: Math.min(a[1 - k], b[1 - k]), to: Math.max(a[1 - k], b[1 - k]), out: edge ? 2 : 1 });
  }
  return { ups, levels };
};

/** How to move an upper floor so that its walls stand on the walls below. `fit` is the share of them that do. Both in feet. */
export const lineUp = (lower: PlanWall[], upper: PlanWall[]): { by: Point; fit: number } => {
  const [low, high] = [linesOf(lower), linesOf(upper)];
  const middle: Point = [middleOf(lower)[0] - middleOf(upper)[0], middleOf(lower)[1] - middleOf(upper)[1]];
  const total = [...high.ups, ...high.levels].reduce((s, l) => s + (l.to - l.from) * l.out, 0);
  if (!total || !low.ups.length) return { by: middle, fit: 0 };
  /** The moves that would bring the most walls into line in one direction */
  const moves = (from: Line[], to: Line[], near: number) => {
    const all = from.flatMap((p) => to.map((q) => ({ d: q.at - p.at, n: Math.min(p.to - p.from, q.to - q.from) * p.out * q.out }))).filter((m) => Math.abs(m.d - near) < 25);
    const best = all.map((m) => { const mates = all.filter((o) => Math.abs(o.d - m.d) < 0.6); const n = mates.reduce((s, o) => s + o.n, 0); return { d: mates.reduce((s, o) => s + o.d * o.n, 0) / (n || 1), n }; }).sort((a, b) => b.n - a.n);
    const out: number[] = [near];
    for (const { d } of best) { if (out.length > 14) break; if (out.every((o) => Math.abs(o - d) > 0.4)) out.push(d); }
    return out;
  };
  let best = { by: middle, fit: 0, score: -1 };
  for (const dx of moves(high.ups, low.ups, middle[0])) for (const dy of moves(high.levels, low.levels, middle[1])) {
    const over = (list: Line[], on: Line[], side: number, end: number) => list.reduce((s, p) => {
      const near = on.filter((q) => Math.abs(q.at - p.at - side) < 0.75);
      const covered = near.reduce((n, q) => n + Math.max(0, Math.min(q.to, p.to + end) - Math.max(q.from, p.from + end)) * (q.out === p.out ? 1 : 0.6), 0);
      return s + Math.min(p.to - p.from, covered) * p.out;
    }, 0);
    const fit = (over(high.ups, low.ups, dx, dy) + over(high.levels, low.levels, dy, dx)) / total;
    const score = fit - Math.hypot(dx - middle[0], dy - middle[1]) * 0.002;
    if (score > best.score) best = { by: [dx, dy], fit, score };
  }
  return { by: best.by, fit: best.fit };
};

/** Puts a floor on the one below. A drawing from somewhere else may be to another scale, so then a few sizes are tried. */
export const standOn = (below: FloorPlan, floor: FloorPlan, resize = false): FloorPlan => {
  const lower = inFeet(below);
  const [w, d] = spanOf(lower);
  const [p, q] = spanOf(floor.walls);
  const sizes = [floor.feet, ...(resize ? [w / p, d / q].filter((f) => f > floor.feet * 0.7 && f < floor.feet * 1.4) : [])];
  const tries = sizes.map((feet, i) => { const { by, fit } = lineUp(lower, inFeet({ walls: floor.walls, feet, at: [0, 0] })); return { feet, at: by, fit: fit + (i ? 0 : 0.03) }; });
  const { feet, at } = tries.sort((a, b) => b.fit - a.fit)[0];
  return { ...floor, feet, at };
};
