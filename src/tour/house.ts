import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Plan } from "@/lib/plan";
import { showLength } from "@/lib/units";
import { block, darkMetal, dispose, filesIn, gloss, glow, halo, layFeet, lightFromGarden, materialsBuilt, onAsset, rod, scanned, solid } from "./assets";
import type { SiteLight, Sky } from "@/lib/site-light";
import type { drawWithoutGraphics } from "./software";

/** The planned house in feet, standing on y = 0 with its front facing +z. */

const STOREY = 10;
const OVERHANG = 2.4;
const YARD = 17;
const PITCH = 0.55;
/** How far balconies and the flat roof reach out at the front */
const REACH = 5;

export const WALL_FINISH = {
  render: () => scanned("render", { color: "#f4f1ea", roughness: 0.95, relief: 0.8 }),
  brick: () => scanned("brick", { until: "#8f4a38", color: "#ffd9cc", roughness: 1 }),
  timber: () => scanned("timber", { until: "#a86a35", color: "#f2dcc4", roughness: 0.85 }),
  stone: () => scanned("stone", { until: "#a9adad", color: "#f4f6f8", roughness: 1 }),
  charcoal: () => scanned("render", { color: "#34373b", roughness: 0.85, relief: 0.6 }),
};

export type V3 = [number, number, number];

/** A sloped slab with real thickness. Its first two points run along the eave, so tiles follow the slope. */
export const slab = (points: V3[], thick: number, top: THREE.Material, edge: THREE.Material) => {
  const p = points.map((v) => new THREE.Vector3(...v));
  const along = p[1].clone().sub(p[0]).normalize();
  let normal = along.clone().cross(p[2].clone().sub(p[0])).normalize();
  if (normal.y < 0) { p.reverse(); normal = normal.negate(); }
  const up = normal.clone().cross(along);
  const position: number[] = [];
  const uv: number[] = [];
  const add = (list: THREE.Vector3[]) => list.forEach((v) => { position.push(v.x, v.y, v.z); uv.push(v.dot(along), v.dot(up)); });
  const low = p.map((v) => v.clone().setY(v.y - thick));
  for (let i = 1; i < p.length - 1; i++) add([p[0], p[i], p[i + 1]]);
  const face = position.length / 3;
  for (let i = 1; i < p.length - 1; i++) add([low[0], low[i + 1], low[i]]);
  p.forEach((a, i) => { const j = (i + 1) % p.length; add([a, low[i], low[j], a, low[j], p[j]]); });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  geometry.addGroup(0, face, 0);
  geometry.addGroup(face, position.length / 3 - face, 1);
  const mesh = new THREE.Mesh(geometry, [top, edge]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

type Box = [w: number, h: number, d: number, x: number, y: number, z: number];

let roomPicture: THREE.CanvasTexture | undefined;
/** What you see through a window: curtains, a lit ceiling and the shape of a room */
export const interior = () => {
  if (roomPicture) return roomPicture;
  const [w, h] = [256, 192];
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const c = canvas.getContext("2d")!;
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, "#ffe3b3"); wall.addColorStop(0.55, "#e0b27c"); wall.addColorStop(1, "#7d5c40");
  c.fillStyle = wall; c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff4dc"; c.fillRect(0, 14, w, 5);
  c.fillStyle = "#8a6a4d"; c.fillRect(96, 62, 34, 46); c.fillStyle = "#c79a6b"; c.fillRect(100, 66, 26, 38);
  c.fillStyle = "#57483d"; c.fillRect(70, 136, 104, 30); c.fillRect(66, 126, 12, 40); c.fillRect(166, 126, 12, 40);
  c.fillStyle = "#fff6e0"; c.beginPath(); c.arc(192, 96, 11, 0, 7); c.fill(); c.fillStyle = "#6b563f"; c.fillRect(190, 106, 4, 58);
  for (const side of [0, 1]) for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? "#f4ead8" : "#dccdb4"; c.fillRect(side ? w - 7 - i * 6 : i * 6, 0, 7, h); }
  roomPicture = new THREE.CanvasTexture(canvas);
  roomPicture.colorSpace = THREE.SRGBColorSpace;
  return roomPicture;
};

/** Collects shapes that share a material, so hundreds of parts cost only a few draws */
export const collector = () => {
  const lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (material: THREE.Material, geometry: THREE.BufferGeometry, place?: THREE.Matrix4) => {
    if (place) geometry.applyMatrix4(place);
    const list = lists.get(material);
    if (list) list.push(geometry); else lists.set(material, [geometry]);
  };
  return {
    add,
    /** A box standing on y */
    box: (material: THREE.Material, [w, h, d, x, y, z]: Box, place?: THREE.Matrix4) => add(material, layFeet(new THREE.BoxGeometry(w, h, d)).translate(x, y + h / 2, z), place),
    into: (group: THREE.Group) => lists.forEach((parts, material) => {
      // Shapes only join when all of them share corners, or none do
      const mixed = parts.some((g) => !g.index);
      const mesh = solid(mergeGeometries(mixed ? parts.map((g) => (g.index ? g.toNonIndexed() : g)) : parts), material);
      parts.forEach((g) => g.dispose());
      if (material instanceof THREE.MeshBasicMaterial || material.transparent) mesh.castShadow = false;
      group.add(mesh);
    }),
  };
};

const buildWalls = (plan: Plan, evening: boolean) => {
  const group = new THREE.Group();
  const { width: W, depth: D, floors } = plan;
  const H = floors * STOREY;
  const parts = collector();
  const house = plan.type === "house";
  const classic = plan.roof === "hip"; // hipped roofs get a columned porch and timber windows; the rest are modern
  const wall = WALL_FINISH[plan.wall]();
  const charcoal = scanned("render", { color: "#303337", roughness: 0.8, relief: 0.5 });
  const pale = scanned("render", { color: "#f3f1ec", roughness: 0.9, relief: 0.5 });
  const accent = plan.wall === "charcoal" ? pale : charcoal;
  const band = plan.wall === "charcoal" || plan.wall === "stone" ? charcoal : pale; // balcony slabs
  const timber = scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
  const frame = classic ? timber : darkMetal();
  const step = scanned("tile", { until: "#8b8e90", color: "#a9adb0", roughness: 0.7 });
  const lit = glow("#ffdca6", evening ? 2.2 : 1.25);
  const pane = new THREE.MeshStandardMaterial({ color: "#5c6a72", roughness: 0.03, metalness: 0.75, emissive: "#ffffff", emissiveMap: interior(), emissiveIntensity: evening ? 1.15 : 0.3 });
  const rail = new THREE.MeshStandardMaterial({ color: "#cfe0e6", roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
  const front = D / 2;

  /** Glass in a deep frame, with bars dividing it. x and y are the middle and the bottom. */
  const glaze = (face: THREE.Matrix4, x: number, y: number, w: number, h: number, bars: number) => {
    const t = 0.2;
    for (const s of [-1, 1]) parts.box(frame, [t, h, 0.75, x + s * (w / 2 - t / 2), y, -0.3], face);
    parts.box(frame, [w, t, 0.75, x, y, -0.3], face);
    parts.box(frame, [w, t, 0.75, x, y + h - t, -0.3], face);
    for (let i = 1; i < bars; i++) parts.box(frame, [0.14, h, 0.2, x - w / 2 + (w * i) / bars, y, -0.42], face);
    if (classic) for (let i = 1; i < 3; i++) parts.box(frame, [w, 0.1, 0.16, x, y + (h * i) / 3, -0.42], face);
    parts.add(pane, new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, -0.5), face);
  };
  const hole = (shape: THREE.Shape, x: number, y: number, w: number, h: number) =>
    shape.holes.push(new THREE.Path([[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]].map(([a, b]) => new THREE.Vector2(x + a, y + b))));
  const side = (len: number, turn: number, x: number, z: number, openings: [x: number, y: number, w: number, h: number, bars: number][], doorway?: [number, number, number, number]) => {
    const face = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const shape = new THREE.Shape([[-len / 2, 0], [len / 2, 0], [len / 2, H], [-len / 2, H]].map(([a, b]) => new THREE.Vector2(a, b)));
    for (const [ox, oy, w, h, bars] of openings) { hole(shape, ox, oy, w, h); glaze(face, ox, oy, w, h, bars); }
    if (doorway) hole(shape, ...doorway);
    const mesh = solid(layFeet(new THREE.ShapeGeometry(shape)), wall);
    mesh.applyMatrix4(face);
    group.add(mesh);
    parts.box(charcoal, [len + 0.3, 0.9, 0.15, 0, 0, 0.06], face);
  };

  // Sides and back: tall windows in an even rhythm
  for (const [len, turn, x, z] of [[W, Math.PI, 0, -front], [D, Math.PI / 2, W / 2, 0], [D, -Math.PI / 2, -W / 2, 0]]) {
    const count = Math.max(2, Math.round(len / 12));
    const gap = len / count;
    side(len, turn, x, z, Array.from({ length: floors * count }, (_, i) => [-len / 2 + gap * ((i % count) + 0.5), Math.floor(i / count) * STOREY + 2.4, Math.min(gap * 0.55, 6), 6, 2]));
  }

  /** A slab reaching out from the front, with lights underneath and, if wanted, a glass rail */
  const ledge = (from: number, to: number, y: number, deep: number, railed: boolean) => {
    const [w, x] = [to - from, (from + to) / 2];
    parts.box(band, [w, 0.95, deep, x, y - 0.85, front + deep / 2]);
    parts.box(timber, [w - 0.5, 0.04, deep - 0.4, x, y - 0.89, front + deep / 2]);
    parts.box(lit, [w - 0.7, 0.05, 0.07, x, y - 0.93, front + deep - 0.35]);
    const spots = Math.max(2, Math.round(w / 6));
    for (let i = 0; i < spots; i++) parts.add(lit, new THREE.CircleGeometry(0.2, 16).rotateX(Math.PI / 2).translate(from + (w * (i + 0.5)) / spots, y - 0.9, front + deep * 0.5));
    if (!railed) return;
    parts.box(rail, [w - 0.3, 3.1, 0.06, x, y + 0.12, front + deep - 0.2]);
    for (const s of [-1, 1]) parts.box(rail, [0.06, 3.1, deep - 0.3, x + s * (w / 2 - 0.15), y + 0.12, front + deep / 2]);
    parts.box(darkMetal(), [w - 0.2, 0.09, 0.12, x, y + 3.2, front + deep - 0.2]);
  };
  const wallLight = (x: number, y: number) => {
    parts.box(frame, [0.35, 1, 0.3, x, y, front + 0.15]);
    parts.box(lit, [0.26, 0.05, 0.22, x, y - 0.04, front + 0.15]); parts.box(lit, [0.26, 0.05, 0.22, x, y + 0.99, front + 0.15]);
    const wash = halo(1.9, 3.4, "out", "#ffcf8e", evening ? 0.75 : 0.22);
    wash.position.set(x, y + 0.5, front + 0.04);
    group.add(wash);
  };
  /** Clipped shrubs in a long planter */
  const planter = (from: number, to: number, z: number) => {
    const w = to - from;
    if (w < 3) return;
    parts.box(accent, [w, 1.5, 2.4, (from + to) / 2, 0, z]);
    const count = Math.floor(w / 1.9);
    group.add(foliage(Array.from({ length: count }, (_, i) => new THREE.Vector4(from + (w * (i + 0.5)) / count, 2 + (i % 2) * 0.22, z, 0.85 + (i % 2) * 0.16)), 150, 0.2, 31, 0.6));
  };

  if (!house) {
    // Apartments: a glass door and balcony for every bay, with a lobby in the middle
    const count = Math.max(2, Math.round(W / 14));
    const gap = W / count;
    const bay = (i: number) => -W / 2 + gap * (i + 0.5);
    const lobby = count % 2 ? bay((count - 1) / 2) : 0;
    const openings: [number, number, number, number, number][] = [];
    for (let i = 0; i < count; i++) for (let f = 0; f < floors; f++) {
      const w = Math.min(gap * 0.66, 9);
      if (f === 0) { if (Math.abs(bay(i) - lobby) > w / 2 + 3.6) openings.push([bay(i), 2, w, 6.6, 3]); continue; }
      openings.push([bay(i), f * STOREY + 0.35, w, 7.9, 3]);
      ledge(bay(i) - gap * 0.42, bay(i) + gap * 0.42, f * STOREY + 0.3, 4, true);
    }
    openings.push([lobby, 0.9, 6.4, 7.8, 4]);
    side(W, 0, 0, front, openings);
    for (let f = 1; f < floors; f++) for (const s of [-1, 1]) parts.box(accent, [0.4, 0.5, D + 0.2, s * (W / 2 + 0.05), f * STOREY - 0.3, 0]);
    parts.box(step, [10, 0.9, 5, lobby, 0, front + 2.5]); parts.box(step, [10, 0.45, 1.5, lobby, 0, front + 5.7]);
    ledge(lobby - 5, lobby + 5, STOREY - 0.2, 5.5, false);
    for (const s of [-1, 1]) { wallLight(lobby + s * 4, 5); planter(s < 0 ? -W / 2 + 1 : lobby + 6, s < 0 ? lobby - 6 : W / 2 - 1, front + 1.6); }
    parts.into(group);
    return { group, wall, path: { x: lobby, w: 6, from: front + 6.5 }, drive: null };
  }

  // House: living room on the left, then the entrance, a stone pier, and a garage when it's wide enough
  const garage = W >= 34 ? (W >= 52 ? 16 : 10) : 0;
  const right = garage ? W / 2 - garage - 3.4 : W / 2;
  const pier = right - 1.5;
  const door = pier - 5;
  const living = { from: -W / 2 + 1.4, to: door - 4 };
  const lw = living.to - living.from;
  const lx = (living.from + living.to) / 2;
  const openings: [number, number, number, number, number][] = [classic ? [lx, 2, lw - 3, 6.4, Math.max(2, Math.round(lw / 4))] : [lx, 1, lw - 1, 7.9, Math.max(2, Math.round(lw / 4.5))], [door + 2.65, 1, 1.3, 7.9, 1]];
  for (let f = 1; f < floors; f++) {
    const y = f * STOREY;
    openings.push(classic ? [lx, y + 2.4, lw - 2, 6, Math.max(2, Math.round(lw / 4))] : [lx, y + 0.4, lw - 0.6, 7.9, Math.max(2, Math.round(lw / 4.5))]);
    openings.push([door, y + (classic ? 2.4 : 0.4), 5.4, classic ? 6 : 7.9, 2]);
    if (garage) openings.push([right + garage / 2 + 1.6, y + 2, garage * 0.72, 6.2, garage > 12 ? 3 : 2]);
  }
  side(W, 0, 0, front, openings, [door - 0.1, 1, 4.2, 7.9]);

  // Front door: one tall timber or black leaf with a long handle
  const leaf = plan.wall === "charcoal" || classic || plan.roof === "gable" ? timber : gloss("#1e2022", 0.35);
  parts.box(leaf, [4, 7.7, 0.18, door - 0.1, 1, front - 0.35]);
  for (let i = 1; i < 6; i++) parts.box(frame, [3.9, 0.04, 0.02, door - 0.1, 1 + i * 1.28, front - 0.255]);
  group.add(rod(0.06, 3.6, classic ? darkMetal() : glow("#d9dcde", 0.9), "y", door + 1.45, 4.6, front - 0.05));
  for (const s of [-1, 1]) parts.box(frame, [0.2, 7.9, 0.75, door - 0.1 + s * 2, 1, front - 0.3]);
  parts.box(frame, [4.2, 0.2, 0.75, door - 0.1, 8.75, front - 0.3]);

  // Porch, two lit steps
  const porch = classic ? 7 : REACH;
  parts.box(step, [9.4, 1, porch, door, 0, front + porch / 2]);
  for (const i of [0, 1]) {
    parts.box(step, [9.4, 0.66 - i * 0.33, 1.3, door, 0, front + porch + 0.65 + i * 1.3]);
    parts.box(lit, [9, 0.05, 0.05, door, 0.86 - i * 0.33, front + porch + 0.03 + i * 1.3]);
  }
  planter(living.from, door - 5, front + 1.6);
  if (garage) {
    const gx = right + garage / 2 + 1.7;
    parts.box(frame, [garage + 0.7, 8.4, 0.12, gx, 0.02, front + 0.03]);
    const panels = plan.wall === "charcoal" || classic ? timber : gloss("#25282a", 0.4);
    for (let i = 0; i < 6; i++) parts.box(panels, [garage, 1.28, 0.12, gx, 0.08 + i * 1.33, front + 0.09]);
    for (const s of [-1, 1]) wallLight(gx + s * (garage / 2 + 0.85), 5.2);
  } else wallLight(W / 2 - 0.6, 5.2);
  wallLight(door - 3.2, 5.2);

  if (classic) {
    // A small tiled gable carried on white columns
    const [w, z, top] = [11.4, front + porch - 0.7, 8.9];
    const post = (x: number, zz: number) => { parts.box(pale, [1.7, 1.9, 1.7, x, 0, zz]); parts.box(pale, [1.15, top - 2.3, 1.15, x, 1.9, zz]); parts.box(pale, [1.6, 0.4, 1.6, x, top - 0.4, zz]); };
    for (const s of [-1, 1]) post(door + s * (w / 2 - 0.85), z);
    parts.box(pale, [w, 0.8, porch, door, top, front + porch / 2]);
    const tiles = roofTiles("#a8492c", "#e08a66");
    const edge = scanned("render", { color: "#f6f4ef", relief: 0.4 });
    const [half, rise, y, far, near] = [w / 2 + 1.1, 3.3, top + 0.75, front - 0.2, front + porch + 1.2];
    for (const s of [-1, 1]) group.add(slab([[door + s * half, y, far], [door + s * half, y, near], [door, y + rise, near], [door, y + rise, far]], 0.4, tiles, edge));
    const gable = new THREE.Shape([[-half + 0.7, 0], [half - 0.7, 0], [0, rise - 0.55]].map(([a, b]) => new THREE.Vector2(a, b)));
    group.add(solid(layFeet(new THREE.ShapeGeometry(gable)), pale, door, y, front + porch - 0.1));
  } else {
    // Timber slats beside the door, a stone pier, and balconies framed by deep fins
    const slats = 5;
    const tall = Math.min(H, floors === 1 ? 9.6 : H) - 0.3;
    for (let i = 0; i < slats; i++) parts.box(timber, [0.2, tall, 0.28, door - 3.7 + i * 0.32, 0.2, front + 0.14]);
    const stone = plan.wall === "stone" ? charcoal : scanned("stone", { until: "#8f8c86", color: "#e6ded2", roughness: 1 });
    parts.box(stone, [2.7, H + (plan.roof === "flat" ? 3.6 : -0.4), 1.5, pier, 0, front + 0.55]);
    const [a, b] = [-W / 2 - 0.5, pier - 1.4];
    if (floors === 1) ledge(door - 5, b, STOREY - 0.35, REACH, false);
    for (let f = 1; f < floors; f++) ledge(a, b, f * STOREY + 0.3, REACH, true);
    if (floors > 1) {
      const end = plan.roof === "flat" ? H : H - 1.5;
      parts.box(band, [0.9, end - STOREY, REACH, a + 0.45, STOREY, front + REACH / 2]);
      parts.box(lit, [0.05, end - STOREY - 0.8, 0.07, a + 0.93, STOREY + 0.6, front + REACH - 0.35]);
    }
    // A deep frame around the windows over the garage
    if (garage) for (let f = 1; f < floors; f++) {
      const [w, x, y] = [garage * 0.72 + 1.4, right + garage / 2 + 1.6, f * STOREY + 1.4];
      for (const s of [-1, 1]) parts.box(accent, [0.7, 7.4, 1.7, x + s * (w / 2 - 0.35), y, front + 0.8]);
      parts.box(accent, [w, 0.6, 1.7, x, y, front + 0.8]); parts.box(accent, [w, 0.6, 1.7, x, y + 6.8, front + 0.8]);
      parts.box(lit, [w - 1.6, 0.05, 0.07, x, y + 6.76, front + 1.35]);
    }
  }
  parts.into(group);
  return { group, wall, path: { x: door, w: 6, from: front + porch + 2.6 }, drive: garage ? { x: right + garage / 2 + 1.7, w: garage + 2 } : null };
};

export const roofTiles = (until: string, color: string) => scanned("roof", { until, color, roughness: 0.95, relief: 1.4 });

const buildRoof = (plan: Plan, wall: THREE.Material, evening: boolean) => {
  const group = new THREE.Group();
  const { width: W, depth: D } = plan;
  const H = plan.floors * STOREY;
  const lit = glow("#ffdca6", evening ? 2.2 : 1.25);
  const dark = new THREE.MeshStandardMaterial({ color: "#2f3235", roughness: 0.6 });
  if (plan.roof === "flat") {
    const edge = plan.wall === "render" || plan.wall === "brick" ? new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.7 }) : dark;
    const soffit = scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
    const reach = plan.type === "house" ? REACH + 0.9 : OVERHANG;
    const [w, d] = [W + OVERHANG * 2, D + OVERHANG + reach];
    const z = (reach - OVERHANG) / 2;
    const front = z + d / 2;
    group.add(
      block(w, 1.5, d, edge, 0, H, z, 0.05), solid(new THREE.BoxGeometry(w - 0.8, 0.05, d - 0.8), soffit, 0, H - 0.02, z), solid(new THREE.BoxGeometry(w - 1.2, 0.1, d - 1.2), new THREE.MeshStandardMaterial({ color: "#8d8f8e", roughness: 1 }), 0, H + 1.5, z),
      // Strip light set back under the roof's edge
      block(w - 1.6, 0.06, 0.08, lit, 0, H - 0.09, front - 0.8, 0.01), ...[-1, 1].map((s) => block(0.08, 0.06, d - 1.6, lit, s * (w / 2 - 0.8), H - 0.09, z, 0.01)),
    );
    const spots = Math.round(W / 7);
    for (let i = 0; i < spots; i++) group.add(solid(new THREE.CircleGeometry(0.22, 16).rotateX(Math.PI / 2), lit, -W / 2 + (W * (i + 0.5)) / spots, H - 0.06, D / 2 + reach * 0.5));
    // A lower-key box on top, for the stairwell and services
    const [bw, bd] = [W * 0.38, D * 0.42];
    group.add(block(bw, 2.7, bd, dark, -W * 0.08, H + 1.5, -D * 0.1, 0.04), block(bw + 1.6, 0.5, bd + 1.6, edge === dark ? dark : edge, -W * 0.08, H + 4.2, -D * 0.1, 0.03));
    return group;
  }
  // Terracotta for the classic hipped roof, charcoal with timber undersides for the modern gable
  const hip = plan.roof === "hip";
  const tiles = hip ? roofTiles("#a8492c", "#e08a66") : roofTiles("#3a3d41", "#85888d");
  const edge = hip ? new THREE.MeshStandardMaterial({ color: "#f6f4ef", roughness: 0.6 }) : dark;
  const cap = new THREE.MeshStandardMaterial({ color: hip ? "#a14d31" : "#2f3235", roughness: 0.85 });
  // "Along" is the ridge, which always follows the longer side
  const alongX = W >= D;
  const at = (a: number, b: number, y: number): V3 => (alongX ? [a, y, b] : [b, y, a]);
  const [A, B] = [Math.max(W, D) / 2, Math.min(W, D) / 2];
  const rise = B * PITCH;
  const thick = 0.55;
  const top = H + rise + thick;
  const eave = H - (OVERHANG * rise) / B + thick;
  const [a, b] = [A + OVERHANG, B + OVERHANG];
  const ridge = plan.roof === "hip" ? A - B : a;
  const line = (from: V3, to: V3, radius: number, material: THREE.Material) => {
    const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const length = p.distanceTo(q);
    if (length < 0.1) return;
    const mesh = solid(new THREE.CylinderGeometry(radius, radius, length, 10), material);
    mesh.position.copy(p).add(q).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
    group.add(mesh);
  };
  for (const s of [-1, 1]) {
    group.add(slab([at(-a, s * b, eave), at(a, s * b, eave), at(ridge, 0, top), at(-ridge, 0, top)], thick, tiles, edge));
    line(at(-a, s * (b + 0.15), eave - 0.3), at(a, s * (b + 0.15), eave - 0.3), 0.22, edge); // gutter
    if (plan.roof === "hip") {
      group.add(slab([at(s * a, -b, eave), at(s * a, b, eave), at(s * ridge, 0, top)], thick, tiles, edge));
      line(at(s * (a + 0.15), -b, eave - 0.3), at(s * (a + 0.15), b, eave - 0.3), 0.22, edge);
      for (const t of [-1, 1]) line(at(s * a, t * b, eave), at(s * ridge, 0, top), 0.24, cap);
    } else {
      const shape = new THREE.Shape([[-B, 0], [B, 0], [0, rise]].map(([x, y]) => new THREE.Vector2(x, y)));
      const gable = solid(layFeet(new THREE.ShapeGeometry(shape)), wall, ...at(s * A, 0, H));
      gable.rotation.y = alongX ? (s * Math.PI) / 2 : s === 1 ? 0 : Math.PI;
      group.add(gable);
    }
  }
  line(at(-ridge, 0, top + 0.02), at(ridge, 0, top + 0.02), 0.28, cap);
  if (!hip && alongX && plan.type === "house") {
    // A second gable faces the front over the living room, with glass up to the rafters
    const half = Math.min(W * 0.24, D * 0.42);
    const x = -W / 2 + half + 1.2;
    const up = half * PITCH;
    const [out, z0, z1] = [half + OVERHANG, 0, D / 2 + OVERHANG + (plan.floors > 1 ? REACH - 1.2 : 1.6)];
    const low = H - OVERHANG * PITCH + thick + 0.12;
    const under = scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
    for (const s of [-1, 1]) group.add(
      slab([[x + s * out, low, z0], [x + s * out, low, z1], [x, H + up + thick + 0.12, z1], [x, H + up + thick + 0.12, z0]], thick, tiles, edge),
      slab([[x + s * (out - 0.3), low - thick + 0.1, z0], [x + s * (out - 0.3), low - thick + 0.1, z1 - 0.3], [x, H + up + 0.08, z1 - 0.3], [x, H + up + 0.08, z0]], 0.08, under, under),
    );
    line([x, H + up + thick + 0.14, D * 0.2], [x, H + up + thick + 0.14, z1], 0.26, cap);
    const triangle = (a: number, b: number) => new THREE.ShapeGeometry(new THREE.Shape([[-a, 0], [a, 0], [0, b]].map(([p, q]) => new THREE.Vector2(p, q))));
    const pane = new THREE.MeshStandardMaterial({ color: "#5c6a72", roughness: 0.03, metalness: 0.75, emissive: "#ffcf90", emissiveIntensity: evening ? 0.8 : 0.12 });
    const z = D / 2;
    group.add(
      solid(layFeet(triangle(half, up)), wall, x, H, z + 0.02), solid(triangle(half * 0.74, up * 0.74), dark, x, H + up * 0.06, z + 0.06), solid(triangle(half * 0.66, up * 0.66), pane, x, H + up * 0.09, z + 0.1),
      block(0.16, up * 0.66, 0.1, dark, x, H + up * 0.09, z + 0.12, 0.01),
    );
  }
  return group;
};

let leafPicture: THREE.CanvasTexture | undefined;
/** The outline of a small spray of leaves: white shows, black is cut away */
const leaves = () => {
  if (leafPicture) return leafPicture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = "#fff";
  for (let i = 0; i < 15; i++) {
    c.beginPath();
    c.ellipse(64 + Math.cos(i * 2.4) * 12 * Math.sqrt(i), 64 + Math.sin(i * 2.4) * 12 * Math.sqrt(i), 13, 6, i * 1.7, 0, Math.PI * 2);
    c.fill();
  }
  leafPicture = new THREE.CanvasTexture(canvas);
  return leafPicture;
};

/** Leaves gathered in round clumps. Each clump is x, y, z and radius; `low` is where the shade is deepest. */
export const foliage = (puffs: THREE.Vector4[], each: number, leaf: number, seed: number, low: number) => {
  let s = seed;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const span = Math.max(...puffs.map((p) => p.y + p.w)) - low;
  // Leaf sprays, each lit as if it lay on the outside of the crown
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const [u, v, n, p] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const puff of puffs) for (let i = 0; i < each; i++) {
    n.set(random() - 0.5, random() - 0.45, random() - 0.5).normalize();
    p.copy(n).multiplyScalar(puff.w * (0.55 + 0.5 * Math.sqrt(random()))).add(new THREE.Vector3(puff.x, puff.y, puff.z));
    u.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    v.copy(u).cross(n).normalize();
    u.copy(v).cross(n).lerp(n, random() * 0.6).normalize();
    const r = leaf * (1 + random() * 0.7);
    const shade = 0.62 + 0.45 * Math.min(1, Math.max(0, (p.y - low) / span)) + (random() - 0.5) * 0.15;
    const tint = 0.75 + ((i * 7) % 10) * 0.045;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      position.push(p.x + (u.x * a + v.x * b) * r, p.y + (u.y * a + v.y * b) * r, p.z + (u.z * a + v.z * b) * r);
      normal.push(n.x, n.y + 0.35, n.z);
      uv.push((a + 1) / 2, (b + 1) / 2);
      colour.push(shade * tint, shade, shade * 0.8);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  crown.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  crown.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  crown.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  const green = new THREE.MeshLambertMaterial({ color: "#93b066", alphaMap: leaves(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true });
  // Light both sides of a leaf the same way; otherwise half of them turn black
  green.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;");
  };
  const mesh = solid(crown, green);
  mesh.receiveShadow = false;
  return mesh;
};

export const buildTree = (x: number, z: number, size: number, seed: number) => {
  const group = new THREE.Group();
  let s = seed;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bark = new THREE.MeshStandardMaterial({ color: "#5d4b3c", roughness: 1 });
  const height = 13 * size;
  const trunk = solid(new THREE.CylinderGeometry(0.28 * size, 0.55 * size, height * 0.7, 10), bark, 0, height * 0.35, 0);
  group.add(trunk);
  const puffs = Array.from({ length: 11 }, (_, i) => {
    const turn = i * 2.4;
    const out = i === 0 ? 0 : (1.6 + random() * 1.7) * size;
    return new THREE.Vector4(Math.cos(turn) * out, height * (0.62 + random() * 0.42), Math.sin(turn) * out, (1.9 + random() * 0.9) * size);
  });
  puffs.slice(1, 6).forEach((p) => {
    const from = new THREE.Vector3(0, height * 0.45, 0);
    const to = new THREE.Vector3(p.x, p.y, p.z);
    const branch = solid(new THREE.CylinderGeometry(0.08 * size, 0.18 * size, from.distanceTo(to), 6), bark);
    branch.position.copy(from).add(to).multiplyScalar(0.5);
    branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    group.add(branch);
  });
  group.add(foliage(puffs, 170, 0.42 * size, seed, height * 0.5));
  group.position.set(x, 0, z);
  group.rotation.y = seed;
  return group;
};

type Layout = Pick<ReturnType<typeof buildWalls>, "path" | "drive">;
const buildPlot = ({ width: W, depth: D }: Plan, { path, drive }: Layout) => {
  const group = new THREE.Group();
  const [w, d] = [W + YARD * 2, D + YARD * 2];
  const grass = scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 });
  const soil = new THREE.MeshStandardMaterial({ color: "#6b5a4a", roughness: 1 });
  const lawn = solid(layFeet(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), grass);
  lawn.castShadow = false;
  const paving = scanned("tile", { until: "#c9c6bf", color: "#dadbdb", roughness: 0.8 });
  const dark = scanned("tile", { until: "#7b7e82", color: "#8d9195", roughness: 0.6 });
  const end = d / 2;
  // Broad stepping slabs with grass between them
  const slabs = Math.max(1, Math.floor((end - path.from) / 2.5));
  const stride = (end - path.from) / slabs;
  group.add(
    lawn, solid(new THREE.BoxGeometry(w, 2, d), soil, 0, -1.02, 0),
    ...Array.from({ length: slabs }, (_, i) => block(path.w + 1, 0.16, stride - 0.5, paving, path.x, 0, path.from + stride * (i + 0.5), 0.03)),
    ...[-1, 1].map((s) => block(2, 0.1, D, paving, s * (W / 2 + 1), 0, 0, 0.03)), block(W + 4, 0.1, 2, paving, 0, 0, -(D / 2 + 1), 0.03),
    buildTree(-w / 2 + 6, -d / 2 + 6, 1.15, 11), buildTree(w / 2 - 6, -d / 2 + 6.5, 0.9, 47), buildTree(-w / 2 + 6, d / 2 - 6, 0.7, 83),
  );
  if (drive) group.add(block(drive.w, 0.12, end - D / 2, dark, drive.x, 0, (end + D / 2) / 2, 0.02));
  // Clipped balls along the path
  const balls = [-1, 1].flatMap((s) => Array.from({ length: Math.min(3, slabs) }, (_, i) => new THREE.Vector4(path.x + s * (path.w / 2 + 2), 1, path.from + stride * (i + 0.6), 1.05)))
    .filter((p) => !drive || p.x < drive.x - drive.w / 2 - 0.9);
  group.add(foliage(balls, 230, 0.2, 5, -0.2));
  return group;
};

/* ---------- Drawing ---------- */

let renderer: THREE.WebGLRenderer | undefined;
const views = new Set<() => void>();
let blocked = false;
/** Whether this browser gives us 3D graphics. If not, the processor draws the house: slower, but still the real model. */
const hasGraphics = () => {
  if (!blocked) try { shared(); } catch { blocked = true; }
  return !blocked;
};
/** Browsers limit how many 3D views a page may hold, so every house is drawn by this one and copied out */
const shared = () => {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    // After sleep or a driver update the graphics card forgets everything. Three puts it back; then every house is drawn again.
    renderer.domElement.addEventListener("webglcontextrestored", () => setTimeout(() => views.forEach((redraw) => redraw())));
  }
  return renderer;
};

interface Easel {
  /** Width over height of the picture, or 0 while there is nothing to draw */
  aspect: () => number;
  lamp: () => Parameters<typeof drawWithoutGraphics>[4];
  before?: () => void;
  /** Draws labels over the finished picture */
  after?: (c: CanvasRenderingContext2D) => void;
  onReady?: () => void;
}
/** Keeps a canvas showing a scene: drawn when something changes, by the graphics card or by the processor */
export const easel = (canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, { aspect, lamp, before, after, onReady }: Easel) => {
  let byHand: typeof drawWithoutGraphics | undefined;
  let sharpen: ReturnType<typeof setTimeout> | undefined;
  let [lastDrawn, queued] = [0, 0];
  let [seen, begun, ready, gone] = [false, false, false, false];
  const draw = () => {
    queued = 0;
    const [shown, shape] = [canvas.clientWidth, aspect()];
    if (!shape || !shown) return;
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio));
    // The canvas may be letterboxed by its box, so size it by whichever side is the tighter fit
    const width = Math.round(Math.min(shown, (canvas.clientHeight || shown) * shape, 1100) * ratio);
    const height = Math.round(width / shape);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    before?.();
    const c = canvas.getContext("2d")!;
    if (byHand) {
      // While someone is turning or changing it, a rough picture keeps up. A sharp one follows when they stop.
      const rough = performance.now() - lastDrawn < 350;
      const detail = Math.min(1, Math.sqrt((rough ? 90_000 : 650_000) / (width * height))); // points the processor can manage in time
      const made = byHand(scene, camera, Math.round(width * detail), Math.round(height * detail), lamp());
      c.clearRect(0, 0, width, height);
      c.drawImage(made, 0, 0, width, height);
      clearTimeout(sharpen);
      if (rough) sharpen = setTimeout(() => { lastDrawn = 0; redraw(); }, 380);
      lastDrawn = performance.now();
    } else {
      const r = shared();
      r.setSize(width, height, false);
      r.render(scene, camera);
      c.clearRect(0, 0, width, height);
      c.drawImage(r.domElement, 0, 0);
    }
    after?.(c);
    if (!seen) { seen = true; onReady?.(); }
  };
  const redraw = () => { if (!queued && ready) queued = requestAnimationFrame(draw); };
  /* Files first, then materials in the background. Drawing straight away would lock the page while they are built. */
  const prepare = async () => {
    await filesIn(8000);
    if (gone) return;
    if (hasGraphics()) await materialsBuilt(shared(), scene, camera);
    else byHand = (await import("./software")).drawWithoutGraphics;
    if (gone) return;
    ready = true;
    redraw();
  };
  // Drawing by hand is slow, so files that arrive one after another share one picture
  const forget = onAsset(() => {
    if (!byHand) return redraw();
    clearTimeout(sharpen);
    sharpen = setTimeout(() => { lastDrawn = 0; redraw(); }, 400);
  });
  views.add(redraw);
  const resize = new ResizeObserver(redraw);
  resize.observe(canvas);
  return {
    redraw,
    /** Call once the scene has something in it */
    start: () => { if (!begun) { begun = true; void prepare(); } },
    destroy: () => {
      views.delete(redraw);
      gone = true;
      cancelAnimationFrame(queued);
      clearTimeout(sharpen);
      resize.disconnect();
      forget();
    },
  };
};

const FOV = 24;

/** Sunlight for a photo: colour, strength and height of the sun, light from the sky, and how dark its shadow is */
const SKY: Record<Sky, { sun: string; power: number; height: number; fill: number; tint: string; glow: number; shadow: number; soft: number }> = {
  sunny: { sun: "#fff1da", power: 2.6, height: 0.95, fill: 1.5, tint: "#ffffff", glow: 0, shadow: 0.5, soft: 2 },
  sunset: { sun: "#ffa95c", power: 2.5, height: 0.5, fill: 0.85, tint: "#ffc79a", glow: 1, shadow: 0.42, soft: 4 },
  cloudy: { sun: "#eef3f8", power: 0.7, height: 1.6, fill: 1.55, tint: "#dfe7ee", glow: 0.4, shadow: 0.55, soft: 12 },
};

/** Ground that only shows shadows, which fade out before the edge of the picture */
export const siteGround = () => {
  const reach = { value: 1 };
  const material = new THREE.ShadowMaterial({ opacity: 0.38 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reach = reach;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "varying vec2 spot;\nvoid main() {\n\tspot = position.xz;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying vec2 spot;\nuniform float reach;\nvoid main() {")
      .replace("opacity * ( 1.0 - getShadowMask() )", "opacity * ( 1.0 - getShadowMask() ) * ( 1.0 - smoothstep( reach * 0.6, reach * 0.97, length( spot ) ) )");
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return { mesh, material, reach };
};

export interface HouseView { plot: boolean; dimensions: boolean; evening?: boolean;
  /** Called once the house can be seen */
  onReady?: () => void;
}

export const createHouse = (canvas: HTMLCanvasElement, { plot, dimensions, evening = false, onReady }: HouseView) => {
  let TILT = ((plot ? 22 : 9) * Math.PI) / 180; // photos of a site are taken from nearer the ground
  let light: SiteLight | undefined;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 1, 2000);
  const sun = new THREE.DirectionalLight(evening ? "#9db4e6" : "#fff1da", evening ? 0.55 : 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.12;
  scene.add(sun, sun.target);
  lightFromGarden(scene, evening ? 0.62 : 1.9);
  const ground = siteGround();
  ground.mesh.visible = !plot;
  const skylight = new THREE.HemisphereLight("#ffffff", "#8a8f78", 0);
  scene.add(ground.mesh, skylight);
  let house = new THREE.Group();
  scene.add(house);
  let plan: Plan;
  let angle = 0;
  let aspect = 1.6;

  const frame = () => {
    const { width: W, depth: D, floors } = plan;
    const top = floors * STOREY + (plan.roof === "flat" ? 4.8 : (Math.min(W, D) * PITCH) / 2 + 0.6);
    const reach = plot ? Math.hypot(W / 2 + YARD, D / 2 + YARD) : Math.hypot(W / 2 + OVERHANG, D / 2 + REACH + 3) + top * (light ? 0.75 : 0.2);
    ground.reach.value = reach;
    // A frame that fits every angle, so the house keeps its size while it turns
    const tall = (plot ? Math.max(top, 16) : top) * Math.cos(TILT);
    const depth = reach * Math.sin(TILT);
    const [w, h] = [reach * 2.06, Math.max(tall + Math.hypot(W, D) * 0.5 * Math.sin(TILT), depth) + depth * 1.36 + 3];
    aspect = w / h;
    const distance = h / 2 / Math.tan((FOV * Math.PI) / 360) + reach * 0.35;
    const middle = (h / 2 - depth * 1.36 - 1.5) / Math.cos(TILT);
    camera.aspect = aspect;
    camera.position.set(0, middle + Math.sin(TILT) * distance, Math.cos(TILT) * distance);
    camera.lookAt(0, middle, 0);
    camera.near = distance * 0.2;
    camera.far = distance * 3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const spread = Math.max(reach, top) * 1.15;
    if (light) {
      const sky = SKY[light.sky];
      const turn = (light.sun * Math.PI) / 180;
      sun.color.set(sky.sun);
      sun.intensity = sky.power;
      sun.position.set(Math.sin(turn), sky.height, Math.cos(turn)).normalize().multiplyScalar(spread * 2);
      sun.shadow.radius = sky.soft;
      scene.environmentIntensity = sky.fill;
      skylight.color.set(sky.tint);
      skylight.intensity = sky.glow;
      ground.material.opacity = sky.shadow;
    } else sun.position.set(-0.62, 0.72, 0.5).multiplyScalar(spread * 2);
    Object.assign(sun.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 1, far: spread * 5 });
    sun.shadow.camera.updateProjectionMatrix();
  };

  const labels = (c: CanvasRenderingContext2D) => {
    const { width: W, depth: D } = plan;
    const [ca, sa] = [Math.cos(angle), Math.sin(angle)];
    const spot = (x: number, z: number) => {
      const p = new THREE.Vector3(x * ca - z * sa, 0.2, x * sa + z * ca).project(camera);
      return [((p.x + 1) / 2) * canvas.width, ((1 - p.y) / 2) * canvas.height];
    };
    const font = canvas.width * 0.024;
    for (const [nx, nz, len, half] of [[0, 1, W, D / 2], [0, -1, W, D / 2], [1, 0, D, W / 2], [-1, 0, D, W / 2]]) {
      if (nx * sa + nz * ca < 0.3) continue; // seen almost edge-on: its label would sit on the house
      const on = (u: number) => spot(nx * (half + (nz > 0 ? 12 : 8)) - nz * u, nz * (half + (nz > 0 ? 12 : 8)) + nx * u);
      const [a, b, m] = [on(-len / 2), on(len / 2), on(0)];
      c.strokeStyle = c.fillStyle = "#ffffff";
      c.lineWidth = font * 0.09;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
      for (const [x, y] of [a, b]) { c.beginPath(); c.arc(x, y, font * 0.17, 0, Math.PI * 2); c.fill(); }
      const text = showLength(len);
      c.font = `600 ${font}px "Radio Canada", system-ui, sans-serif`;
      const wide = c.measureText(text).width + font * 0.9;
      c.beginPath();
      c.roundRect(m[0] - wide / 2, m[1] - font * 0.8, wide, font * 1.6, font * 0.8);
      c.fill();
      c.fillStyle = "#141414";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, m[0], m[1] + font * 0.06);
    }
  };

  const paper = easel(canvas, scene, camera, {
    aspect: () => (plan ? aspect : 0),
    lamp: () => ({ sun, sky: skylight, reach: ground.reach.value, shade: ground.material.opacity, onGround: !plot }),
    before: () => { house.rotation.y = -angle; },
    after: (c) => { if (dimensions) labels(c); },
    onReady,
  });
  const redraw = paper.redraw;

  return {
    setPlan: (next: Plan) => {
      plan = next;
      scene.remove(house);
      dispose(house);
      const { group, wall, ...layout } = buildWalls(plan, evening);
      house = new THREE.Group().add(group, buildRoof(plan, wall, evening));
      if (plot) house.add(buildPlot(plan, layout));
      scene.add(house);
      frame();
      canvas.style.aspectRatio = String(aspect);
      paper.start();
      redraw();
    },
    setAngle: (degrees: number) => { angle = (degrees * Math.PI) / 180; redraw(); },
    /** Matches the photo behind it: how far above the ground it was taken, in degrees, and its light */
    setSite: (tilt: number, next: SiteLight) => {
      TILT = (tilt * Math.PI) / 180;
      light = next;
      if (!plan) return;
      frame();
      canvas.style.aspectRatio = String(aspect);
      redraw();
    },
    destroy: () => {
      paper.destroy();
      dispose(scene);
      sun.dispose();
    },
  };
};
