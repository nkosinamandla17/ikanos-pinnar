import * as THREE from "three";
import type { Design } from "@/lib/design";
import type { Area } from "@/lib/outline";
import type { Wall } from "@/lib/plan";
import { ROOFS, type Roof } from "@/lib/roof";
import { ground } from "@/lib/roof-shape";
import { darkMetal, gloss, glow, halo, scanned } from "./assets";
import { WALL_FINISH, foliage } from "./house";
import { edgeRuns, type Level } from "./levels";
import { ribbed, type Collector } from "./roofs";

/** What each design adds to the walls of a floor plan: frames, panels, balconies, bands and lights. Everything follows the walls and openings that are there. */

export const STOREY = 10;
/** Height of a floor above the ground, or above the slab it stands on */
export const BASE = 0.5;

interface Spec {
  /** Windows at the front reach nearly from floor to ceiling */
  tall?: boolean;
  frame?: "timber" | "white";
  around?: "box" | "hood" | "band";
  /** A panel beside the front door that rises past the roof */
  tower?: "stone" | "ribs" | "block";
  slats?: boolean;
  rail?: "bars" | "timber";
  /** A line at every floor: how far it stands out, and how tall it is */
  band?: [number, number];
  /** Slabs that shade the front at every floor, and how far they reach */
  ledge?: number;
  /** Balconies run along the whole front */
  long?: boolean;
  lights?: boolean;
  plants?: boolean;
  round?: number;
  pillars?: boolean;
  columns?: boolean;
  /** How far the roof reaches, and how thick the edge of a flat one is */
  over: number;
  thick: number;
  edge?: "dark" | "capped";
  ceiling?: "white";
  top?: "rail" | "frame";
}
const SPECS: Record<Design, Spec> = {
  simple: { over: 2, thick: 1.2 },
  frames: { tall: true, around: "box", tower: "ribs", band: [0.15, 0.9], over: 1.4, thick: 1.5, edge: "capped", lights: true },
  stone: { tall: true, frame: "timber", around: "box", tower: "stone", rail: "timber", plants: true, band: [0.12, 0.8], over: 0.9, thick: 2.2 },
  black: { tall: true, band: [1, 1.5], ledge: 3, long: true, plants: true, lights: true, over: 3.6, thick: 1.3, edge: "dark", ceiling: "white" },
  lights: { tall: true, tower: "block", band: [0.5, 0.9], ledge: 1.8, lights: true, over: 2.4, thick: 1.5 },
  wide: { tall: true, slats: true, rail: "bars", band: [0.35, 1.5], over: 3.3, thick: 1.2, lights: true, ceiling: "white" },
  columns: { around: "band", columns: true, rail: "bars", band: [0.2, 0.8], over: 2.4, thick: 1.2, ceiling: "white" },
  terrace: { around: "hood", rail: "bars", pillars: true, band: [0.12, 0.7], over: 0.35, thick: 1.4, top: "rail" },
  green: { tall: true, tower: "stone", plants: true, band: [0.3, 1.2], ledge: 2, long: true, lights: true, over: 2.2, thick: 1.1, edge: "dark", top: "frame" },
  curves: { tall: true, slats: true, band: [2.2, 1.4], long: true, round: 4, over: 2.8, thick: 1.8, lights: true, ceiling: "white" },
};

export const kitOf = (design: Design, wall: Wall, roof: Roof, evening: boolean, inside: boolean) => {
  const spec = SPECS[design];
  const deep = wall === "charcoal";
  const pale = scanned("render", { color: "#f3f1ec", roughness: 0.9, relief: 0.5 });
  const dark = scanned("render", { color: "#303337", roughness: 0.8, relief: 0.5 });
  const mid = scanned("render", { color: "#7d858c", roughness: 0.85, relief: 0.6 });
  const timber = scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
  const outer = WALL_FINISH[wall]();
  const black = design === "black" && deep ? ribbed("#46494d") : outer;
  return {
    spec, evening, inside, deep, pale, dark, mid, timber,
    flat: roof === "flat",
    classic: !!ROOFS[roof].classic,
    outer: black,
    /** Stands out against the wall */
    accent: deep ? pale : design === "columns" ? mid : design === "stone" ? mid : dark,
    paint: scanned("render", { color: "#f3efe7", roughness: 0.95, relief: 0.4 }),
    cut: new THREE.MeshStandardMaterial({ color: "#4a4d50", roughness: 0.9 }),
    stone: wall === "stone" ? dark : scanned("stone", { until: "#8f8377", color: design === "green" ? "#efe6d8" : "#d8c5b0", roughness: 1 }),
    ribs: ribbed(deep ? "#d9d5cc" : "#3b3e42"),
    frame: spec.frame === "timber" ? timber : design === "simple" && deep ? new THREE.MeshStandardMaterial({ color: "#e9e7e2", roughness: 0.6 }) : darkMetal(),
    metal: darkMetal(),
    leafIn: gloss("#efece5", 0.4),
    garage: gloss(deep ? "#8d6a4c" : "#2b2e31", 0.45),
    lit: glow("#ffdca6", evening ? 2.2 : 1.25),
    rail: new THREE.MeshStandardMaterial({ color: "#cfe0e6", roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
    tiles: scanned("tile", { until: "#bdbab3", color: "#cfcfcd", roughness: 0.8 }),
  };
};
export type Kit = ReturnType<typeof kitOf>;

/** An opening in an outside wall. `u` runs along the wall and `off` is how far out its face is, as seen by someone standing outside. */
export interface Hole { f: number; n: [number, number]; u: number; w: number; sill: number; head: number; off: number; fill: string; /** It opens onto a veranda or balcony that is on the plan */ porch: boolean }
/** Outside wall without an opening */
export interface Stretch { f: number; n: [number, number]; u0: number; u1: number; off: number }
export interface Rail { f: number; from: [number, number]; to: [number, number]; /** Between two walls, so it needs no posts */ bare?: boolean }

/** Stands someone in front of a wall: x to their right along it, y up, z towards them */
const facing = ([nx, nz]: [number, number], off: number) => new THREE.Matrix4().makeBasis(new THREE.Vector3(nz, 0, -nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)).setPosition(nx * off, 0, nz * off);
export const alongOf = ([nx, nz]: [number, number], x: number, z: number) => x * nz - z * nx;
const spotAt = ([nx, nz]: [number, number], u: number, off: number): [number, number] => [nz * u + nx * off, -nx * u + nz * off];
const level = (n: [number, number]) => Math.abs(n[0]) > 0.98 || Math.abs(n[1]) > 0.98;

/** The front door is the one nearest the bottom of the drawing, or the widest */
export const frontDoor = <D extends { nz: number; w: number; fill: string }>(doors: D[]): D | undefined =>
  doors.filter((d) => d.fill === "door" || d.fill === "double").sort((a, b) => b.nz + b.w * 0.15 - (a.nz + a.w * 0.15))[0];
/** The side people see first: the one with the front door. A door that faces sideways into a corner of the house doesn't count. */
export const frontOf = (door: { x: number; z: number; nx: number; nz: number } | undefined, house: Level): [number, number] => {
  if (!door || !level([door.nx, door.nz])) return [0, 1];
  const n: [number, number] = [Math.round(door.nx), Math.round(door.nz)];
  const free = Array.from({ length: 30 }, (_, i) => i + 1.5).every((far) => !house.has(door.x + n[0] * far, door.z + n[1] * far));
  return free ? n : [0, 1];
};

/** A low fence along an edge, standing on y */
export const fence = (parts: Collector, { spec, rail, metal, timber, pale }: Kit, from: [number, number], to: [number, number], y: number, tall = 3.4) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (long < 0.6) return;
  const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const place = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-uz, 0, ux)).setPosition(from[0], y, from[1]);
  const posts = Math.max(1, Math.round(long / 4.5));
  if (spec.rail) {
    const top = spec.rail === "timber" ? timber : metal;
    for (let i = 0; i <= posts; i++) parts.box(metal, [0.13, tall, 0.13, (long * i) / posts, 0, 0], place);
    parts.box(top, [long + 0.1, 0.16, 0.26, long / 2, tall, 0], place);
    if (spec.columns) { const n = Math.round(long / 0.55); for (let i = 1; i < n; i++) parts.box(metal, [0.07, tall - 0.3, 0.07, (long * i) / n, 0.3, 0], place); parts.box(metal, [long, 0.1, 0.1, long / 2, 0.25, 0], place); }
    else for (let h = 0.45; h < tall - 0.2; h += 0.55) parts.box(metal, [long, 0.09, 0.07, long / 2, h, 0], place);
    return;
  }
  parts.box(rail, [long, tall - 0.35, 0.06, long / 2, 0.2, 0], place);
  parts.box(metal, [long + 0.05, 0.1, 0.14, long / 2, tall - 0.12, 0], place);
  parts.box(pale, [long, 0.2, 0.2, long / 2, 0, 0], place);
};

const column = (parts: Collector, { spec, pale, accent, classic, dark, deep }: Kit, x: number, z: number, y: number, h: number) => {
  if (spec.columns) {
    parts.box(accent, [1.7, 1.5, 1.7, x, y, z]);
    parts.add(pale, new THREE.CylinderGeometry(0.56, 0.62, h - 2.2, 20).translate(x, y + 1.5 + (h - 2.2) / 2, z));
    for (const [at, r] of [[1.55, 0.74], [h - 1, 0.7], [h - 1.5, 0.66]]) parts.add(pale, new THREE.CylinderGeometry(r, r, 0.22, 20).translate(x, y + at + 0.1, z));
    parts.box(pale, [1.6, 0.7, 1.6, x, y + h - 0.7, z]);
  } else parts.box(classic ? pale : deep ? pale : dark, [1.1, h, 1.1, x, y, z]);
};

/** A flat slab with rounded corners */
const rounded = ([x0, z0, x1, z1]: Area, r: number, y: number, thick: number) => {
  const s = new THREE.Shape();
  const k = Math.min(r, (x1 - x0) / 2.2, (z1 - z0) / 2.2);
  s.moveTo(x0 + k, -z0).lineTo(x1 - k, -z0).quadraticCurveTo(x1, -z0, x1, -z0 - k).lineTo(x1, -z1 + k).quadraticCurveTo(x1, -z1, x1 - k, -z1).lineTo(x0 + k, -z1).quadraticCurveTo(x0, -z1, x0, -z1 + k).lineTo(x0, -z0 - k).quadraticCurveTo(x0, -z0, x0 + k, -z0);
  const b = Math.min(0.3, thick / 3);
  return new THREE.ExtrudeGeometry(s, { depth: thick - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, y + b, 0);
};
const wider = ([a, b, c, d]: Area, by: number): Area => [a - by, b - by, c + by, d + by];

/** A slab over some rectangles, with its edge, ceiling and lights */
export const slabs = (parts: Collector, kit: Kit, areas: Area[], y: number, over: number, thick: number, edge: THREE.Material, light: boolean) => {
  const { spec, timber, pale, lit, dark } = kit;
  const grown = areas.map((a) => wider(a, over));
  const { tiles, edges } = ground(grown);
  if (spec.round) grown.forEach((a, i) => parts.add(edge, rounded(a, spec.round!, y + i * 0.004, thick)));
  else for (const [a, b, c, d] of tiles) parts.box(edge, [c - a, thick, d - b, (a + c) / 2, y, (b + d) / 2]);
  if (over < 0.8) return;
  const ceiling = spec.ceiling ? pale : timber;
  for (const [a, b, c, d] of ground(areas.map((a) => wider(a, over - (spec.round ? 1.5 : 0.35)))).tiles) parts.box(ceiling, [c - a, 0.05, d - b, (a + c) / 2, y - 0.04, (b + d) / 2]);
  if (spec.edge === "capped") for (const { from, to, out } of edges) parts.box(dark, out[0] ? [0.25, 0.4, Math.abs(to[1] - from[1]) + 0.3, from[0] + out[0] * 0.1, y + thick - 0.35, (from[1] + to[1]) / 2] : [Math.abs(to[0] - from[0]) + 0.3, 0.4, 0.25, (from[0] + to[0]) / 2, y + thick - 0.35, from[1] + out[1] * 0.1]);
  if (!light) return;
  const inset = Math.min(0.5, over * 0.3);
  for (const { from, to, out } of edges) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) - (spec.round ? spec.round * 2 : 1);
    if (long < 1) continue;
    const [x, z] = [(from[0] + to[0]) / 2 - out[0] * inset, (from[1] + to[1]) / 2 - out[1] * inset];
    parts.box(lit, out[0] ? [0.09, 0.05, long, x, y - 0.09, z] : [long, 0.05, 0.09, x, y - 0.09, z]);
    // A line of light you can see from the street
    if (spec.tower === "block") parts.box(lit, out[0] ? [0.1, 0.13, long + 1, from[0] + out[0] * 0.03, y + 0.05, z] : [long + 1, 0.13, 0.1, x, y + 0.05, from[1] + out[1] * 0.03]);
    const spots = Math.round(long / 7);
    for (let i = 0; i < spots; i++) {
      const k = (i + 0.5) / spots - 0.5;
      const back = Math.max(0.9, over * 0.55);
      parts.add(lit, new THREE.CircleGeometry(0.2, 12).rotateX(Math.PI / 2).translate((from[0] + to[0]) / 2 - out[0] * back + (out[0] ? 0 : long * k), y - 0.06, (from[1] + to[1]) / 2 - out[1] * back + (out[0] ? long * k : 0)));
    }
  }
};

/** Leaves along an edge, spilling over it */
const hanging = (from: [number, number], to: [number, number], out: [number, number], y: number, puffs: THREE.Vector4[]) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const count = Math.floor(long / 1.5);
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    const [x, z] = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    puffs.push(new THREE.Vector4(x - out[0] * 0.35, y + 0.45 + (i % 3) * 0.12, z - out[1] * 0.35, 0.72));
    if (i % 2) puffs.push(new THREE.Vector4(x + out[0] * 0.15, y - 0.5 - (i % 3) * 0.28, z + out[1] * 0.15, 0.5));
  }
};

interface Dress { levels: Level[]; holes: Hole[]; stretches: Stretch[]; rails: Rail[]; front: [number, number]; kit: Kit; parts: Collector; group: THREE.Group }
/** Adds everything that belongs to the design. Gives back the balconies it made, and the doors that open onto the roof below. */
export const dress = ({ levels, holes, stretches, rails, front, kit, parts, group }: Dress) => {
  const { spec, evening, accent, pale, dark, timber, lit, stone, ribs, metal, flat } = kit;
  const door = frontDoor(holes.filter((h) => h.f === 0).map((h) => ({ ...h, nz: h.n[1] })));
  const isFront = (n: [number, number]) => n[0] * front[0] + n[1] * front[1] > 0.98;
  const puffs: THREE.Vector4[] = [];
  const slab = kit.deep || spec.edge !== "dark" ? pale : dark;

  /* Balconies at upstairs doors that would open onto thin air */
  const balconies: { f: number; n: [number, number]; off: number; u0: number; u1: number; deep: number }[] = [];
  const terraces: { f: number; x: number; z: number }[] = [];
  for (const h of holes) {
    if (!h.f || h.fill !== "slide" || h.porch || !level(h.n)) continue;
    const [x, z] = spotAt(h.n, h.u, h.off + 2);
    if (levels[h.f - 1].has(x, z)) { terraces.push({ f: h.f, x, z }); continue; }
    // The wall it is in, from end to end
    const face = [...stretches.filter((s) => s.f === h.f && isSame(s.n, h.n) && Math.abs(s.off - h.off) < 0.5).map((s) => [s.u0, s.u1]), ...holes.filter((o) => o.f === h.f && isSame(o.n, h.n) && Math.abs(o.off - h.off) < 0.5).map((o) => [o.u - o.w / 2, o.u + o.w / 2])].sort((a, b) => a[0] - b[0]);
    let [low, high] = [h.u - h.w / 2, h.u + h.w / 2];
    for (let k = 0; k < 2; k++) for (const [a, b] of face) if (a < high + 0.8 && b > low - 0.8) { low = Math.min(low, a); high = Math.max(high, b); }
    const long = spec.long && isFront(h.n);
    const [u0, u1] = long ? [low, high] : [Math.max(low, h.u - h.w / 2 - 2.6), Math.min(high, h.u + h.w / 2 + 2.6)];
    const mate = balconies.find((b) => b.f === h.f && isSame(b.n, h.n) && Math.abs(b.off - h.off) < 0.5 && b.u0 < u1 + 1.5 && b.u1 > u0 - 1.5);
    if (mate) { mate.u0 = Math.min(mate.u0, u0); mate.u1 = Math.max(mate.u1, u1); } else balconies.push({ f: h.f, n: h.n, off: h.off, u0, u1, deep: 4.4 });
  }
  for (const { f, n, off, u0, u1, deep } of balconies) {
    const [p, q] = [spotAt(n, u0, off - 0.2), spotAt(n, u1, off + deep)];
    const area: Area = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
    const y = f * STOREY + BASE;
    slabs(parts, kit, [area], y - 1.05, 0, 1.05, slab, false);
    const place = facing(n, off);
    parts.box(spec.ceiling ? pale : timber, [u1 - u0 - 0.6, 0.05, deep - 0.5, (u0 + u1) / 2, y - 1.1, deep / 2], place);
    if (spec.lights) parts.box(lit, [u1 - u0 - 1, 0.05, 0.08, (u0 + u1) / 2, y - 1.14, deep - 0.45], place);
    const r = spec.round ? 1 : 0.2;
    const corners = [[u0 + 0.2, 0], [u0 + 0.2, deep - r], [u0 + r, deep - 0.2], [u1 - r, deep - 0.2], [u1 - 0.2, deep - r], [u1 - 0.2, 0]].map(([u, z]) => spotAt(n, u, off + z));
    for (let i = 0; i < 5; i++) fence(parts, kit, corners[i], corners[i + 1], y);
    if (spec.plants) hanging(corners[2], corners[3], n, y, puffs);
  }

  /* A line at every floor, and slabs that shade the front */
  for (let f = 1; f < levels.length; f++) {
    const { edges } = ground(levels[f].areas);
    const y = f * STOREY + BASE - 1;
    if (spec.band && spec.round) slabs(parts, kit, levels[f].areas, y - 0.4, spec.band[0], spec.band[1], pale, !!spec.lights);
    else if (spec.band) for (const { from, to, out } of edges) {
      const [reach, tall] = [spec.ledge && isFront(out) ? spec.ledge : spec.band[0], spec.band[1]];
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const place = facing(out, from[0] * out[0] + from[1] * out[1]);
      const u = (alongOf(out, ...from) + alongOf(out, ...to)) / 2;
      parts.box(kit.deep || spec.columns || spec.ledge ? pale : spec.pillars ? kit.mid : pale, [long + spec.band[0] * 2, tall, reach + 0.3, u, y + 1 - tall, (reach - 0.3) / 2], place);
      if (reach < 1.5) continue;
      parts.box(spec.ceiling ? pale : timber, [long, 0.05, reach - 0.3, u, y + 0.96 - tall, reach / 2], place);
      if (spec.lights) parts.box(lit, [long - 0.8, 0.05, 0.08, u, y + 0.93 - tall, reach - 0.4], place);
      if (spec.plants && !balconies.some((b) => b.f === f && isSame(b.n, out))) { const at = (v: number) => spotAt(out, u + v, from[0] * out[0] + from[1] * out[1] + reach - 0.3); hanging(at(-long / 2 + 0.5), at(long / 2 - 0.5), out, y + 1, puffs); }
    }
  }

  /* Around the windows */
  const windows = holes.filter((h) => (h.fill === "window" || h.fill === "slide") && level(h.n));
  if (spec.around === "box") {
    const left = windows.filter((h) => isFront(h.n) && h.w > 3.4).sort((a, b) => a.f - b.f);
    while (left.length) {
      const list = [left.shift()!];
      // Windows above each other share one tall frame, unless a balcony comes between them
      for (let next; (next = left.find((o) => o.f === list[list.length - 1].f + 1 && o.fill === "window" && Math.abs(o.u - list[0].u) < 2 && Math.abs(o.w - list[0].w) < 3.5 && Math.abs(o.off - list[0].off) < 0.6));) { list.push(next); left.splice(left.indexOf(next), 1); }
      const [u0, u1] = [Math.min(...list.map((h) => h.u - h.w / 2)) - 0.5, Math.max(...list.map((h) => h.u + h.w / 2)) + 0.5];
      const [y0, y1] = [list[0].sill - (list[0].fill === "slide" ? 0 : 0.5), list[list.length - 1].head + 0.5];
      const place = facing(list[0].n, list[0].off);
      const out = 1.15;
      for (const u of [u0 + 0.25, u1 - 0.25]) parts.box(accent, [0.5, y1 - y0, out, u, y0, out / 2 - 0.05], place);
      for (const y of [y0, y1 - 0.5]) if (y !== y0 || list[0].fill !== "slide") parts.box(accent, [u1 - u0, 0.5, out, (u0 + u1) / 2, y, out / 2 - 0.05], place);
      for (let i = 0; i < list.length - 1; i++) parts.box(kit.spec.frame === "timber" ? timber : ribs, [u1 - u0 - 1, list[i + 1].sill - list[i].head, 0.5, (u0 + u1) / 2, list[i].head, 0.1], place);
      if (spec.lights) parts.box(lit, [u1 - u0 - 1.2, 0.05, 0.07, (u0 + u1) / 2, y1 - 0.56, out - 0.25], place);
    }
  } else if (spec.around === "hood") {
    for (const h of windows) parts.box(kit.mid, [h.w + 1.3, 0.34, 1.7, h.u, h.head + 0.22, 0.8], facing(h.n, h.off));
  } else if (spec.around === "band") {
    for (const h of windows) {
      const place = facing(h.n, h.off);
      for (const s of [-1, 1]) parts.box(accent, [0.42, h.head - h.sill + 0.84, 0.16, h.u + s * (h.w / 2 + 0.21), h.sill - 0.42, 0.04], place);
      parts.box(accent, [h.w + 1.3, 0.5, 0.3, h.u, h.head, 0.08], place);
    }
  }

  /* Panels on plain parts of the front */
  /** Plain wall at the front between two openings, on every floor from `f` up that has a wall there */
  const plain = (f: number, up: boolean) => stretches.filter((s) => s.f === f && isFront(s.n)).flatMap((s) => {
    let free: [number, number][] = [[s.u0 + 0.35, s.u1 - 0.35]];
    if (up) for (const h of holes) if (h.f > f && isFront(h.n) && Math.abs(h.off - s.off) < 3) free = free.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, h.u - h.w / 2 - 0.8)], [Math.max(a, h.u + h.w / 2 + 0.8), b]]).filter(([a, b]) => b > a);
    return free.map(([a, b]) => ({ u0: a, u1: b, off: s.off, n: s.n }));
  });
  const lamp = (n: [number, number], u: number, off: number, y: number) => {
    const place = facing(n, off);
    parts.box(metal, [0.35, 1, 0.3, u, y, 0.15], place);
    parts.box(lit, [0.26, 0.05, 0.22, u, y - 0.04, 0.15], place); parts.box(lit, [0.26, 0.05, 0.22, u, y + 0.99, 0.15], place);
    const wash = halo(1.9, 3.6, "out", "#ffcf8e", evening ? 0.8 : 0.2);
    wash.applyMatrix4(new THREE.Matrix4().makeTranslation(u, y + 0.5, 0.05).premultiply(place));
    group.add(wash);
  };
  if (spec.tower) {
    const wide = spec.tower === "block" ? 7 : 4.2;
    const best = plain(0, true).filter((s) => s.u1 - s.u0 > 2).map((s) => {
      const w = Math.min(wide, s.u1 - s.u0);
      const near = door && isFront(door.n) ? door.u : (s.u0 + s.u1) / 2;
      const u = Math.min(s.u1 - w / 2, Math.max(s.u0 + w / 2, near));
      // It goes up as long as the next floor has its wall in the same place
      let floors = 1;
      const same = (l: Level) => l.has(...spotAt(s.n, u, s.off - 1.6)) && !l.has(...spotAt(s.n, u, s.off + 1.6));
      while (floors < levels.length && same(levels[floors])) floors++;
      const under = levels[floors]?.has(...spotAt(s.n, u, s.off + 1.6));
      return { ...s, w, u, floors, under, score: w * 1.6 - Math.abs(u - near) * 0.35 + floors * 5 - (under ? 8 : 0) };
    }).sort((a, b) => b.score - a.score)[0];
    if (best && !best.under) {
      const { floors } = best;
      const top = floors * STOREY + (flat ? (floors === levels.length ? 3.4 : 1.4) : floors === levels.length ? -0.25 : 0.4);
      const place = facing(best.n, best.off);
      parts.box(spec.tower === "stone" ? stone : spec.tower === "ribs" ? ribs : dark, [best.w, top, 2.4, best.u, 0, -0.35], place);
      if (spec.tower !== "stone" && flat) parts.box(accent, [best.w + 0.2, 0.25, 2.6, best.u, top, -0.35], place);
      lamp(best.n, best.u, best.off + 0.85, 5.6);
      if (spec.tower === "block") { for (const s of [-1, 1]) parts.box(lit, [0.08, top - 0.6, 0.08, best.u + s * (best.w / 2 + 0.05), 0.3, 0.7], place); if (floors > 1) lamp(best.n, best.u, best.off + 0.85, STOREY + 5.2); }
    }
  }
  if (spec.slats) for (let f = 0; f < levels.length; f++) {
    // Timber strips beside the largest window of each floor
    const main = windows.filter((h) => h.f === f && isFront(h.n)).sort((a, b) => b.w - a.w)[0];
    const near = main && plain(f, false).filter((s) => s.u1 - s.u0 > 1.4 && Math.abs(s.off - main.off) < 0.6).sort((a, b) => Math.abs((a.u0 + a.u1) / 2 - main.u) - Math.abs((b.u0 + b.u1) / 2 - main.u))[0];
    if (!main || !near) continue;
    const left = near.u1 < main.u;
    const w = Math.min(4.6, near.u1 - near.u0);
    const u = left ? near.u1 - w / 2 + 0.2 : near.u0 + w / 2 - 0.2;
    const place = facing(near.n, near.off);
    const [y0, y1] = [f * STOREY + (f ? 0.6 : 0.3), (f + 1) * STOREY - 1.2];
    parts.box(dark, [w, y1 - y0, 0.14, u, y0, 0.05], place);
    if (spec.round) for (let k = 0.3; k < w; k += 0.5) parts.box(timber, [0.22, y1 - y0, 0.24, u - w / 2 + k, y0, 0.22], place);
    else for (let y = y0 + 0.15; y < y1 - 0.2; y += 0.52) parts.box(timber, [w, 0.34, 0.2, u, y, 0.2], place);
  }
  if (spec.pillars) for (const [f, l] of levels.entries()) {
    const seen = new Set<string>();
    for (const { from, to } of ground(l.areas).edges) for (const [x, z] of [from, to]) {
      const key = `${x.toFixed(1)},${z.toFixed(1)}`;
      const inner = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([a, b]) => l.has(x + a * 1.4, z + b * 1.4));
      if (seen.has(key) || inner.length !== 1) continue;
      seen.add(key);
      const [cx, cz] = [x + inner[0][0] * 0.95, z + inner[0][1] * 0.95];
      parts.box(kit.mid, [2.5, STOREY, 2.5, cx, f * STOREY, cz]);
      for (let y = 1.2; y < STOREY - 0.4; y += 1.25) parts.box(dark, [2.54, 0.09, 2.54, cx, f * STOREY + y, cz]);
    }
  }

  /* Verandas and balconies that are on the plan */
  const posts: { x: number; z: number; f: number; ends: number }[] = [];
  for (const r of rails) {
    if (r.f) fence(parts, kit, r.from, r.to, r.f * STOREY + BASE);
    if (r.bare) continue;
    const long = Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]);
    const between = Math.floor(long / 13);
    for (let i = 0; i <= between + 1; i++) {
      const k = i / (between + 1);
      const [x, z] = [r.from[0] + (r.to[0] - r.from[0]) * k, r.from[1] + (r.to[1] - r.from[1]) * k];
      const known = posts.find((p) => p.f === r.f && Math.hypot(p.x - x, p.z - z) < 1.6);
      if (known) known.ends++; else posts.push({ x, z, f: r.f, ends: i && i <= between ? 2 : 1 });
    }
  }
  // An end that meets the house needs no post
  for (const p of posts) if (p.ends > 1) column(parts, kit, p.x, p.z, p.f * STOREY, STOREY - (p.f === levels.length - 1 && !flat ? 0.1 : 0));

  /* By the front door */
  let covered = false;
  if (door && level(door.n)) {
    const [x, z] = spotAt(door.n, door.u, door.off + 1.8);
    covered = door.porch || balconies.some((b) => b.f === 1 && isSame(b.n, door.n) && Math.abs(b.off - door.off) < 3 && b.u0 < door.u && b.u1 > door.u) || !!levels[1]?.has(x, z) || (!!spec.ledge && levels.length > 1);
    if (!covered) {
      const place = facing(door.n, door.off);
      const w = door.w + (spec.columns ? 5 : 3);
      if (spec.columns) {
        // A small porch on two columns
        parts.box(pale, [w, 0.9, 5, door.u, door.head + 0.5, 2.5], place);
        parts.box(accent, [w + 0.5, 0.3, 5.3, door.u, door.head + 1.4, 2.5], place);
        for (const s of [-1, 1]) { const [cx, cz] = spotAt(door.n, door.u + s * (w / 2 - 0.9), door.off + 4.1); column(parts, kit, cx, cz, 0, door.head + 0.5); }
      } else {
        parts.box(kit.deep ? pale : dark, [w, 0.4, 3, door.u, door.head + 0.35, 1.5], place);
        parts.box(lit, [w - 0.8, 0.05, 0.08, door.u, door.head + 0.3, 2.7], place);
      }
    }
    if (spec.lights || spec.columns) for (const s of [-1, 1]) if (stretches.some((q) => q.f === 0 && isSame(q.n, door.n) && Math.abs(q.off - door.off) < 0.5 && q.u0 < door.u + s * (door.w / 2 + 0.9) - 0.3 && q.u1 > door.u + s * (door.w / 2 + 0.9) + 0.3)) lamp(door.n, door.u + s * (door.w / 2 + 0.9), door.off, 5.4);
  }
  // A darker foot all the way round
  if (spec.columns || spec.pillars) for (const { from, to, out } of ground(levels[0].areas).edges) {
    const u = (alongOf(out, ...from) + alongOf(out, ...to)) / 2;
    const half = Math.hypot(to[0] - from[0], to[1] - from[1]) / 2;
    const off = from[0] * out[0] + from[1] * out[1];
    let start = u - half;
    const doors = holes.filter((h) => h.f === 0 && isSame(h.n, out) && h.sill < 1.5 && Math.abs(h.off - off) < 1.2 && h.u > u - half && h.u < u + half).sort((a, b) => a.u - b.u);
    for (const [a, b] of [...doors.map((h) => [h.u - h.w / 2 - 0.3, h.u + h.w / 2 + 0.3]), [u + half, 0]]) { if (a - start > 0.4) parts.box(kit.mid, [a - start, 1.5, 0.2, (a + start) / 2, 0, 0.06], facing(out, off)); start = b; }
  }
  if (puffs.length) group.add(foliage(puffs, 70, 0.17, 13, 0));
  return { balconies, terraces };
};
const isSame = (a: [number, number], b: [number, number]) => a[0] * b[0] + a[1] * b[1] > 0.98;

/** The bare parts of a floor that the next one doesn't cover, as a flat roof or a terrace. `door` says whether people can walk out onto a spot. */
export const decks = (parts: Collector, kit: Kit, areas: Area[], above: Level | null, y: number, walkable: (a: Area) => boolean, group: THREE.Group) => {
  const { spec, pale, dark, tiles } = kit;
  const { edges } = ground(areas);
  const edge = spec.edge === "dark" && !kit.deep ? dark : pale;
  slabs(parts, kit, areas, y - 0.15, Math.min(spec.over, 0.5), 0.75, edge, false);
  const use = areas.some(walkable);
  for (const [a, b, c, d] of ground(areas).tiles) parts.box(use ? tiles : kit.mid, [c - a - 0.1, 0.06, d - b - 0.1, (a + c) / 2, y + 0.58, (b + d) / 2]);
  const free = edgeRuns(edges, (x, z) => !above?.has(x, z));
  const puffs: THREE.Vector4[] = [];
  for (const { from, to, out } of free) {
    const at = ([x, z]: [number, number]): [number, number] => [x + out[0] * 0.1, z + out[1] * 0.1];
    if (use) { fence(parts, kit, at(from), at(to), y + 0.6); if (spec.plants) hanging(from, to, out, y + 0.7, puffs); }
    else {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      parts.box(edge, out[0] ? [0.5, 1, long + 0.5, from[0], y + 0.5, (from[1] + to[1]) / 2] : [long + 0.5, 1, 0.5, (from[0] + to[0]) / 2, y + 0.5, from[1]]);
    }
  }
  if (puffs.length) group.add(foliage(puffs, 70, 0.17, 29, 0));
};

/** Where a floor reaches out over the one below: a ceiling under it, and columns when it reaches far, as over a carport */
export const undersides = (parts: Collector, kit: Kit, areas: Area[], below: Level, y: number, drop: (x: number, z: number) => number, clear: (x: number, z: number) => boolean) => {
  const { spec, timber, pale, lit } = kit;
  for (const [a, b, c, d] of ground(areas).tiles) parts.box(spec.ceiling || spec.columns ? pale : timber, [c - a, 0.12, d - b, (a + c) / 2, y - 0.1, (b + d) / 2]);
  const posts: [number, number][] = [];
  for (const [a, b, c, d] of areas) {
    const [w, l] = [c - a, d - b];
    if (spec.lights) for (let i = 0; i < 2; i++) parts.add(lit, new THREE.CircleGeometry(0.24, 14).rotateX(Math.PI / 2).translate(w > l ? a + w * (i ? 0.72 : 0.28) : (a + c) / 2, y - 0.14, w > l ? (b + d) / 2 : b + l * (i ? 0.72 : 0.28)));
    if (Math.min(w, l) < 5) continue;
    for (const [x, z, sx, sz] of [[a, b, 1, 1], [c, b, -1, 1], [a, d, 1, -1], [c, d, -1, -1]]) {
      const [px, pz] = [x + sx * 0.7, z + sz * 0.7];
      if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([p, q]) => below.has(px + p, pz + q)) || !clear(px, pz)) continue;
      // Only at outer corners, and not two close together
      if (areas.some(([e, f, g, h]) => x - sx > e && x - sx < g && z + sz > f && z + sz < h) || areas.some(([e, f, g, h]) => x + sx > e && x + sx < g && z - sz > f && z - sz < h) || posts.some(([p, q]) => Math.hypot(p - px, q - pz) < 5)) continue;
      posts.push([px, pz]);
      column(parts, kit, px, pz, y - drop(px, pz), drop(px, pz) - 0.1);
    }
  }
};

/** What stands on a flat roof: a rail to walk behind, or a timber frame with plants */
export const roofTop = (parts: Collector, kit: Kit, areas: Area[], y: number, front: [number, number], group: THREE.Group) => {
  const { spec, timber, pale, dark, metal } = kit;
  const [a, b, c, d] = areas[0];
  if (spec.top === "rail") {
    for (const { from, to } of ground(areas.map((r) => wider(r, -0.2))).edges) fence(parts, kit, from, to, y);
    // A small room for the stairs, at the back
    const [w, l] = [Math.min(11, (c - a) * 0.42), Math.min(9, (d - b) * 0.35)];
    const [x, z] = [(a + c) / 2 - front[0] * ((c - a) / 2 - w / 2 - 1.5) + (front[1] ? (c - a) * 0.12 : 0), (b + d) / 2 - front[1] * ((d - b) / 2 - l / 2 - 1.5)];
    parts.box(kit.outer, [w, 7.6, l, x, y, z]);
    parts.box(kit.mid, [w + 1.2, 0.6, l + 1.2, x, y + 7.6, z]);
    parts.box(metal, front[1] ? [2.8, 6.6, 0.12, x, y, z + front[1] * (l / 2 + 0.05)] : [0.12, 6.6, 2.8, x + front[0] * (w / 2 + 0.05), y, z]);
    return y + 8.2;
  }
  if (spec.top === "frame") {
    const [w, l] = [Math.min(16, (c - a) * 0.5), Math.min(13, (d - b) * 0.5)];
    const [x0, z0] = [front[0] > 0.5 ? c - w - 0.6 : a + 0.6, front[1] > 0.5 ? d - l - 0.6 : b + 0.6];
    for (const [x, z] of [[x0, z0], [x0 + w, z0], [x0, z0 + l], [x0 + w, z0 + l]]) parts.box(dark, [0.45, 7.6, 0.45, x, y, z]);
    for (const x of [x0, x0 + w]) parts.box(dark, [0.45, 0.6, l + 1.2, x, y + 7.6, z0 + l / 2]);
    for (let z = z0; z <= z0 + l + 0.1; z += 1.15) parts.box(timber, [w + 1.4, 0.5, 0.2, x0 + w / 2, y + 8.1, z]);
    const puffs: THREE.Vector4[] = [];
    for (const { from, to, out } of ground(areas).edges) if (out[0] * front[0] + out[1] * front[1] > 0.9) {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      parts.box(pale, out[0] ? [1.4, 1.1, long - 1, from[0] - out[0], y, (from[1] + to[1]) / 2] : [long - 1, 1.1, 1.4, (from[0] + to[0]) / 2, y, from[1] - out[1]]);
      hanging(from, to, out, y + 1, puffs);
    }
    if (puffs.length) group.add(foliage(puffs, 70, 0.18, 41, 0));
    return y + 8.6;
  }
  return y;
};
