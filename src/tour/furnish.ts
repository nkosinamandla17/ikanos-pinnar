import * as THREE from "three";
import type { FoundRoom, RoomKind, Shape } from "@/lib/floor-plan";
import { FURNITURE, type Kind } from "@/lib/tour";
import { block, darkMetal, gloss, marble, plainly } from "./assets";
import { buildFurniture } from "./furniture";

/** Puts everyday furniture in each room, so its size is easy to judge. Pieces keep clear of doors, and are left out where they don't fit. */

interface Door { x: number; z: number; w: number; nx: number; nz: number; fill: string }
interface Spot { x: number; z: number; turn: number }
interface Box { x0: number; z0: number; x1: number; z1: number }
type Piece = Kind | "counter";

const sizeOf = (piece: Piece) => (piece === "counter" ? { w: 6, d: 2, h: 3 } : FURNITURE[piece]);
const boxAt = (piece: Piece, { x, z, turn }: Spot, more = 0): Box => {
  const { w, d } = sizeOf(piece);
  const [a, b] = turn % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
  return { x0: x - a - more, z0: z - b - more, x1: x + a + more, z1: z + b + more };
};
const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/**
 * A light copy of a model. The ones made to be seen from close by have up to 290,000 triangles, far more than anyone can see from above.
 * Corners that are close together and face the same way become one, and parts of the same material become one shape.
 */
const lighten = (model: THREE.Object3D, grain = 0.18) => {
  model.updateMatrixWorld(true);
  const lists = new Map<THREE.Material, { ids: Map<number, number>; sums: number[][]; index: number[]; coloured: boolean }>();
  const [p, n, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix3()];
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { index, attributes: { position, normal, uv, color } } = o.geometry as THREE.BufferGeometry;
    const material = [o.material].flat()[0] as THREE.Material;
    const list = lists.get(material) ?? { ids: new Map(), sums: [], index: [], coloured: false };
    lists.set(material, list);
    if (color) list.coloured = true;
    turn.getNormalMatrix(o.matrixWorld);
    const corner: number[] = [];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      if (normal) n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize(); else n.set(0, 1, 0);
      const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const side = x > y && x > z ? (n.x > 0 ? 0 : 1) : y > z ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
      const key = p.toArray().reduce((k, v) => k * 512 + Math.round(v / grain) + 256, 0) * 8 + side;
      let id = list.ids.get(key);
      if (id === undefined) { id = list.sums.length; list.ids.set(key, id); list.sums.push([0, 0, 0, 0, 0, 0, 0, uv?.getX(i) ?? 0, uv?.getY(i) ?? 0, 0, 0, 0]); }
      const sum = list.sums[id];
      sum[0]++; sum[1] += p.x; sum[2] += p.y; sum[3] += p.z; sum[4] += n.x; sum[5] += n.y; sum[6] += n.z;
      for (let k = 0; k < 3; k++) sum[9 + k] += color ? color.getComponent(i, k) : 1;
      corner.push(id);
    }
    const total = index ? index.count : position.count;
    for (let i = 0; i + 2 < total; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => corner[index ? index.getX(i + k) : i + k]);
      if (a !== b && b !== c && c !== a) list.index.push(a, b, c);
    }
    o.geometry.dispose();
  });
  const group = new THREE.Group();
  lists.forEach(({ sums, index, coloured }, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(sums.flatMap((s) => [s[1] / s[0], s[2] / s[0], s[3] / s[0]]), 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(sums.flatMap((s) => n.set(s[4], s[5], s[6]).normalize().toArray()), 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(sums.flatMap((s) => [s[7], s[8]]), 2));
    if (coloured) geometry.setAttribute("color", new THREE.Float32BufferAttribute(sums.flatMap((s) => [s[9] / s[0], s[10] / s[0], s[11] / s[0]]), 3));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = !material.transparent;
    group.add(mesh);
  });
  return group;
};

const models = new Map<Piece, THREE.Object3D>();
const modelOf = (piece: Piece) => {
  let model = models.get(piece);
  if (!model) {
    model = lighten(piece === "counter" ? new THREE.Group().add(block(6, 2.8, 1.9, gloss("#6f7a78", 0.4)), block(6.05, 0.14, 2, marble("White"), 0, 2.8)) : plainly(() => buildFurniture(piece)));
    models.set(piece, model);
  }
  return model;
};
/** Builds the furniture a piece at a time while nothing else is going on, so looking inside doesn't make anyone wait */
export const readyFurniture = async () => {
  for (const piece of ["bed", "sofa", "wardrobe", "nightstand", "coffee", "tv", "table", "chair", "plant", "counter", "stove", "fridge", "shower", "basin", "toilet", "rug"] as Piece[]) {
    await new Promise<void>((done) => ("requestIdleCallback" in window ? window.requestIdleCallback(() => done(), { timeout: 2000 }) : setTimeout(done, 60)));
    modelOf(piece);
  }
};

/** Steps along the longer side of a room: one flight, or two side by side when the room is wide. On the top floor they go down. */
const stairs = (group: THREE.Group, { left, right, back, front }: { left: number; right: number; back: number; front: number }, floor: (x: number, z: number) => boolean, base: number, top: boolean) => {
  const alongX = right - left > front - back;
  const [slim, long] = alongX ? [front - back, right - left] : [right - left, front - back];
  const two = slim > 6.2;
  const wide = Math.min(3.6, two ? slim / 2 - 0.15 : slim - 0.2);
  const count = two ? 7 : 14;
  const deep = Math.min(0.95, (long - (two ? wide : 0)) / count);
  const [tread, metal] = [gloss("#d8d2c6", 0.5), darkMetal()];
  const put = (across: number, along: number, w: number, d: number, step: number) => {
    const [x, z] = alongX ? [left + along, back + across] : [left + across, front - along];
    if (!floor(x, z)) return;
    // Going down, each step is darker than the one before
    const material = top ? gloss(`#${new THREE.Color("#d8d2c6").multiplyScalar(Math.max(0.12, 1 - step * 0.075)).getHexString()}`, 0.7) : tread;
    const h = top ? 0.04 : 0.62 * step;
    group.add(alongX ? block(d, h, w, material, x, base, z, 0.02) : block(w, h, d, material, x, base, z, 0.02));
  };
  for (let i = 0; i < count; i++) put(wide / 2 + 0.1, deep * (i + 0.5), wide, deep - (top ? 0.06 : 0), i + 1);
  if (two) {
    const end = deep * count;
    put(slim / 2, end + Math.min(wide, long - end) / 2, slim - 0.2, Math.min(wide, long - end), count);
    for (let i = 0; i < count; i++) put(slim - wide / 2 - 0.1, end - deep * (i + 0.5), wide, deep - (top ? 0.06 : 0), count + i + 1);
  }
  if (top) { const m = two ? slim / 2 : wide + 0.25; const l = deep * count; group.add(alongX ? block(l, 3, 0.12, metal, left + l / 2, base, back + m, 0.01) : block(0.12, 3, l, metal, left + m, base, front - l / 2, 0.01)); }
};

/** `top` is true on the highest floor of a house that has more than one */
export const furnish = (shape: Shape, ids: Uint8Array, rooms: (FoundRoom & { kind: RoomKind })[], doors: Door[], base: number, top = false) => {
  const group = new THREE.Group();

  for (const room of rooms) {
    const { cell, x0, y0, w, h } = shape;
    const floor = (x: number, z: number) => {
      const [i, j] = [Math.floor((x - x0) / cell), Math.floor((z - y0) / cell)];
      return i >= 0 && j >= 0 && i < w && j < h && ids[j * w + i] === room.id;
    };
    const cells: [number, number][] = [];
    let [left, right, back, front] = [1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < ids.length; i++) if (ids[i] === room.id) {
      const [x, z] = [x0 + ((i % w) + 0.5) * cell, y0 + (Math.floor(i / w) + 0.5) * cell];
      left = Math.min(left, x); right = Math.max(right, x); back = Math.min(back, z); front = Math.max(front, z);
      cells.push([x, z]);
    }
    if (!cells.length) continue;
    const middle = { x: cells.reduce((s, c) => s + c[0], 0) / cells.length, z: cells.reduce((s, c) => s + c[1], 0) / cells.length };
    const near = doors.map((d) => {
      const deep = d.fill === "window" ? 1.2 : 2.9;
      const [a, b] = Math.abs(d.nx) > 0.7 ? [deep, d.w / 2 + 0.2] : [d.w / 2 + 0.2, deep];
      return { window: d.fill === "window", box: { x0: d.x - a, z0: d.z - b, x1: d.x + a, z1: d.z + b } };
    });
    const taken: Box[] = [];
    const fits = (piece: Piece, spot: Spot) => {
      const box = boxAt(piece, spot);
      for (let x = box.x0 + 0.1; ; x = Math.min(x + 0.4, box.x1 - 0.1)) {
        for (let z = box.z0 + 0.1; ; z = Math.min(z + 0.4, box.z1 - 0.1)) { if (!floor(x, z)) return false; if (z >= box.z1 - 0.1) break; }
        if (x >= box.x1 - 0.1) break;
      }
      return !taken.some((t) => hits(t, box)) && !near.some((d) => hits(d.box, box) && (!d.window || sizeOf(piece).h > 3.2));
    };
    const put = (piece: Piece, spot: Spot, solid = true) => {
      const model = modelOf(piece).clone();
      model.position.set(spot.x, base, spot.z);
      model.rotation.y = (-spot.turn * Math.PI) / 2;
      group.add(model);
      if (solid) taken.push(boxAt(piece, spot, 0.15));
      return spot;
    };
    /** The best place with its back to a wall. `middling` wants the middle of the wall, otherwise a corner is better. */
    const against = (piece: Piece, middling: boolean, turns = [0, 1, 2, 3], beside?: Spot): Spot | null => {
      const { d, w: wide } = sizeOf(piece);
      let best: { spot: Spot; score: number } | null = null;
      for (const turn of turns) {
        const [bx, bz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][turn];
        for (let x = left; x <= right; x += 0.4) for (let z = back; z <= front; z += 0.4) {
          const behind = d / 2 + 0.35;
          const wall = [-0.42, 0, 0.42].every((k) => !floor(x + bx * behind + bz * wide * k, z + bz * behind + bx * wide * k));
          if (!wall || !fits(piece, { x, z, turn })) continue;
          const along = bx ? Math.abs(z - middle.z) : Math.abs(x - middle.x);
          const score = (middling ? -along : along) - (beside ? Math.hypot(x - beside.x, z - beside.z) * 2 : 0);
          if (!best || score > best.score) best = { spot: { x, z, turn }, score };
        }
      }
      return best && put(piece, best.spot);
    };
    /** Moves a spot forward and sideways, as seen from the piece standing there */
    const from = ({ x, z, turn }: Spot, ahead: number, side = 0, more = 0): Spot => {
      const [fx, fz] = [[0, 1], [-1, 0], [0, -1], [1, 0]][turn];
      return { x: x + fx * ahead - fz * side, z: z + fz * ahead + fx * side, turn: (turn + more) % 4 };
    };
    const maybe = (piece: Piece, spot: Spot, solid = true) => { if (fits(piece, spot)) put(piece, spot, solid); };

    if (room.kind === "stairs") stairs(group, { left, right, back, front }, floor, base, top);
    else if (room.kind === "balcony") against("plant", false);
    else if (room.kind === "bedroom") {
      const bed = against("bed", true);
      if (bed) {
        for (const s of [-1, 1]) maybe("nightstand", from(bed, -2.6, s * 3.4));
      }
      against("wardrobe", false);
    } else if (room.kind === "living") {
      const sofa = against("sofa", true);
      if (sofa) {
        const rug = from(sofa, 4.6);
        if (fits("rug", rug)) put("rug", rug, false);
        maybe("coffee", from(sofa, 4.2));
        against("tv", true, [(sofa.turn + 2) % 4], sofa);
      }
      if (room.area > 190) {
        // A table in the clearest spot left
        let best: { spot: Spot; score: number } | null = null;
        for (const turn of [0, 1]) for (let x = left; x <= right; x += 1) for (let z = back; z <= front; z += 1) {
          const box = boxAt("table", { x, z, turn }, 1.7);
          if (taken.some((t) => hits(t, box)) || near.some((d) => !d.window && hits(d.box, box)) || ![[box.x0, box.z0], [box.x1, box.z0], [box.x0, box.z1], [box.x1, box.z1], [x, z]].every(([a, b]) => floor(a, b))) continue;
          const score = Math.min(...taken.map((t) => Math.hypot((t.x0 + t.x1) / 2 - x, (t.z0 + t.z1) / 2 - z)), 40);
          if (!best || score > best.score) best = { spot: { x, z, turn }, score };
        }
        if (best) { const t = put("table", best.spot); for (const side of [-1, 1]) for (const way of [1, -1]) put("chair", from(t, way * 2, side * 1.2, way === 1 ? 2 : 0), false); }
      }
      against("plant", false);
    } else if (room.kind === "kitchen") {
      const counter = against("counter", true);
      if (counter) for (const [piece, s] of [["stove", 1], ["fridge", -1]] as [Kind, number][]) { const side = from(counter, (FURNITURE[piece].d - 2) / 2, s * (3 + FURNITURE[piece].w / 2 + 0.17)); if (fits(piece, side)) put(piece, side); else against(piece, false); }
      else { against("stove", false); against("fridge", false); }
    } else if (room.kind === "bathroom") {
      against("shower", false);
      against("toilet", false);
      if (!against("basin", true)) against("basin", false);
    } else if (room.kind === "study") {
      const desk = against("desk", true);
      if (desk) maybe("chair", from(desk, 1.9, 0, 2));
      against("bookcase", false);
    }
  }
  return group;
};
