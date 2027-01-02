import * as THREE from "three";
import { ROOMS, lengthOf, type Kind, type PlanWall, type Plot, type RoomKind } from "@/lib/floor-plan";
import type { Design } from "@/lib/design";
import { depthAt, tilesOf, type Area } from "@/lib/outline";
import type { Wall } from "@/lib/plan";
import { coverOf, type RoofChoice } from "@/lib/roof";
import { VERANDA, ground, roofShape, type P3, type RoofShape, type RoofSize, type Side } from "@/lib/roof-shape";
import { showArea, toMetres } from "@/lib/units";
import { dispose, layFeet, lightFromGarden, scanned, solid } from "./assets";
import { BASE, STOREY, alongOf, decks, dress, fence, frontDoor, frontOf, kitOf, roofTop, slabs, undersides, type Hole, type Kit, type Rail, type Stretch } from "./facade";
import { buildTree, easel, foliage, interior } from "./house";
import { furnish, readyFurniture } from "./furnish";
import { beyond, edgeRuns, levelOf, type Level, type PlanFloor, type Zone } from "./levels";
import { THICK, buildSlopes, collector, plantedTop, type Collector } from "./roofs";
import { extentOf, layStand, sideMarks, treeSpots, wayOut, wayTo } from "./stand-ground";

/** A house built from the walls of a floor plan, one list for each floor. Sizes are in feet; the bottom of the drawing faces +z, towards the viewer. */
export interface PlanModel extends RoofChoice {
  /** From the ground up */
  floors: PlanFloor[];
  wall: Wall;
  design: Design;
  /** The stand it is on, around the middle of the house. Without one it gets a small garden. */
  plot?: Plot;
}

const HEAD = 7.4;
const YARD = 10;
const FOV = 26;

const FLOORING: Record<RoomKind, () => THREE.MeshStandardMaterial> = {
  living: () => scanned("tile", { until: "#d8d5cd", color: "#f3f0ea", roughness: 0.4 }),
  bedroom: () => scanned("oak", { until: "#c79a63", roughness: 0.6 }),
  kitchen: () => scanned("tile", { until: "#c4c6c4", color: "#dfe3e1", roughness: 0.45 }),
  bathroom: () => scanned("tile", { until: "#a9b2b5", color: "#b9c4c8", roughness: 0.35 }),
  passage: () => scanned("tile", { until: "#d8d5cd", color: "#f3f0ea", roughness: 0.4 }),
  stairs: () => scanned("tile", { until: "#d8d5cd", color: "#f3f0ea", roughness: 0.4 }),
  garage: () => scanned("render", { color: "#a7a8a6", roughness: 0.95 }),
  study: () => scanned("walnut", { until: "#76503a", roughness: 0.6 }),
  store: () => scanned("render", { color: "#b9b7b1", roughness: 0.95 }),
  balcony: () => scanned("tile", { until: "#a5a7a6", color: "#b9bab8", roughness: 0.8 }),
};

/** A flat piece lying at height y */
const lying = ([x0, z0, x1, z1]: Area, y: number) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);

/** What stands in an opening once its width and place are known. Upstairs, a door in an outside wall is a glass one that slides. */
type Fill = "door" | "double" | "garage" | "window" | "slide" | "open";
const fillOf = (kind: Kind, w: number, outside: boolean, upstairs: boolean): Fill => {
  if (kind === "window") return "window";
  if (upstairs && outside) return kind === "door" ? "slide" : "window";
  if (kind === "gap") return "open";
  return w > 7 && outside ? "garage" : w > 4.6 ? "double" : "door";
};

export interface Doorway { x: number; z: number; w: number; nx: number; nz: number; fill: string }

type Sides = [Zone, Zone];
interface Opened { s0: number; s1: number; turn: number; fill: Fill; outside: boolean; /** Which side is outdoors, along the wall's own normal */ way: 1 | -1; porch: boolean; low: boolean }
interface Ready { w: PlanWall; ux: number; uz: number; nx: number; nz: number; from: number; to: number; openings: Opened[]; marks: number[]; sides: (s: number) => Sides }
const open = (z: Zone) => z === "out" || z === "porch";

/** Works out, for every wall of a floor, where it ends, what is on each side of it, and what its openings are */
const prepare = ({ walls, zone, shape, rooms, ids }: Level, upstairs: boolean): Ready[] => walls.flatMap((w) => {
  const len = lengthOf(w);
  if (len < 0.2) return [];
  const [ux, uz] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
  const [nx, nz] = [-uz, ux];
  // At a corner a wall runs on to the outer face of the other. Where it only joins one, it stops in its middle.
  const run = [w.a, w.b].map(([x, z]) => {
    let more = 0;
    for (const o of walls) {
      if (o === w) continue;
      const l = lengthOf(o) || 1;
      const [vx, vz] = [(o.b[0] - o.a[0]) / l, (o.b[1] - o.a[1]) / l];
      const [along, off] = [(x - o.a[0]) * vx + (z - o.a[1]) * vz, Math.abs((x - o.a[0]) * vz - (z - o.a[1]) * vx)];
      if (Math.abs(vx * ux + vz * uz) > 0.95 || off > o.t / 2 + 0.2 || along < -0.4 || along > l + 0.4) continue;
      if (along < 0.4 || along > l - 0.4) more = Math.max(more, o.t / 2);
    }
    return more;
  });
  const [from, to] = [-run[0], len + run[1]];
  const beside = (s: number, k: number): [number, number] => { const r = k * (w.t / 2 + shape.cell * 1.6); return [w.a[0] + ux * s + nx * r, w.a[1] + uz * s + nz * r]; };
  const looks: { s: number; at: Sides }[] = [];
  const cuts = new Set<number>([from, to]);
  for (let s = Math.max(0, from) + 0.15; s < Math.min(len, to); s += 0.3) {
    const at = [1, -1].map((k) => zone(...beside(s, k))) as Sides;
    if (at.includes("wall")) continue; // another wall is in the way
    const last = looks[looks.length - 1];
    if (last && last.at[0] === at[0] && last.at[1] === at[1]) continue;
    if (last) cuts.add(s - 0.15);
    looks.push({ s, at });
  }
  const sides = (s: number): Sides => (looks.filter((l) => l.s <= s + 0.16).pop() ?? looks[0])?.at ?? ["out", "out"];
  const kindAt = ([x, z]: [number, number]) => { const [i, j] = [Math.floor((x - shape.x0) / shape.cell), Math.floor((z - shape.y0) / shape.cell)]; return rooms.find((r) => r.id === ids[j * shape.w + i])?.kind; };
  const openings = w.openings.map((o) => ({ ...o, s0: Math.max(from + 0.2, o.at - o.w / 2), s1: Math.min(to - 0.2, o.at + o.w / 2) })).filter((o) => o.s1 - o.s0 > 0.8).map(({ s0, s1, kind, turn = 0 }): Opened => {
    const mid = (s0 + s1) / 2;
    const at = sides(mid);
    const outside = at.some(open);
    const way = open(at[0]) ? 1 : -1;
    const room = kindAt(beside(mid, -way));
    return { s0, s1, turn, outside, way, porch: at[way > 0 ? 0 : 1] === "porch", fill: fillOf(kind, s1 - s0, outside, upstairs), low: room !== "kitchen" && room !== "bathroom" && room !== "store" };
  }).filter((o) => !sides((o.s0 + o.s1) / 2).every(open) || !sides((o.s0 + o.s1) / 2).includes("porch"));
  for (const o of openings) { cuts.add(o.s0); cuts.add(o.s1); }
  return [{ w, ux, uz, nx, nz, from, to, openings, marks: [...cuts].sort((a, b) => a - b), sides }];
});
/** Where an opening is, for the garden and the furniture */
const doorwayOf = ({ w, ux, uz, nx, nz }: Ready, { s0, s1, way, fill, outside }: Opened): Doorway => {
  const m = (s0 + s1) / 2;
  return { x: w.a[0] + ux * m, z: w.a[1] + uz * m, w: s1 - s0, nx: nx * way, nz: nz * way, fill: outside ? fill : fill === "window" ? "window" : "open" };
};

/** `covered` tells whether a spot lies under the floor above */
const buildWalls = (parts: Collector, list: Ready[], f: number, kit: Kit, front: [number, number], pane: THREE.Material, covered: (x: number, z: number) => boolean) => {
  const { inside, spec, outer, paint, cut, pale, frame, timber, leafIn, garage, metal } = kit;
  const holes: Hole[] = [];
  const stretches: Stretch[] = [];
  const rails: Rail[] = [];
  const y = inside ? 0 : f * STOREY;
  for (const r of list) {
    const { w, ux, uz, nx, nz, openings, marks, sides } = r;
    const place = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)).setPosition(w.a[0], 0, w.a[1]);
    const spot = (s: number): [number, number] => [w.a[0] + ux * s, w.a[1] + uz * s];
    const outward = (way: number) => {
      const n: [number, number] = [nx * way || 0, nz * way || 0];
      return { n, off: w.a[0] * n[0] + w.a[1] * n[1] + w.t / 2, u: (s: number) => alongOf(n, ...spot(s)) };
    };
    /** A length of wall between two heights, each face in its own finish */
    const piece = (s0: number, s1: number, y0: number, y1: number, gap = false) => {
      if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
      const box = new THREE.BoxGeometry(s1 - s0, y1 - y0, w.t).translate((s0 + s1) / 2, (y0 + y1) / 2, 0).toNonIndexed().applyMatrix4(place);
      layFeet(box);
      const [ahead, behind] = sides((s0 + s1) / 2).map(open);
      const end = ahead || behind ? outer : paint;
      // BoxGeometry's faces come in the order right, left, top, bottom, front, back
      [gap ? pale : end, gap ? pale : end, inside ? cut : pale, pale, ahead ? outer : paint, behind ? outer : paint].forEach((material, n) => {
        const side = new THREE.BufferGeometry();
        for (const name of ["position", "normal", "uv"]) { const a = box.attributes[name] as THREE.BufferAttribute; side.setAttribute(name, new THREE.BufferAttribute(a.array.slice(n * 6 * a.itemSize, (n + 1) * 6 * a.itemSize), a.itemSize)); }
        parts.add(material, side);
      });
      box.dispose();
    };
    // Walls that stand on their own: around a terrace upstairs, or in the garden
    const alone = !inside && marks.slice(1).every((s, i) => sides((s + marks[i]) / 2).every((z) => z === "out"));
    if (alone && (f > 0 || openings.reduce((n, o) => n + (o.fill === "door" ? 0 : o.s1 - o.s0), 0) > (r.to - r.from) / 2)) continue;
    const low = alone && !covered(...spot((r.from + r.to) / 2));
    const top = low ? 6.4 : y + STOREY - (inside ? 0.6 : 0);
    for (let i = 0; i < marks.length - 1; i++) {
      const [s0, s1] = [marks[i], marks[i + 1]];
      const mid = (s0 + s1) / 2;
      const at = sides(mid);
      if (at.every(open) && at.includes("porch")) {
        // The open side of a veranda or balcony
        const last = rails[rails.length - 1];
        const [from, to] = [spot(s0), spot(s1)];
        if (last && Math.hypot(last.to[0] - from[0], last.to[1] - from[1]) < 0.1) last.to = to; else rails.push({ f, from, to });
        continue;
      }
      const o = openings.find((q) => mid > q.s0 && mid < q.s1);
      if (!o) {
        piece(s0, s1, y, top);
        const way = at[0] === "out" && at[1] !== "out" ? 1 : at[1] === "out" && at[0] !== "out" ? -1 : 0;
        if (way) { const { n, off, u } = outward(way); const [a, b] = [u(s0), u(s1)]; stretches.push({ f, n, off, u0: Math.min(a, b), u1: Math.max(a, b) }); }
        continue;
      }
      const { fill, outside, way, turn } = o;
      const face = outward(way);
      const [a, b] = [o.s0, o.s1];
      const wide = b - a;
      // Large windows at the front reach nearly to the floor when the design asks for it
      const tallGlass = fill === "window" && outside && !!spec.tall && o.low && wide > 3.4 && face.n[0] * front[0] + face.n[1] * front[1] > 0.98;
      const sill = y + BASE + (fill !== "window" ? 0 : tallGlass ? 0.45 : wide < 2.7 && outside ? 3.5 : 2.1);
      const head = y + HEAD + (fill === "garage" ? 0.4 : fill === "slide" || tallGlass ? 0.7 : 0);
      piece(s0, s1, y, sill, true);
      piece(s0, s1, head, top, true);
      if (s0 !== o.s0) continue;
      const tall = head - sill;
      const m = (a + b) / 2;
      const box = (material: THREE.Material, bw: number, bh: number, bd: number, s: number, by: number, z = 0) => parts.box(material, [bw, bh, bd, s, by, z], place);
      if (outside) holes.push({ f, n: face.n, u: face.u(m), w: wide, sill, head, off: face.off, fill, porch: o.porch });
      const deep = Math.min(0.3, w.t * 0.6);
      const rim = (material: THREE.Material, t = 0.17) => { for (const s of [a + t / 2, b - t / 2]) box(material, t, tall, deep, s, sill); box(material, wide, t, deep, m, head - t); };
      if (fill === "window" || fill === "slide") {
        rim(frame); box(frame, wide, 0.17, deep, m, sill);
        const bars = Math.max(fill === "slide" ? 2 : 1, Math.round(wide / (tallGlass || fill === "slide" ? 3.2 : 2.6)));
        for (let n = 1; n < bars; n++) box(frame, 0.13, tall, 0.17, a + (wide * n) / bars, sill);
        if (fill === "window" && tall > 4) box(frame, wide, 0.12, 0.16, m, tallGlass ? sill + 1.7 : head - 1.35);
        parts.add(pane, (inside ? new THREE.PlaneGeometry(wide, tall) : new THREE.PlaneGeometry(wide, tall).rotateY(way > 0 ? 0 : Math.PI)).translate(m, sill + tall / 2, 0), place);
        if (outside && fill === "window" && !tallGlass) box(pale, wide + 0.5, 0.22, 0.55, m, sill - 0.22, way * (w.t / 2 + 0.12)); // sill
      } else if (fill === "garage") {
        rim(frame, 0.25);
        for (let n = 0; n < 5; n++) box(garage, wide - 0.5, tall / 5 - 0.08, 0.16, m, sill + (tall / 5) * n);
      } else if (fill !== "open") {
        rim(outside ? frame : leafIn, 0.15);
        const leaf = outside ? timber : leafIn;
        const count = fill === "double" ? 2 : 1;
        const lw = (wide - 0.3) / count;
        for (let n = 0; n < count; n++) {
          const atEnd = count === 2 ? n === 1 : (turn & 1) === 1;
          const swing = turn & 2 ? 1 : -1;
          // Inside doors stand open, so you can see from room to room
          const ajar = inside && !outside ? 1.25 : 0;
          const leafAt = new THREE.Matrix4().makeRotationY((atEnd ? 1 : -1) * swing * ajar).setPosition(atEnd ? b - 0.15 : a + 0.15, 0, 0).premultiply(place);
          parts.box(leaf, [lw - 0.05, tall - 0.2, 0.14, ((atEnd ? -1 : 1) * lw) / 2, sill + 0.02, 0], leafAt);
          for (const s of [-1, 1]) parts.box(metal, [0.36, 0.08, 0.1, (atEnd ? -1 : 1) * (lw - 0.45), sill + 3.1, s * 0.14], leafAt);
          if (outside) for (const v of [0.24, 0.5, 0.76]) parts.box(metal, [lw - 0.7, 0.04, 0.02, ((atEnd ? -1 : 1) * lw) / 2, sill + tall * v, way * 0.08], leafAt);
        }
      }
    }
  }
  return { holes, stretches, rails };
};

/** Where an extra wing goes on a house that is one plain box: over the front door, if there is room */
const wingFor = ([x0, z0, x1, z1]: Area, roof: PlanModel["roof"], over: number, doorways: Doorway[]): RoofSize["wing"] => {
  const door = doorways.filter((d) => d.fill === "door" || d.fill === "double").sort((a, b) => b.nz + b.w * 0.15 - (a.nz + a.w * 0.15))[0];
  const side: Side = !door || door.nz > 0.7 ? "front" : door.nz < -0.7 ? "back" : door.nx > 0 ? "right" : "left";
  const across = side === "front" || side === "back";
  const [from, to, deep] = across ? [x0, x1, z1 - z0] : [z0, z1, x1 - x0];
  const half = roof === "valley" ? Math.min(6.5, (to - from) * 0.24, deep * 0.3) : Math.min((to - from) * 0.24, deep * 0.42);
  const spot = door ? (across ? door.x : door.z) : from + (to - from) * 0.34;
  return { side, at: Math.min(to - half - over, Math.max(from + half + over, spot)), half, reach: roof === "valley" ? 5 : 0.6 };
};

/* ---------- Roofs over the parts of a lower floor that stand out from under the next one ---------- */

/** Cuts rectangles, seen from above, out of a flat convex shape */
const without = (points: P3[], holes: Area[]): P3[][] => holes.reduce<P3[][]>((list, [a, b, c, d]) => list.flatMap((shape) => {
  const out: P3[][] = [];
  let rest = shape;
  // Cut along each side of the rectangle in turn, and keep what lies outside it
  for (const [axis, at, sign] of [[0, a, -1], [0, c, 1], [2, b, -1], [2, d, 1]] as const) {
    if (rest.length < 3) break;
    const side = (p: P3) => (p[axis] - at) * sign;
    const cut = (keep: 1 | -1) => rest.flatMap((p, i): P3[] => {
      const q = rest[(i + 1) % rest.length];
      const [u, v] = [side(p) * keep, side(q) * keep];
      const t = u / (u - v);
      const cross: P3[] = u * v < 0 ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]] : [];
      return u >= 0 ? [p, ...cross] : cross;
    });
    const kept = cut(1);
    if (kept.length > 2) out.push(kept);
    rest = cut(-1);
  }
  return out;
}), [points]);
/** The same for a line, checked in small steps */
const lineWithout = ([p, q]: [P3, P3], holes: Area[]): [P3, P3][] => {
  const steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.4));
  const at = (k: number): P3 => [p[0] + ((q[0] - p[0]) * k) / steps, p[1] + ((q[1] - p[1]) * k) / steps, p[2] + ((q[2] - p[2]) * k) / steps];
  const out: [P3, P3][] = [];
  let start = -1;
  for (let k = 0; k <= steps; k++) {
    const [x, , z] = at(k + 0.5);
    const free = k < steps && !holes.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
    if (free && start < 0) start = k;
    if (!free && start >= 0) { out.push([at(start), at(k)]); start = -1; }
  }
  return out;
};
const small = (s: P3[]) => { let n = 0; for (let i = 0; i < s.length; i++) { const [p, q] = [s[i], s[(i + 1) % s.length]]; n += p[0] * q[2] - q[0] * p[2]; } return Math.abs(n) < 0.3; };

/** A low roof that leans against the walls of the floor above */
const leanTo = (areas: Area[], below: Level, above: Level, y: number, over: number): RoofShape => {
  let most = 0;
  // Each part goes on under the floor above, so its slope runs straight up to the wall
  const longer = areas.map(([a, b, c, d]): Area => {
    const meets = (at: (k: number) => [number, number]) => { let n = 0; for (let k = 0.1; k < 1; k += 0.2) if (above.has(...at(k))) n++; return n > 2; };
    const room = (x: number, z: number, dx: number, dz: number) => { let n = 1; while (n < 60 && above.has(x + dx * n, z + dz * n)) n++; return Math.max(0, n - over - 1.5); };
    const [mx, mz] = [(a + c) / 2, (b + d) / 2];
    const [w, l] = [c - a, d - b];
    const [left, right, back, front] = [meets((k) => [a - 1.5, b + l * k]), meets((k) => [c + 1.5, b + l * k]), meets((k) => [a + w * k, b - 1.5]), meets((k) => [a + w * k, d + 1.5])];
    most = Math.max(most, Math.min(left || right ? w : w / 2, back || front ? l : l / 2));
    return [left ? a - Math.min(w, room(a, mz, -1, 0)) : a, back ? b - Math.min(l, room(mx, b, 0, -1)) : b, right ? c + Math.min(w, room(c, mz, 1, 0)) : c, front ? d + Math.min(l, room(mx, d, 0, 1)) : d];
  }).sort((p, q) => (q[2] - q[0]) * (q[3] - q[1]) - (p[2] - p[0]) * (p[3] - p[1]));
  const shape = roofShape("hip", { areas: longer, height: y, over });
  // Kept low, so it doesn't climb over the windows above
  const flatter = Math.min(1, 3.1 / Math.max(0.1, (shape.top - y) * Math.min(1, most / (Math.max(...longer.map(([a, b, c, d]) => Math.min(c - a, d - b))) / 2))));
  const low = ([x, h, z]: P3): P3 => [x, y + (h - y) * flatter, z];
  const holes: Area[] = above.areas.map(([a, b, c, d]) => [a + 0.15, b + 0.15, c - 0.15, d - 0.15]);
  for (const { from, to, out } of edgeRuns(ground(above.areas).edges, (x, z) => !below.has(x, z))) {
    const reach = over + 0.4;
    holes.push([Math.min(from[0], to[0], from[0] + out[0] * reach) - 0.05, Math.min(from[1], to[1], from[1] + out[1] * reach) - 0.05, Math.max(from[0], to[0], from[0] + out[0] * reach) + 0.05, Math.max(from[1], to[1], from[1] + out[1] * reach) + 0.05]);
  }
  return {
    parts: shape.parts.map((p) => ({ slopes: p.slopes.flatMap((s) => without(s.map(low), holes)).filter((s) => !small(s)), walls: [], glass: [] })),
    ridges: shape.ridges.map(([p, q]): [P3, P3] => [low(p), low(q)]).flatMap((l) => lineWithout(l, holes)),
    eaves: shape.eaves.map(([p, q]): [P3, P3] => [low(p), low(q)]).flatMap((l) => lineWithout(l, holes)),
    posts: [], top: y + (shape.top - y) * flatter,
  };
};

/** Rectangles that touch each other belong to the same part */
const together = (areas: Area[]) => areas.reduce<Area[][]>((groups, area) => {
  const near = groups.filter((g) => g.some(([a, b, c, d]) => area[0] < c + 0.6 && area[2] > a - 0.6 && area[1] < d + 0.6 && area[3] > b - 0.6));
  return [...groups.filter((g) => !near.includes(g)), [...near.flat(), area]];
}, []);

/** Everything seen from outside, apart from the walls and the garden */
const buildOutside = (levels: Level[], model: PlanModel, kit: Kit, parts: Collector, found: { holes: Hole[]; stretches: Stretch[]; rails: Rail[] }, doorways: Doorway[], front: [number, number]) => {
  const group = new THREE.Group();
  const { spec, evening, outer, flat } = kit;
  const { balconies, terraces } = dress({ levels, ...found, front, kit, parts, group });
  // Posts stay out of the way of the doors and the drive
  const clear = (x: number, z: number) => doorways.every((d) => d.fill === "window" || d.fill === "open" || (x - d.x) * d.nx + (z - d.z) * d.nz < 0 || Math.abs((x - d.x) * d.nz - (z - d.z) * d.nx) > d.w / 2 + 0.8);
  let peak = 0;
  for (let f = 0; f < levels.length - 1; f++) {
    const [below, above, y] = [levels[f], levels[f + 1], (f + 1) * STOREY];
    // The floor between them, so no gap shows where the walls don't quite meet
    for (const [a, b, c, d] of ground(below.areas).tiles) parts.box(kit.pale, [c - a - 0.2, 0.3, d - b - 0.2, (a + c) / 2, y - 0.32, (b + d) / 2]);
    for (const part of together(beyond(below, above))) {
      const walk = ([a, b, c, d]: Area) => terraces.some((t) => t.f === f + 1 && t.x > a - 1 && t.x < c + 1 && t.z > b - 1 && t.z < d + 1);
      if (flat || part.some(walk)) decks(parts, kit, part, above, y, walk, group);
      else { const shape = leanTo(part, below, above, y, Math.min(spec.over, 2)); peak = Math.max(peak, shape.top); group.add(buildSlopes({ choice: model, shape, wall: outer, evening })); }
    }
    undersides(parts, kit, beyond(above, below), below, y, (x, z) => (f > 0 && !levels[f - 1].has(x, z) ? STOREY * 2 : STOREY), clear);
  }
  const areas = levels[levels.length - 1].areas;
  const H = levels.length * STOREY;
  if (flat) {
    const edge = spec.edge === "dark" || (model.design === "simple" && !["render", "brick", "sand"].includes(model.wall)) ? kit.dark : kit.pale;
    slabs(parts, kit, areas, H, spec.over, spec.thick, edge, !!spec.lights);
    const y = H + spec.thick;
    const planted = coverOf(model) === "planted";
    const rim = spec.round ? 1.2 : 0.6;
    const flats = areas.map(([a, b, c, d]): Area => [a - spec.over + rim, b - spec.over + rim, c + spec.over - rim, d + spec.over - rim]);
    if (planted) group.add(plantedTop(flats, y));
    else { const deck = spec.top ? kit.tiles : new THREE.MeshStandardMaterial({ color: "#8d8f8e", roughness: 1 }); for (const [a, b, c, d] of ground(flats).tiles) parts.box(deck, [c - a, 0.08, d - b, (a + c) / 2, y, (b + d) / 2]); }
    peak = areas.length ? roofTop(parts, kit, areas, y, front, group) + 0.2 : y;
  } else if (areas.length) {
    const shape = roofShape(model.roof, { areas, height: H, over: spec.over, wing: areas.length === 1 ? wingFor(areas[0], model.roof, spec.over, doorways) : undefined });
    group.add(buildSlopes({ choice: model, shape, wall: outer, evening, clear: (x, z) => clear(x, z) && !levels.slice(0, -1).some((l) => l.has(x, z)) }));
    peak = Math.max(peak, shape.top + THICK);
  }
  return { group, balconies, peak };
};

/** `trees` is how far from the house they may stand, so that none comes between it and someone looking from close by */
const buildGarden = (areas: Area[], doorways: Doorway[], box: Area, yard: number, under: number, side: [number, number], levels: Level[], plot: Plot | undefined, trees: number) => {
  const group = new THREE.Group();
  const parts = collector();
  const [x0, z0, x1, z1] = [box[0] - yard, box[1] - yard, box[2] + yard, box[3] + yard];
  const grass = scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 });
  const paving = scanned("tile", { until: "#c9c6bf", color: "#dadbdb", roughness: 0.8 });
  const dark = scanned("tile", { until: "#7b7e82", color: "#8d9195", roughness: 0.6 });
  if (plot) group.add(layStand(plot, grass));
  else {
    const lawn = solid(layFeet(lying([x0, z0, x1, z1], 0)), grass);
    lawn.castShadow = false;
    group.add(lawn, solid(new THREE.BoxGeometry(x1 - x0, 2, z1 - z0), new THREE.MeshStandardMaterial({ color: "#6b5a4a", roughness: 1 }), (x0 + x1) / 2, -1.02, (z0 + z1) / 2));
  }
  areas.forEach(([a, b, c, d], n) => parts.box(paving, [c - a + under * 2, 0.1 + n * 0.004, d - b + under * 2, (a + c) / 2, 0, (b + d) / 2]));
  /** Strips of ground that are already in use */
  const ways: Area[] = plot?.later ? [plot.later] : [];
  /** The drives. A footpath ends where it meets one. */
  const drives: Area[] = [];
  /** Paving from a door straight out to the edge of the plot. On a real stand it leads to the road. */
  const lane = ({ x, z, nx, nz }: Doorway, w: number, material: THREE.Material, gap: number) => {
    if (plot && nz > 0.7) {
      const strips = wayOut(plot, x, z, w, plot.later ? [plot.later, ...areas] : areas);
      ways.push(...strips);
      if (!gap) drives.push(...strips);
      for (const [a, b, c, end] of strips) {
        const met = gap ? drives.filter((o) => a < o[2] && c > o[0] && b < o[3] && end > o[1]) : [];
        const d = Math.min(end, ...met.map((o) => o[1]));
        if (d - b < 0.5) break;
        const along = c - a > w + 0.1;
        const size = along ? c - a : d - b;
        const count = gap ? Math.max(1, Math.round(size / 2.6)) : 1;
        for (let i = 0; i < count; i++) parts.box(material, along ? [size / count - gap, 0.17, d - b, a + (size / count) * (i + 0.5), 0, (b + d) / 2] : [c - a, 0.17, size / count - gap, (a + c) / 2, 0, b + (size / count) * (i + 0.5)]);
        if (met.length) break;
      }
      return;
    }
    const long = plot ? wayTo(plot, x, z, Math.abs(nx) > 0.7 ? Math.sign(nx) : 0, Math.abs(nx) > 0.7 ? 0 : Math.sign(nz)) : Math.abs(nx) > 0.7 ? (nx > 0 ? x1 - x : x - x0) : nz > 0 ? z1 - z : z - z0;
    const count = gap ? Math.max(1, Math.round((long - 2) / 2.6)) : 1;
    const step = (long - 0.6) / count;
    const [ax, az] = Math.abs(nx) > 0.7 ? [Math.sign(nx), 0] : [0, Math.sign(nz)];
    for (let i = 0; i < count; i++) {
      const at = 0.6 + step * (i + 0.5);
      parts.box(material, ax ? [step - gap, 0.17, w, x + ax * at, 0, z] : [w, 0.17, step - gap, x, 0, z + az * at]);
    }
  };
  const outside = doorways.filter((d) => d.fill === "door" || d.fill === "double");
  const door = frontDoor(outside);
  // A door that faces sideways in a corner of the house: walk out of it, then turn to the front
  const turned = door && (Math.abs(door.nx - side[0]) > 0.3 || Math.abs(door.nz - side[1]) > 0.3);
  const front = door && (turned ? { ...door, x: door.x + door.nx * 3.2, z: door.z + door.nz * 3.2, nx: side[0], nz: side[1] } : door);
  for (const d of outside) parts.box(paving, Math.abs(d.nx) > 0.7 ? [3, 0.4, d.w + 1.6, d.x + d.nx * 1.9, 0, d.z] : [d.w + 1.6, 0.4, 3, d.x, 0, d.z + d.nz * 1.9]);
  const garages = doorways.filter((d) => d.fill === "garage");
  for (const g of garages) lane(g, g.w + 1.5, dark, 0);
  if (front) lane(front, 4.6, paving, 0.45);
  const clear = (x: number, z: number, r: number) => [...garages, ...(front ? [front] : [])].every((d) => (Math.abs(d.nx) > 0.7 ? Math.abs(z - d.z) : Math.abs(x - d.x)) > r + d.w / 2 || (x - d.x) * d.nx + (z - d.z) * d.nz < 0);
  if (plot) treeSpots(plot, box, areas, ways).forEach(({ x, z, size }, n) => { if (Math.hypot(x, z) < trees) group.add(buildTree(x, z, size, 11 + n * 18)); });
  else ([[x0 + 5.5, z0 + 5.5, 1.1, 11], [x1 - 5.5, z0 + 6, 0.9, 47], [x0 + 5, z1 - 5, 0.52, 83], [x1 - 5, z1 - 5, 0.52, 29]] as const).forEach(([x, z, size, seed]) => { if (clear(x, z, 4)) group.add(buildTree(x, z, size, seed)); });
  // Clipped shrubs along the front wall, away from the doors
  const shrubs: THREE.Vector4[] = [];
  for (const [a, , c, d] of areas.slice(0, 1)) for (let x = a + 1.5; x < c - 1; x += 2.6) {
    if (outside.concat(garages).some((o) => o.nz > 0.7 && Math.abs(o.x - x) < o.w / 2 + 1.8) || depthAt(areas, x, d + 1.6) > 0 || levels.some((l, n) => n > 0 && l.has(x, d + 1.6))) continue;
    shrubs.push(new THREE.Vector4(x, 0.75, d + (under > 3 ? under + 1 : 1.7), 0.85));
  }
  if (shrubs.length) group.add(foliage(shrubs, 120, 0.2, 5, -0.2));
  parts.into(group);
  return group;
};

/** The storeys of a model, up to but not including the roof. `chosen` is the one to look into when `inside` is on. */
const raiseWalls = (model: PlanModel, { inside, evening }: { inside: boolean; evening: boolean }, shown: Storey[], chosen: Storey) => {
  const kit = kitOf(model.design, model.wall, model.roof, evening, inside);
  const parts = collector();
  // From outside you see a lit room through each window. With the roof off you see the real one.
  const pane = inside
    ? new THREE.MeshStandardMaterial({ color: "#cfe0e6", roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: "#5c6a72", roughness: 0.03, metalness: 0.75, emissive: "#ffffff", emissiveMap: interior(), emissiveIntensity: evening ? 1.15 : 0.3 });
  const { floors } = model;
  const levels = (inside ? [chosen] : shown).map(({ floor }) => levelOf(floor));
  const ends = (inside ? [chosen.floor] : floors).flatMap((l) => l.walls.flatMap((w) => [w.a, w.b]));
  const [xs, zs] = [ends.map((p) => p[0]), ends.map((p) => p[1])];
  const box: Area = [Math.min(...xs) - 0.4, Math.min(...zs) - 0.4, Math.max(...xs) + 0.4, Math.max(...zs) + 0.4];
  const upstairs = inside && chosen.f > 0;
  const ready = levels.map((l, n) => prepare(l, inside ? upstairs : n > 0));
  const doorways = ready[0].flatMap((r) => r.openings.map((o) => doorwayOf(r, o)));
  const front = frontOf(frontDoor(doorways), levels[0]);
  const found = ready.map((list, n) => buildWalls(parts, list, n, kit, front, pane, (x, z) => !!levels[n + 1]?.has(x, z)));
  const all = { holes: found.flatMap((l) => l.holes), stretches: found.flatMap((l) => l.stretches), rails: found.flatMap((l) => l.rails) };
  const concrete = scanned("render", { color: "#c9c7c1", roughness: 0.95 });
  levels.forEach(({ shape }, n) => { for (const a of tilesOf(shape, (i) => shape.d[i] !== 2)) parts.add(concrete, layFeet(lying(a, n * STOREY + BASE - 0.03))); });
  // A long open edge upstairs gets a railing
  levels.forEach((l, n) => {
    if (inside ? !upstairs : !n) return;
    const wall = ([x, z]: [number, number]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([p, q]) => l.zone(x + p * 0.8, z + q * 0.8) === "wall");
    for (const { from, to, out } of ground(l.areas).edges) {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const at = (s: number): [number, number] => [from[0] + ((to[0] - from[0]) * s) / long, from[1] + ((to[1] - from[1]) * s) / long];
      let start = -1;
      for (let s = 0; s <= long + 0.5; s += 0.5) {
        const [x, z] = at(s);
        const bare = s <= long && !wall([x - out[0] * 0.3, z - out[1] * 0.3]);
        if (bare && start < 0) start = s;
        if (!bare && start >= 0) { if (s - start > 2.5) all.rails.push({ f: n, from: at(start - 0.4), to: at(Math.min(long, s)), bare: true }); start = -1; }
      }
    }
  });
  return { kit, parts, levels, doorways, front, all, box, upstairs };
};
interface Storey { f: number; floor: PlanFloor }
const storeysOf = (model: PlanModel): Storey[] => model.floors.map((floor, f) => ({ f, floor })).filter(({ floor }) => floor.walls.length);

/** The finished house by itself, without its garden */
export const raisePlanHouse = (model: PlanModel) => {
  const shown = storeysOf(model);
  const { kit, parts, levels, doorways, front, all } = raiseWalls(model, { inside: false, evening: false }, shown, shown[0]);
  const { group } = buildOutside(levels, model, kit, parts, all, doorways, front);
  parts.into(group);
  return group;
};

export interface PlanLook { inside: boolean; evening: boolean; /** The floor to look into */ floor: number; /** From outside: the whole stand, with the length of its sides */ whole?: boolean }
export interface PlanHouseView { onReady?: () => void }

/** Shows the house in a canvas. The canvas keeps the shape its box gives it. */
export const createPlanHouse = (canvas: HTMLCanvasElement, { onReady }: PlanHouseView = {}) => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1.5, 1, 2000);
  const sun = new THREE.DirectionalLight("#fff1da", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.1;
  const sky = new THREE.HemisphereLight("#ffffff", "#a39a90", 0);
  scene.add(sun, sun.target, sky);
  lightFromGarden(scene, 1.9);
  let house = new THREE.Group();
  scene.add(house);
  let look: PlanLook = { inside: false, evening: false, floor: 0 };
  let model: PlanModel | undefined;
  let names: { x: number; z: number; text: string; note: string; wide: number }[] = [];
  /** `plot` is what the picture shows, `all` how far the ground goes, and `home` where the house is */
  let size = { reach: 30, top: 14, plot: 40, all: 40, home: [0, 0] as [number, number] };
  const light = new THREE.Vector3();
  let view = { angle: 325, tilt: 24, zoom: 1 };
  const shapeNow = () => (canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : 0);

  const aim = () => {
    const aspect = shapeNow() || 1.5;
    const tilt = (view.tilt * Math.PI) / 180;
    const [up, back] = [Math.sin(tilt), Math.cos(tilt)];
    const [half, wide] = [Math.tan((FOV * Math.PI) / 360), size.plot];
    // Far enough back that everything fits as it turns: a round piece of ground, with the house standing on it.
    // The near side looks larger, so the picture is also moved to put it all in the middle.
    const spots: [number, number, number][] = [];
    const whole = size.home[0] !== 0 || size.home[1] !== 0;
    for (const [r, y] of [[wide, 0], [whole ? wide * 0.75 : size.reach, size.top]]) for (let a = 0; a < 12; a++) spots.push([Math.cos((a * Math.PI) / 6) * r, y, Math.sin((a * Math.PI) / 6) * r]);
    let [away, shift] = [wide * 5, 0];
    for (let n = 0; n < 6; n++) {
      let [low, high, side] = [1e9, -1e9, 0];
      for (const [x, y, z] of spots) {
        const deep = Math.max(1, away - y * up - z * back);
        const v = (y * back - z * up) / deep / half;
        low = Math.min(low, v); high = Math.max(high, v); side = Math.max(side, Math.abs(x) / deep / half / aspect);
      }
      shift = (low + high) / 2;
      away *= Math.max((high - low) / 1.9, side / 0.98);
    }
    // Coming closer looks at the house, not at the lawn in front of it
    away /= view.zoom;
    camera.position.set(0, up * away, back * away);
    camera.lookAt(0, 0, 0);
    camera.near = Math.max(1, away - Math.max(wide * 2.2, size.all * 1.1));
    camera.far = away + Math.max(wide * 3, size.all * 1.2);
    camera.setViewOffset(1000 * aspect, 1000, 0, -shift * 500 * view.zoom, 1000 * aspect, 1000); // this also sets the shape of the picture
    camera.updateMatrixWorld();
  };

  /** How long every side of the stand is, written beside it */
  const sides = (c: CanvasRenderingContext2D, plot: Plot) => {
    const turn = (-view.angle * Math.PI) / 180;
    const place = (x: number, z: number) => {
      const p = new THREE.Vector3(x + size.home[0], 0.3, z + size.home[1]).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).project(camera);
      return [((p.x + 1) / 2) * canvas.width, ((1 - p.y) / 2) * canvas.height];
    };
    const font = Math.max(17, Math.min(30, canvas.width * 0.0165));
    c.textAlign = "center";
    c.textBaseline = "middle";
    const write = (text: string, x: number, y: number) => {
      c.font = `600 ${font}px "Radio Canada", system-ui, sans-serif`;
      const wide = c.measureText(text).width + font * 0.9;
      const [px, py] = [Math.min(canvas.width - wide / 2 - 4, Math.max(wide / 2 + 4, x)), Math.min(canvas.height - font, Math.max(font, y))];
      c.fillStyle = "rgba(20,20,20,0.9)";
      c.beginPath();
      c.roundRect(px - wide / 2, py - font * 0.8, wide, font * 1.6, font * 0.8);
      c.fill();
      c.fillStyle = "#ffffff";
      c.fillText(text, px, py + font * 0.06);
    };
    for (const { x, z, ox, oz, feet, road } of sideMarks(plot)) {
      const [[ax, ay], [bx, by]] = [place(x, z), place(x + ox * 8, z + oz * 8)];
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const out = font * (road ? 1.3 : 1.7);
      write(`${Number(toMetres(feet).toFixed(1))} m${road ? " along the road" : ""}`, ax + ((bx - ax) / long) * out, ay + ((by - ay) / long) * out);
    }
    if (plot.later) { const [a, b, d, e] = plot.later; const [x, y] = place((a + d) / 2, (b + e) / 2); write("Main house, later", x, y); }
  };

  const labels = (c: CanvasRenderingContext2D) => {
    if (look.whole && !look.inside && model?.plot) sides(c, model.plot);
    if (!look.inside) return;
    const turn = (-view.angle * Math.PI) / 180;
    const place = (x: number, z: number) => new THREE.Vector3(x, 1, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).project(camera);
    const font = Math.max(17, Math.min(30, canvas.width * 0.0165));
    c.textAlign = "center";
    c.textBaseline = "middle";
    const taken: [number, number, number, number][] = [];
    for (const n of [...names].sort((a, b) => b.wide - a.wide)) {
      const p = place(n.x, n.z);
      const [x, y] = [((p.x + 1) / 2) * canvas.width, ((1 - p.y) / 2) * canvas.height];
      c.font = `600 ${font}px "Radio Canada", system-ui, sans-serif`;
      const wide = Math.max(c.measureText(n.text).width, c.measureText(n.note).width * 0.86) + font * 1.1;
      const box: [number, number, number, number] = [x - wide / 2, y - font * 1.25, wide, font * 2.5];
      // A crowded view keeps the names of the larger rooms
      if (box[0] < 0 || box[1] < 0 || box[0] + wide > canvas.width || box[1] + box[3] > canvas.height || taken.some((t) => box[0] < t[0] + t[2] && t[0] < box[0] + box[2] && box[1] < t[1] + t[3] && t[1] < box[1] + box[3])) continue;
      taken.push(box);
      c.fillStyle = "rgba(255,255,255,0.93)";
      c.beginPath();
      c.roundRect(...box, font * 0.5);
      c.fill();
      c.fillStyle = "#141414";
      c.fillText(n.text, x, y - font * 0.48);
      c.font = `400 ${font * 0.86}px "Radio Canada", system-ui, sans-serif`;
      c.fillText(n.note, x, y + font * 0.6);
    }
  };

  const paper = easel(canvas, scene, camera, {
    aspect: () => (model ? shapeNow() : 0),
    lamp: () => ({ sun, sky, reach: size.plot, shade: 0, onGround: false }),
    before: () => {
      aim();
      const turn = (-view.angle * Math.PI) / 180;
      house.rotation.y = turn;
      // The light follows the house, which isn't in the middle of its stand
      sun.target.position.set(size.home[0], 0, size.home[1]).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
      sun.position.copy(light).add(sun.target.position);
    },
    after: labels,
    onReady: () => { onReady?.(); void readyFurniture(); },
  });

  const build = () => {
    if (!model) return;
    scene.remove(house);
    dispose(house);
    house = new THREE.Group();
    scene.add(house);
    const { inside, evening } = look;
    const shown = storeysOf(model);
    if (!shown.length) { paper.redraw(); return; }
    const chosen = shown.find(({ f }) => f === look.floor) ?? shown[0];
    const { kit, parts, levels, doorways, front, all, box, upstairs } = raiseWalls(model, look, shown, chosen);
    const [{ shape, ids, rooms }] = levels;
    names = [];
    if (inside) {
      const boards = new Map<RoomKind, THREE.Material>();
      for (const r of rooms) {
        if (!boards.has(r.kind)) boards.set(r.kind, FLOORING[r.kind]());
        for (const a of tilesOf(shape, (i) => ids[i] === r.id)) parts.add(boards.get(r.kind)!, layFeet(lying(a, BASE)));
      }
      for (const { from, to } of all.rails) if (upstairs) fence(parts, kit, from, to, BASE); else { const [dx, dz] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])]; parts.box(kit.pale, [dx + 0.5, 1.1, dz + 0.5, (from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]); }
      house.add(furnish(shape, ids, rooms, doorways, BASE, chosen.f === shown[shown.length - 1].f && chosen.f > 0));
      // The ground is only a frame here, so the rooms fill the picture
      const base = solid(layFeet(lying([box[0] - 2.5, box[1] - 2.5, box[2] + 2.5, box[3] + 2.5], 0)), upstairs ? scanned("tile", { until: "#c9c6bf", color: "#dadbdb", roughness: 0.8 }) : scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 }));
      base.castShadow = false;
      house.add(base);
      const round = Math.hypot(box[2] - box[0] + 5, box[3] - box[1] + 5) / 2;
      size = { reach: Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + 1.5, top: STOREY, plot: round, all: round, home: [0, 0] };
      names = rooms.map((r) => ({ x: r.x, z: r.y, text: ROOMS[r.kind], note: showArea(r.area), wide: r.area }));
    } else {
      const { group, balconies, peak } = buildOutside(levels, model, kit, parts, all, doorways, front);
      // A veranda needs more garden around it
      const veranda = model.roof === "bonnet";
      const yard = veranda ? YARD + VERANDA - 1 : YARD;
      const past = veranda ? VERANDA + 1 : balconies.length ? 3.5 : 1.5;
      const near = Math.hypot(box[2] - box[0] + yard * 2, box[3] - box[1] + yard * 2) / 2;
      const stand = model.plot && extentOf(model.plot);
      const whole = stand && look.whole;
      size = { reach: Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + past, top: peak, plot: whole ? stand.round : near, all: whole ? stand.round : stand ? stand.fromHouse : near, home: whole ? [-stand.middle[0], -stand.middle[1]] : [0, 0] };
      house.add(group, buildGarden(levels[0].areas, doorways, box, yard, veranda ? VERANDA : 2.5, front, levels, model.plot, whole ? 1e9 : near * 1.35));
    }
    parts.into(house);
    // A whole stand turns around its own middle
    if (size.home[0] || size.home[1]) {
      const moved = new THREE.Group();
      moved.add(...house.children);
      moved.position.set(size.home[0], 0, size.home[1]);
      house.add(moved);
    }
    const spread = Math.max(model.plot && !inside ? Math.min(size.all, Math.max(110, size.reach * 1.5)) : size.plot, size.top) * 1.08;
    sun.color.set(evening ? "#ffb066" : "#fff1da");
    sun.intensity = evening ? 1.5 : 2.6;
    sky.color.set(evening ? "#9db4e6" : "#ffffff");
    sky.intensity = evening ? 0.5 : 1.1;
    scene.environmentIntensity = evening ? 0.75 : 1.2; // the garden photo alone would tint white walls green
    light.set(-0.42, evening ? 0.45 : inside ? 1.5 : 0.8, 0.72).multiplyScalar(spread * 2);
    Object.assign(sun.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 1, far: spread * 6 });
    sun.shadow.camera.updateProjectionMatrix();
    aim();
    paper.start();
    paper.redraw();
  };

  return {
    setModel: (next: PlanModel) => { model = next; build(); },
    setLook: (next: PlanLook) => {
      const same = next.inside === look.inside && next.evening === look.evening && (next.floor === look.floor || !next.inside) && (!next.whole === !look.whole || next.inside);
      look = next;
      if (!same) build();
    },
    setView: (next: { angle: number; tilt: number; zoom: number }) => { view = next; paper.redraw(); },
    destroy: () => { paper.destroy(); dispose(scene); sun.dispose(); },
  };
};
