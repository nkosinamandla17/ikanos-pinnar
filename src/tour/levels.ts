import { grow, roomsOf, shapeOf, type FoundRoom, type PlanWall, type RoomKind, type Shape } from "@/lib/floor-plan";
import { areasOf, type Area } from "@/lib/outline";

/** The floors of a house as solid shapes, and how they sit on each other. In feet; the bottom of the drawing faces +z. */

export interface PlanFloor {
  walls: PlanWall[];
  /** What each room is, by a spot inside it */
  rooms: { x: number; y: number; kind: RoomKind }[];
}
/** What is at a spot: outdoors, a veranda or balcony, inside a wall, or indoors */
export type Zone = "out" | "porch" | "wall" | "in";
export interface Level {
  walls: PlanWall[];
  shape: Shape;
  areas: Area[];
  rooms: (FoundRoom & { kind: RoomKind })[];
  ids: Uint8Array;
  zone: (x: number, z: number) => Zone;
  /** Whether the floor covers a spot */
  has: (x: number, z: number) => boolean;
}

export const levelOf = ({ walls, rooms: named }: PlanFloor): Level => {
  const shape = shapeOf(walls);
  const { rooms, ids } = roomsOf(shape);
  const cell = (x: number, z: number) => {
    const [i, j] = [Math.floor((x - shape.x0) / shape.cell), Math.floor((z - shape.y0) / shape.cell)];
    return i < 0 || j < 0 || i >= shape.w || j >= shape.h ? -1 : j * shape.w + i;
  };
  const kinds = rooms.map((r): RoomKind => named.find((n) => { const c = cell(n.x, n.y); return c >= 0 && ids[c] === r.id; })?.kind ?? "bedroom");
  const porches = new Set(rooms.filter((_, i) => kinds[i] === "balcony").map((r) => r.id));
  const has = (x: number, z: number) => { const c = cell(x, z); return c >= 0 && shape.d[c] !== 2; };
  return {
    walls, shape, areas: areasOf(shape), rooms: rooms.map((r, i) => ({ ...r, kind: kinds[i] })), ids, has,
    zone: (x, z) => { const c = cell(x, z); return c < 0 || shape.d[c] === 2 ? "out" : shape.d[c] === 1 ? "wall" : porches.has(ids[c]) ? "porch" : "in"; },
  };
};

/** The parts of one floor that another doesn't cover. Strips narrower than about a metre are left out: they come from walls that don't quite line up. */
export const beyond = (a: Level, b: Level): Area[] => {
  const { x0, y0, cell: c, w: m, h: n } = a.shape;
  const cell = 0.5;
  const [w, h] = [Math.ceil((m * c) / cell) + 4, Math.ceil((n * c) / cell) + 4];
  const [ox, oy] = [x0 - cell * 2, y0 - cell * 2];
  const free = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, z] = [ox + (i + 0.5) * cell, oy + (j + 0.5) * cell]; free[j * w + i] = a.has(x, z) && !b.has(x, z) ? 1 : 0; }
  const shrunk = grow(free.map((v) => 1 - v), w, h, 3).map((v) => 1 - v);
  const open = grow(shrunk, w, h, 3);
  if (!open.includes(1)) return [];
  return areasOf({ x0: ox, y0: oy, cell, w, h, d: open.map((v) => (v ? 0 : 2)), inside: 0, solid: 0 });
};

/** Runs along the edge of some rectangles where `is` holds, tested just outside the edge */
export const edgeRuns = (edges: { from: [number, number]; to: [number, number]; out: [number, number] }[], is: (x: number, z: number) => boolean) => edges.flatMap(({ from, to, out }) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.max(1, Math.round(long / 0.5));
  const at = (k: number): [number, number] => [from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps];
  const runs: { from: [number, number]; to: [number, number]; out: [number, number] }[] = [];
  let start = -1;
  for (let k = 0; k <= steps; k++) {
    const mid = at(k + 0.5);
    const ok = k < steps && is(mid[0] + out[0] * 1.2, mid[1] + out[1] * 1.2);
    if (ok && start < 0) start = k;
    if (!ok && start >= 0) { if (k - start > 2) runs.push({ from: at(start), to: at(k), out }); start = -1; }
  }
  return runs;
});
