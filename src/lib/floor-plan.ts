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
const grow = (from: Uint8Array, w: number, h: number, r: number) => {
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

export const ROOMS = { living: "Living room", bedroom: "Bedroom", kitchen: "Kitchen", bathroom: "Bathroom", passage: "Passage", garage: "Garage", study: "Study", store: "Store" } as const;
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
    ["garage", /garage|car ?port|parking/], ["passage", /passage|hall|corridor|lobby|entrance|foyer|landing/], ["study", /study|office|library/],
    ["store", /store|laundry|utility|linen|closet/], ["living", /lounge|living|dining|family|sitting|\btv\b/],
  ] as [RoomKind, RegExp][]).find(([, look]) => look.test(t));
  return found ? found[0] : null;
};

/** A first guess from the size and shape of each room and its outside doors, for people to correct. In feet. */
export const guessKinds = (shape: Shape, { rooms, ids }: { rooms: FoundRoom[]; ids: Uint8Array }, walls: PlanWall[]): RoomKind[] => {
  const [wide, back] = [new Set<number>(), new Set<number>()];
  for (const w of walls) for (const o of w.openings) {
    if (o.kind !== "door") continue;
    const len = lengthOf(w) || 1;
    const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const sides = [1, -1].map((k) => {
      const r = k * (w.t / 2 + shape.cell * 2);
      const [i, j] = [Math.floor((w.a[0] + ux * o.at - uy * r - shape.x0) / shape.cell), Math.floor((w.a[1] + uy * o.at + ux * r - shape.y0) / shape.cell)];
      return i < 0 || j < 0 || i >= shape.w || j >= shape.h || shape.d[j * shape.w + i] === 2 ? -1 : ids[j * shape.w + i];
    });
    if (sides.includes(-1)) (o.w > 7 ? wide : back).add(Math.max(...sides));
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
  pick("living", -1);
  if (!kinds.includes("bathroom") && left() > 1) pick("bathroom", 1, (r) => r.area < 115);
  if (left() > 1 && rooms.some((r, i) => kinds[i] === "bedroom" && back.has(r.id))) pick("kitchen", 1, (r) => back.has(r.id));
  else if (left() > 2) pick("kitchen", 1);
  return kinds;
};

/* ---------- A whole plan ---------- */

export interface FloorPlan {
  walls: PlanWall[];
  /** Feet for each point of the picture. The walls are in points. */
  feet: number;
  /** Size of the picture, and a small copy of it to check the walls against */
  w: number;
  h: number;
  picture: string;
  /** What people said a room is, by a spot inside it */
  names: { x: number; y: number; kind: RoomKind }[];
  floors: number;
  /** Someone typed the real width, so the size is no longer a guess */
  sized?: boolean;
}

const isPoint = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export const isFloorPlan = (v: unknown): v is FloorPlan => {
  const p = v as FloorPlan;
  return !!p && [p.feet, p.w, p.h, p.floors].every((n) => Number.isFinite(n) && n > 0) && p.floors <= 3 && typeof p.picture === "string" && Array.isArray(p.names) && p.names.every((n) => n && n.kind in ROOMS && Number.isFinite(n.x) && Number.isFinite(n.y))
    && Array.isArray(p.walls) && p.walls.every((w) => w && isPoint(w.a) && isPoint(w.b) && w.t > 0 && Array.isArray(w.openings) && w.openings.every((o) => o && ["door", "window", "gap"].includes(o.kind) && Number.isFinite(o.at) && o.w > 0));
};

/** The walls in feet, with the middle of the building at 0, 0 */
export const inFeet = ({ walls, feet }: Pick<FloorPlan, "walls" | "feet">) => {
  if (!walls.length) return { walls: [], x: 0, y: 0 };
  const box = boxOf(walls);
  const [x, y] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
  const at = (p: [number, number]): [number, number] => [(p[0] - x) * feet, (p[1] - y) * feet];
  return { x, y, walls: walls.map((w): PlanWall => ({ a: at(w.a), b: at(w.b), t: Math.min(1.5, Math.max(0.36, w.t * feet)), openings: w.openings.map((o) => ({ ...o, at: o.at * feet, w: o.w * feet })) })) };
};

/** Outside measurements in points: across and down the picture */
export const spanOf = (walls: PlanWall[]) => { if (!walls.length) return [0, 0]; const b = boxOf(walls); return [b.x1 - b.x0, b.y1 - b.y0]; };

/** Feet for each point, judged by the doors: an ordinary one is about 0.85 m wide. Without doors, by brick walls of 230 mm. */
export const guessScale = (walls: PlanWall[]) => {
  const doors = walls.flatMap((w) => w.openings).filter((o) => o.kind === "door" && o.turn !== undefined).map((o) => o.w).sort((a, b) => a - b);
  const thick = walls.map((w) => w.t).sort((a, b) => b - a);
  const wide = Math.max(...spanOf(walls));
  const guess = doors.length > 1 ? 2.79 / doors[doors.length >> 1] : 0.755 / (thick[Math.floor(thick.length * 0.25)] || 1);
  return Math.min(150 / wide, Math.max(13 / wide, guess));
};
