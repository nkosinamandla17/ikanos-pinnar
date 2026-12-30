import * as THREE from "three";
import { ROOMS, lengthOf, roomsOf, shapeOf, type Kind, type PlanWall, type RoomKind, type Shape } from "@/lib/floor-plan";
import { areasOf, depthAt, tilesOf, type Area } from "@/lib/outline";
import type { Wall } from "@/lib/plan";
import { coverOf, type RoofChoice } from "@/lib/roof";
import { VERANDA, roofShape, type RoofShape, type RoofSize, type Side } from "@/lib/roof-shape";
import { showArea } from "@/lib/units";
import { darkMetal, dispose, gloss, glow, layFeet, lightFromGarden, scanned, solid } from "./assets";
import { WALL_FINISH, buildTree, easel, foliage, interior } from "./house";
import { furnish, readyFurniture } from "./furnish";
import { THICK, buildSlopes, collector, flatTop } from "./roofs";

/** A house built from the walls of a floor plan. Sizes are in feet; the bottom of the drawing faces +z, towards the viewer. */
export interface PlanModel extends RoofChoice {
  walls: PlanWall[];
  /** What each room is, by a spot inside it */
  rooms: { x: number; y: number; kind: RoomKind }[];
  floors: number;
  wall: Wall;
}

const STOREY = 10;
/** Height of the floor above the garden */
const BASE = 0.5;
const HEAD = 7.4;
const EAVES = 2;
const YARD = 10;
const FOV = 26;

const FLOORING: Record<RoomKind, () => THREE.MeshStandardMaterial> = {
  living: () => scanned("tile", { until: "#d8d5cd", color: "#f3f0ea", roughness: 0.4 }),
  bedroom: () => scanned("oak", { until: "#c79a63", roughness: 0.6 }),
  kitchen: () => scanned("tile", { until: "#c4c6c4", color: "#dfe3e1", roughness: 0.45 }),
  bathroom: () => scanned("tile", { until: "#a9b2b5", color: "#b9c4c8", roughness: 0.35 }),
  passage: () => scanned("tile", { until: "#d8d5cd", color: "#f3f0ea", roughness: 0.4 }),
  garage: () => scanned("render", { color: "#a7a8a6", roughness: 0.95 }),
  study: () => scanned("walnut", { until: "#76503a", roughness: 0.6 }),
  store: () => scanned("render", { color: "#b9b7b1", roughness: 0.95 }),
};

/** A flat piece lying at height y */
const lying = ([x0, z0, x1, z1]: Area, y: number) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);

/** What stands in an opening once its width and place are known */
type Fill = "door" | "double" | "garage" | "window" | "open";
export const fillOf = (kind: Kind, w: number, outside: boolean, upstairs = false): Fill => {
  if (kind === "window" || (upstairs && outside)) return "window";
  if (kind === "gap") return "open";
  return w > 7 && outside ? "garage" : w > 4.6 ? "double" : "door";
};

interface Doorway { x: number; z: number; w: number; nx: number; nz: number; fill: Fill }

const buildWalls = (walls: PlanWall[], shape: Shape, { floors, wall }: PlanModel, inside: boolean, evening: boolean) => {
  const group = new THREE.Group();
  const parts = collector();
  const outer = WALL_FINISH[wall]();
  const paint = scanned("render", { color: "#f3efe7", roughness: 0.95, relief: 0.4 });
  const cut = new THREE.MeshStandardMaterial({ color: "#4a4d50", roughness: 0.9 });
  const pale = scanned("render", { color: "#f3f1ec", roughness: 0.9, relief: 0.5 });
  const charcoal = scanned("render", { color: "#303337", roughness: 0.8, relief: 0.5 });
  const frame = wall === "charcoal" ? new THREE.MeshStandardMaterial({ color: "#e9e7e2", roughness: 0.6 }) : darkMetal();
  const timber = scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
  const leafIn = gloss("#efece5", 0.4);
  const steelDoor = gloss(wall === "charcoal" ? "#8d6a4c" : "#2b2e31", 0.45);
  // From outside you see a lit room through each window. With the roof off you see the real one.
  const pane = inside
    ? new THREE.MeshStandardMaterial({ color: "#cfe0e6", roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: "#5c6a72", roughness: 0.03, metalness: 0.75, emissive: "#ffffff", emissiveMap: interior(), emissiveIntensity: evening ? 1.15 : 0.3 });
  const lit = glow("#ffdca6", evening ? 2.2 : 1.25);
  const doorways: Doorway[] = [];
  const at = (x: number, z: number) => {
    const [i, j] = [Math.floor((x - shape.x0) / shape.cell), Math.floor((z - shape.y0) / shape.cell)];
    return i < 0 || j < 0 || i >= shape.w || j >= shape.h ? 2 : shape.d[j * shape.w + i];
  };

  for (const w of walls) {
    const len = lengthOf(w);
    if (len < 0.2) continue;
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
    const from = -run[0];
    const to = len + run[1];
    /** What is on each side of a spot along the wall: true when it's outdoors */
    const sides = (s: number) => [1, -1].map((k) => { const r = k * (w.t / 2 + shape.cell * 1.6); return at(w.a[0] + ux * s + nx * r, w.a[1] + uz * s + nz * r); });
    const openings = w.openings.map((o) => ({ ...o, s0: Math.max(from + 0.2, o.at - o.w / 2), s1: Math.min(to - 0.2, o.at + o.w / 2) })).filter((o) => o.s1 - o.s0 > 0.8);
    // Cut the wall wherever something changes: an opening begins or ends, or indoors turns to outdoors
    const cuts = new Set<number>([from, to, ...openings.flatMap((o) => [o.s0, o.s1])]);
    let last: boolean[] | null = null;
    const looks: { s: number; out: boolean[] }[] = [];
    for (let s = Math.max(0, from) + 0.15; s < Math.min(len, to); s += 0.3) {
      const seen = sides(s);
      if (seen.includes(1)) continue; // another wall is in the way
      const out = seen.map((v) => v === 2);
      if (!last || out[0] !== last[0] || out[1] !== last[1]) { if (last) cuts.add(s - 0.15); looks.push({ s, out }); }
      last = out;
    }
    const facing = (s: number) => (looks.filter((l) => l.s <= s + 0.16).pop() ?? looks[0])?.out ?? [true, true];
    const place = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)).setPosition(w.a[0], 0, w.a[1]);
    /** A length of wall between two heights, each face in its own finish */
    const piece = (s0: number, s1: number, y0: number, y1: number, open = false) => {
      if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
      const box = new THREE.BoxGeometry(s1 - s0, y1 - y0, w.t).translate((s0 + s1) / 2, (y0 + y1) / 2, 0).toNonIndexed().applyMatrix4(place);
      layFeet(box);
      const [front, back] = facing((s0 + s1) / 2);
      const end = front || back ? outer : paint;
      const top = inside ? cut : pale;
      // BoxGeometry's faces come in the order right, left, top, bottom, front, back
      [open ? pale : end, open ? pale : end, top, pale, front ? outer : paint, back ? outer : paint].forEach((material, n) => {
        const side = new THREE.BufferGeometry();
        for (const name of ["position", "normal", "uv"]) { const a = box.attributes[name] as THREE.BufferAttribute; side.setAttribute(name, new THREE.BufferAttribute(a.array.slice(n * 6 * a.itemSize, (n + 1) * 6 * a.itemSize), a.itemSize)); }
        parts.add(material, side);
      });
      box.dispose();
    };
    const marks = [...cuts].sort((a, b) => a - b);
    for (let f = 0; f < (inside ? 1 : floors); f++) {
      const y = f * STOREY;
      const ground = f === 0 ? 0 : y;
      const top = y + STOREY - (inside ? 0.6 : 0);
      for (let i = 0; i < marks.length - 1; i++) {
        const [s0, s1] = [marks[i], marks[i + 1]];
        const mid = (s0 + s1) / 2;
        const o = openings.find((q) => mid > q.s0 && mid < q.s1);
        if (!o) { piece(s0, s1, ground, top); continue; }
        const out = facing(mid);
        const outside = out[0] || out[1];
        const fill = fillOf(o.kind, o.s1 - o.s0, outside, f > 0);
        const sill = fill === "window" ? y + BASE + (o.s1 - o.s0 < 2.7 && outside ? 4 : 2.6) : y + BASE;
        const head = y + HEAD + (fill === "garage" ? 0.4 : 0);
        piece(s0, s1, ground, sill, true);
        piece(s0, s1, head, top, true);
        if (s0 !== o.s0) continue;
        const [a, b] = [o.s0, o.s1];
        const wide = b - a;
        const tall = head - sill;
        const m = (a + b) / 2;
        const box = (material: THREE.Material, bw: number, bh: number, bd: number, s: number, by: number, z = 0) => parts.box(material, [bw, bh, bd, s, by, z], place);
        /** Which way is out, along the wall's own z */
        const outward = out[0] ? 1 : -1;
        if (f === 0) doorways.push({ x: w.a[0] + ux * m, z: w.a[1] + uz * m, w: wide, nx: nx * (out[0] ? 1 : -1), nz: nz * (out[0] ? 1 : -1), fill: outside ? fill : fill === "window" ? "window" : "open" });
        const deep = Math.min(0.3, w.t * 0.6);
        const rim = (material: THREE.Material, t = 0.17) => { for (const s of [a + t / 2, b - t / 2]) box(material, t, tall, deep, s, sill); box(material, wide, t, deep, m, head - t); };
        if (fill === "window") {
          rim(frame); box(frame, wide, 0.17, deep, m, sill);
          const bars = Math.max(1, Math.round(wide / 2.6));
          for (let n = 1; n < bars; n++) box(frame, 0.12, tall, 0.16, a + (wide * n) / bars, sill);
          if (tall > 4) box(frame, wide, 0.12, 0.16, m, head - 1.35);
          parts.add(pane, inside ? new THREE.PlaneGeometry(wide, tall).translate(m, sill + tall / 2, 0) : new THREE.PlaneGeometry(wide, tall).rotateY(outward > 0 ? 0 : Math.PI).translate(m, sill + tall / 2, 0), place);
          if (outside) box(pale, wide + 0.5, 0.22, 0.55, m, sill - 0.22, outward * (w.t / 2 + 0.12)); // sill
        } else if (fill === "garage") {
          rim(frame, 0.25);
          for (let n = 0; n < 5; n++) box(steelDoor, wide - 0.5, tall / 5 - 0.08, 0.16, m, sill + (tall / 5) * n);
        } else if (fill !== "open") {
          rim(outside ? frame : leafIn, 0.15);
          const leaf = outside ? timber : leafIn;
          const count = fill === "double" ? 2 : 1;
          const lw = (wide - 0.3) / count;
          for (let n = 0; n < count; n++) {
            const atEnd = count === 2 ? n === 1 : ((o.turn ?? 0) & 1) === 1;
            const swing = (o.turn ?? 0) & 2 ? 1 : -1;
            // Inside doors stand open, so you can see from room to room
            const open = inside && !outside ? 1.25 : 0;
            const leafAt = new THREE.Matrix4().makeRotationY((atEnd ? 1 : -1) * swing * open).setPosition(atEnd ? b - 0.15 : a + 0.15, 0, 0).premultiply(place);
            parts.box(leaf, [lw - 0.05, tall - 0.2, 0.14, ((atEnd ? -1 : 1) * lw) / 2, sill + 0.02, 0], leafAt);
            for (const s of [-1, 1]) parts.box(frame, [0.36, 0.08, 0.1, (atEnd ? -1 : 1) * (lw - 0.45), sill + 3.1, s * 0.14], leafAt);
            if (outside) for (const v of [0.24, 0.5, 0.76]) parts.box(frame, [lw - 0.7, 0.04, 0.02, ((atEnd ? -1 : 1) * lw) / 2, sill + tall * v, outward * 0.08], leafAt);
          }
          if (outside && !inside) {
            // A small canopy with a light under it
            box(charcoal, wide + 2, 0.35, 2.6, m, head + 0.35, outward * (w.t / 2 + 1.3));
            box(lit, wide + 1, 0.05, 0.08, m, head + 0.3, outward * (w.t / 2 + 2.3));
          }
        }
      }
    }
  }
  parts.into(group);
  return { group, outer, doorways };
};

/** Where an extra wing goes on a house that is one plain box: over the front door, if there is room */
const wingFor = ([x0, z0, x1, z1]: Area, roof: PlanModel["roof"], doorways: Doorway[]): RoofSize["wing"] => {
  const door = doorways.filter((d) => d.fill === "door" || d.fill === "double").sort((a, b) => b.nz + b.w * 0.15 - (a.nz + a.w * 0.15))[0];
  const side: Side = !door || door.nz > 0.7 ? "front" : door.nz < -0.7 ? "back" : door.nx > 0 ? "right" : "left";
  const across = side === "front" || side === "back";
  const [from, to, deep] = across ? [x0, x1, z1 - z0] : [z0, z1, x1 - x0];
  const half = roof === "valley" ? Math.min(6.5, (to - from) * 0.24, deep * 0.3) : Math.min((to - from) * 0.24, deep * 0.42);
  const spot = door ? (across ? door.x : door.z) : from + (to - from) * 0.34;
  return { side, at: Math.min(to - half - EAVES, Math.max(from + half + EAVES, spot)), half, reach: roof === "valley" ? 5 : 0.6 };
};
const roofOf = (areas: Area[], { roof, floors }: PlanModel, doorways: Doorway[]) =>
  roofShape(roof, { areas, height: floors * STOREY, over: EAVES, wing: areas.length === 1 ? wingFor(areas[0], roof, doorways) : undefined });

const buildRoof = (areas: Area[], model: PlanModel, shape: RoofShape, outer: THREE.Material, evening: boolean, doorways: Doorway[]) => {
  if (model.roof === "flat") {
    const edge = new THREE.MeshStandardMaterial({ color: model.wall === "render" || model.wall === "brick" ? "#f3f1ec" : "#2f3235", roughness: 0.7 });
    return flatTop(areas.map(([a, b, c, d]) => [a - EAVES, b - EAVES, c + EAVES, d + EAVES]), model.floors * STOREY, 1.2, edge, coverOf(model) === "planted");
  }
  // Posts stay out of the way of the doors
  const clear = (x: number, z: number) => doorways.every((d) => d.fill === "window" || d.fill === "open" || (x - d.x) * d.nx + (z - d.z) * d.nz < 0 || Math.abs((x - d.x) * d.nz - (z - d.z) * d.nx) > d.w / 2 + 0.8);
  return buildSlopes({ choice: model, shape, wall: outer, evening, clear });
};

const buildGarden = (areas: Area[], doorways: Doorway[], box: Area, yard: number, under: number) => {
  const group = new THREE.Group();
  const parts = collector();
  const [x0, z0, x1, z1] = [box[0] - yard, box[1] - yard, box[2] + yard, box[3] + yard];
  const grass = scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 });
  const paving = scanned("tile", { until: "#c9c6bf", color: "#dadbdb", roughness: 0.8 });
  const dark = scanned("tile", { until: "#7b7e82", color: "#8d9195", roughness: 0.6 });
  const lawn = solid(layFeet(lying([x0, z0, x1, z1], 0)), grass);
  lawn.castShadow = false;
  group.add(lawn, solid(new THREE.BoxGeometry(x1 - x0, 2, z1 - z0), new THREE.MeshStandardMaterial({ color: "#6b5a4a", roughness: 1 }), (x0 + x1) / 2, -1.02, (z0 + z1) / 2));
  areas.forEach(([a, b, c, d], n) => parts.box(paving, [c - a + under * 2, 0.1 + n * 0.004, d - b + under * 2, (a + c) / 2, 0, (b + d) / 2]));
  /** Paving from a door straight out to the edge of the plot */
  const lane = ({ x, z, nx, nz }: Doorway, w: number, material: THREE.Material, gap: number) => {
    const long = Math.abs(nx) > 0.7 ? (nx > 0 ? x1 - x : x - x0) : nz > 0 ? z1 - z : z - z0;
    const count = gap ? Math.max(1, Math.round((long - 2) / 2.6)) : 1;
    const step = (long - 0.6) / count;
    const [ax, az] = Math.abs(nx) > 0.7 ? [Math.sign(nx), 0] : [0, Math.sign(nz)];
    for (let i = 0; i < count; i++) {
      const at = 0.6 + step * (i + 0.5);
      parts.box(material, ax ? [step - gap, 0.17, w, x + ax * at, 0, z] : [w, 0.17, step - gap, x, 0, z + az * at]);
    }
  };
  const outside = doorways.filter((d) => d.fill === "door" || d.fill === "double");
  // The front door is the one nearest the bottom of the drawing, or the widest
  const front = [...outside].sort((a, b) => b.nz + b.w * 0.15 - (a.nz + a.w * 0.15))[0];
  for (const d of outside) parts.box(paving, Math.abs(d.nx) > 0.7 ? [3, 0.4, d.w + 1.6, d.x + d.nx * 1.9, 0, d.z] : [d.w + 1.6, 0.4, 3, d.x, 0, d.z + d.nz * 1.9]);
  if (front) lane(front, 4.6, paving, 0.45);
  const garages = doorways.filter((d) => d.fill === "garage");
  for (const g of garages) lane(g, g.w + 1.5, dark, 0);
  const clear = (x: number, z: number, r: number) => [...garages, ...(front ? [front] : [])].every((d) => (Math.abs(d.nx) > 0.7 ? Math.abs(z - d.z) : Math.abs(x - d.x)) > r + d.w / 2 || (x - d.x) * d.nx + (z - d.z) * d.nz < 0);
  ([[x0 + 5.5, z0 + 5.5, 1.1, 11], [x1 - 5.5, z0 + 6, 0.9, 47], [x0 + 5.5, z1 - 5.5, 0.66, 83], [x1 - 5.5, z1 - 5.5, 0.6, 29]] as const).forEach(([x, z, size, seed]) => { if (clear(x, z, 4)) group.add(buildTree(x, z, size, seed)); });
  // Clipped shrubs along the front wall, away from the doors
  const shrubs: THREE.Vector4[] = [];
  for (const [a, , c, d] of areas.slice(0, 1)) for (let x = a + 1.5; x < c - 1; x += 2.6) {
    if (outside.concat(garages).some((o) => o.nz > 0.7 && Math.abs(o.x - x) < o.w / 2 + 1.8) || depthAt(areas, x, d + 1.6) > 0) continue;
    shrubs.push(new THREE.Vector4(x, 0.75, d + (under > 3 ? under + 1 : 1.7), 0.85));
  }
  if (shrubs.length) group.add(foliage(shrubs, 120, 0.2, 5, -0.2));
  parts.into(group);
  return group;
};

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
  let look = { inside: false, evening: false };
  let model: PlanModel | undefined;
  let names: { x: number; z: number; text: string; note: string; wide: number }[] = [];
  let size = { reach: 30, top: 14, plot: 40 };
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
    for (const [r, y] of [[wide, 0], [size.reach, size.top]]) for (let a = 0; a < 12; a++) spots.push([Math.cos((a * Math.PI) / 6) * r, y, Math.sin((a * Math.PI) / 6) * r]);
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
    camera.near = Math.max(1, away - wide * 2.2);
    camera.far = away + wide * 3;
    camera.setViewOffset(1000 * aspect, 1000, 0, -shift * 500 * view.zoom, 1000 * aspect, 1000); // this also sets the shape of the picture
    camera.updateMatrixWorld();
  };

  const labels = (c: CanvasRenderingContext2D) => {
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
    before: () => { aim(); house.rotation.y = (-view.angle * Math.PI) / 180; },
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
    const { walls } = model;
    const shape = shapeOf(walls);
    const areas = areasOf(shape);
    if (!walls.length) { paper.redraw(); return; }
    const xs = walls.flatMap((w) => [w.a[0], w.b[0]]);
    const zs = walls.flatMap((w) => [w.a[1], w.b[1]]);
    const box: Area = [Math.min(...xs) - 0.4, Math.min(...zs) - 0.4, Math.max(...xs) + 0.4, Math.max(...zs) + 0.4];
    const tall = inside ? STOREY : model.floors * STOREY;
    const { group, outer, doorways } = buildWalls(walls, shape, model, inside, evening);
    const roof = roofOf(areas, model, doorways);
    // A veranda needs more garden around it
    const veranda = model.roof === "bonnet";
    const yard = inside ? 2.5 : veranda ? YARD + VERANDA - 1 : YARD;
    const past = inside || !veranda ? 1.5 : VERANDA + 1;
    size = { reach: Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + past, top: inside ? tall : model.roof === "flat" ? tall + 1.3 : roof.top + THICK, plot: Math.hypot(box[2] - box[0] + yard * 2, box[3] - box[1] + yard * 2) / 2 };
    house.add(group);
    const { rooms, ids } = roomsOf(shape);
    const floor = collector();
    const concrete = scanned("render", { color: "#c9c7c1", roughness: 0.95 });
    for (const a of tilesOf(shape, (i) => shape.d[i] !== 2)) floor.add(concrete, layFeet(lying(a, BASE - 0.03)));
    const kinds = rooms.map((r): RoomKind => {
      const named = model!.rooms.find((n) => ids[Math.floor((n.y - shape.y0) / shape.cell) * shape.w + Math.floor((n.x - shape.x0) / shape.cell)] === r.id);
      return named?.kind ?? "bedroom";
    });
    if (inside) {
      const boards = new Map<RoomKind, THREE.Material>();
      rooms.forEach((r, n) => {
        const kind = kinds[n];
        if (!boards.has(kind)) boards.set(kind, FLOORING[kind]());
        for (const a of tilesOf(shape, (i) => ids[i] === r.id)) floor.add(boards.get(kind)!, layFeet(lying(a, BASE)));
      });
      house.add(furnish(shape, ids, rooms.map((r, n) => ({ ...r, kind: kinds[n] })), doorways, BASE));
      // The lawn is only a frame here, so the rooms fill the picture
      const base = solid(layFeet(lying([box[0] - 2.5, box[1] - 2.5, box[2] + 2.5, box[3] + 2.5], 0)), scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 }));
      base.castShadow = false;
      house.add(base);
    } else {
      house.add(buildRoof(areas, model, roof, outer, evening, doorways), buildGarden(areas, doorways, box, yard, veranda ? VERANDA : 2.5));
    }
    floor.into(house);
    names = rooms.map((r, n) => ({ x: r.x, z: r.y, text: ROOMS[kinds[n]], note: showArea(r.area), wide: r.area }));
    const spread = Math.max(size.plot, size.top) * 1.08;
    sun.color.set(evening ? "#ffb066" : "#fff1da");
    sun.intensity = evening ? 1.5 : 2.6;
    sky.color.set(evening ? "#9db4e6" : "#ffffff");
    sky.intensity = evening ? 0.5 : 1.1;
    scene.environmentIntensity = evening ? 0.75 : 1.2; // the garden photo alone would tint white walls green
    sun.position.set(-0.42, evening ? 0.45 : inside ? 1.5 : 0.8, 0.72).multiplyScalar(spread * 2);
    Object.assign(sun.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 1, far: spread * 6 });
    sun.shadow.camera.updateProjectionMatrix();
    aim();
    paper.start();
    paper.redraw();
  };

  return {
    setModel: (next: PlanModel) => { model = next; build(); },
    setLook: (next: { inside: boolean; evening: boolean }) => { if (next.inside === look.inside && next.evening === look.evening) return; look = next; build(); },
    setView: (next: { angle: number; tilt: number; zoom: number }) => { view = next; paper.redraw(); },
    destroy: () => { paper.destroy(); dispose(scene); sun.dispose(); },
  };
};
