import * as THREE from "three";
import type { Plot } from "@/lib/floor-plan";
import type { Area } from "@/lib/outline";
import { layFeet, scanned, solid } from "./assets";
import { collector } from "./roofs";

/**
 * The ground of a real stand: its own shape and size, with the road along the front.
 * Everything is in feet around the middle of the house, and the road lies towards +z.
 */

/** As wide as a street of 7 metres */
const ROAD = 23;

const sidesOf = ({ corners }: Plot) => corners.map((a, i) => [a, corners[(i + 1) % corners.length]] as const);
export const isInside = ({ corners }: Plot, x: number, z: number) => {
  let inside = false;
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
};
const toSide = ([[ax, az], [bx, bz]]: readonly [readonly [number, number], readonly [number, number]], x: number, z: number) => {
  const [dx, dz] = [bx - ax, bz - az];
  const k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * k, z - az - dz * k);
};
const boxOf = ({ corners }: Plot): Area => {
  const [xs, zs] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
};
/** The roads as upright rectangles: one in front, and one beside the stand when it is on a corner */
const roadsOf = (plot: Plot): Area[] => {
  const [x0, z0, x1, z1] = boxOf(plot);
  const [left, right] = [plot.beside === "left" ? ROAD : 0, plot.beside === "right" ? ROAD : 0];
  return [[x0 - Math.max(left, 4), z1, x1 + Math.max(right, 4), z1 + ROAD], ...(left ? [[x0 - ROAD, z0, x0, z1] as Area] : []), ...(right ? [[x1, z0, x1 + ROAD, z1] as Area] : [])];
};

/** Middle of the stand with its roads, and how far its furthest corner is from there and from the house */
export const extentOf = (plot: Plot) => {
  const spots = [...plot.corners, ...roadsOf(plot).flatMap(([a, b, c, d]): [number, number][] => [[a, b], [c, b], [a, d], [c, d]])];
  const [xs, zs] = [spots.map((s) => s[0]), spots.map((s) => s[1])];
  const middle: [number, number] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  const far = ([x, z]: [number, number]) => Math.max(...spots.map((s) => Math.hypot(s[0] - x, s[1] - z)));
  return { middle, round: far(middle), fromHouse: far([0, 0]) };
};

/** The lawn, the line along the sides, a peg in every corner, and the road */
export const layStand = (plot: Plot, grass: THREE.Material) => {
  const group = new THREE.Group();
  const parts = collector();
  const shape = new THREE.Shape(plot.corners.map(([x, z]) => new THREE.Vector2(x, -z)));
  const lawn = solid(layFeet(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)), grass);
  lawn.castShadow = false;
  const earth = new THREE.MeshStandardMaterial({ color: "#6b5a4a", roughness: 1 });
  const under = solid(new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false }).rotateX(-Math.PI / 2), earth, 0, -1.23, 0);
  under.castShadow = false;
  group.add(lawn, under);
  const line = new THREE.MeshStandardMaterial({ color: "#f1eee6", roughness: 0.9 });
  for (const [[ax, az], [bx, bz]] of sidesOf(plot)) {
    const long = Math.hypot(bx - ax, bz - az);
    if (long < 0.3) continue;
    group.add(Object.assign(solid(new THREE.BoxGeometry(long, 0.22, 0.5), line, (ax + bx) / 2, 0.08, (az + bz) / 2), { castShadow: false }));
    group.children.at(-1)!.rotation.y = -Math.atan2(bz - az, bx - ax);
    parts.box(line, [0.9, 2, 0.9, ax, 0, az]);
  }
  const tar = scanned("render", { color: "#70757a", roughness: 1 });
  for (const [a, b, c, d] of roadsOf(plot)) {
    const road = solid(new THREE.BoxGeometry(c - a, 0.6, d - b), tar, (a + c) / 2, -0.36, (b + d) / 2);
    road.castShadow = false;
    group.add(road);
  }
  // Where the main house comes later
  if (plot.later) {
    const [a, b, c, d] = plot.later;
    for (const [w, l, x, z] of [[c - a, 0.45, (a + c) / 2, b], [c - a, 0.45, (a + c) / 2, d], [0.45, d - b, a, (b + d) / 2], [0.45, d - b, c, (b + d) / 2]]) parts.box(line, [w, 0.12, l, x, 0, z]);
  }
  parts.into(group);
  return group;
};

/** The way from a door to the road as strips of ground. It goes round whatever stands in front, and round a missing corner of the stand. */
export const wayOut = (plot: Plot, x: number, z: number, w: number, blocked: Area[]): Area[] => {
  const [[ax, end], [bx]] = [plot.corners[plot.road], plot.corners[(plot.road + 1) % plot.corners.length]];
  const [from, to] = [Math.min(ax, bx), Math.max(ax, bx)];
  const half = w / 2;
  const free = ([a, b, c, d]: Area) => {
    if (blocked.some((o) => a < o[2] - 0.1 && c > o[0] + 0.1 && b < o[3] - 0.1 && d > o[1] + 0.1)) return false;
    for (let pz = b + 0.2; pz < d - 0.2; pz += 1.5) if (!isInside(plot, a + 0.1, pz) || !isInside(plot, c - 0.1, pz)) return false;
    return true;
  };
  const down = (at: number, start: number): Area => [at - half, start, at + half, end];
  const reaches = (at: number, start: number) => at - half > from - 0.1 && at + half < to + 0.1 && free(down(at, start));
  if (reaches(x, z)) return [down(x, z)];
  const [turn, deep] = [z + 3.4, Math.min(w, 9)];
  for (let n = 1; n < 400; n++) for (const at of [x - n, x + n]) {
    const across: Area = [Math.min(x, at) - half, turn, Math.max(x, at) + half, turn + deep];
    if (reaches(at, turn + deep) && free(across)) return [[x - half, z, x + half, turn], across, down(at, turn + deep)];
  }
  return [[x - half, z, x + half, z + wayTo(plot, x, z, 0, 1)]];
};
/** How far it is to the side of the stand in one direction */
export const wayTo = (plot: Plot, x: number, z: number, dx: number, dz: number) => { let n = 0; while (n < 900 && isInside(plot, x + dx * (n + 1), z + dz * (n + 1))) n++; return n; };

/** Places for trees: in the corners first, then along the sides of a large garden. They stay off the house, the ways and the view of the front. */
export const treeSpots = (plot: Plot, house: Area, areas: Area[], keep: Area[]) => {
  const sides = sidesOf(plot);
  const clockwise = sides.reduce((s, [[x, z], [p, q]]) => s + x * q - p * z, 0) > 0;
  const gap = ([a, b, c, d]: Area, x: number, z: number) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
  const out: { x: number; z: number; size: number }[] = [];
  const place = (x: number, z: number, wish: number, apart: number) => {
    if (!isInside(plot, x, z) || sides.some((s) => toSide(s, x, z) < 3.5)) return;
    const front = z > house[3];
    if (front && x > house[0] - 3 && x < house[2] + 3) return;
    const room = Math.min(...areas.map((a) => gap(a, x, z)));
    const size = Math.min(wish, front ? 0.55 : 1.1, room / 6.2);
    if (size < 0.42 || keep.some((a) => gap(a, x, z) < 4.5 * size + 0.5) || out.some((t) => Math.hypot(t.x - x, t.z - z) < apart)) return;
    out.push({ x, z, size });
  };
  sides.forEach(([[x, z]], i) => {
    const [px, pz] = plot.corners.at(i - 1)!;
    const [nx, nz] = sides[i][1];
    const [a, b] = [Math.hypot(px - x, pz - z) || 1, Math.hypot(nx - x, nz - z) || 1];
    const [ux, uz] = [(px - x) / a + (nx - x) / b, (pz - z) / a + (nz - z) / b];
    const long = Math.hypot(ux, uz);
    // Halfway between the two sides, and about as far from both of them
    if (long > 0.35) place(x + (ux / long) * 8, z + (uz / long) * 8, i % 2 ? 0.95 : 1.1, 12);
  });
  sides.forEach(([[ax, az], [bx, bz]]) => {
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const [ix, iz] = clockwise ? [-(bz - az) / long, (bx - ax) / long] : [(bz - az) / long, -(bx - ax) / long];
    const count = Math.floor(long / 34);
    for (let n = 1; n <= count && out.length < 9; n++) { const k = n / (count + 1); place(ax + (bx - ax) * k + ix * 6.5, az + (bz - az) * k + iz * 6.5, n % 2 ? 0.7 : 0.9, 27); }
  });
  return out;
};

/** Where the length of each side is written: just outside the stand */
export const sideMarks = (plot: Plot) => {
  const sides = sidesOf(plot);
  const clockwise = sides.reduce((s, [[x, z], [p, q]]) => s + x * q - p * z, 0) > 0;
  const around = sides.reduce((s, [[x, z], [p, q]]) => s + Math.hypot(p - x, q - z), 0);
  return sides.flatMap(([[ax, az], [bx, bz]], i) => {
    const feet = Math.hypot(bx - ax, bz - az);
    if (feet < around * 0.035) return [];
    const [ox, oz] = clockwise ? [(bz - az) / feet, -(bx - ax) / feet] : [-(bz - az) / feet, (bx - ax) / feet];
    return [{ x: (ax + bx) / 2, z: (az + bz) / 2, ox, oz, feet, road: i === plot.road }];
  });
};
