import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COVERS, ROOFS, ROOF_COLOURS, colourOf, coverOf, type RoofChoice, type RoofColour } from "@/lib/roof";
import { facingOf, type P3, type RoofShape } from "@/lib/roof-shape";
import { block, layFeet, scanned, solid } from "./assets";

/** Builds roofs in 3D from their worked-out shapes, in feet. */

/** Thickness of a sloped roof */
export const THICK = 0.55;

type Box = [w: number, h: number, d: number, x: number, y: number, z: number];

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
export type Collector = ReturnType<typeof collector>;

/** Loose triangles from a list of points, with where each lies on the covering */
const triangles = (points: THREE.Vector3[], spot: (v: THREE.Vector3) => [number, number]) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap((v) => [v.x, v.y, v.z]), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(points.flatMap(spot), 2));
  geometry.computeVertexNormals();
  return geometry;
};

/** A sloped sheet with real thickness. Its first two points run along the lower edge, so the covering follows the slope. */
export const slabInto = (parts: Collector, points: P3[], thick: number, top: THREE.Material, edge: THREE.Material, under = edge) => {
  const p = points.map((v) => new THREE.Vector3(...v));
  const along = p[1].clone().sub(p[0]).normalize();
  let normal = along.clone().cross(p[2].clone().sub(p[0])).normalize();
  if (normal.y < 0) { p.reverse(); normal = normal.negate(); }
  const up = normal.clone().cross(along);
  if (up.y < 0) { up.negate(); along.negate(); }
  const low = p.map((v) => v.clone().setY(v.y - thick));
  const fan = (q: THREE.Vector3[]) => q.slice(1, -1).flatMap((v, i) => [q[0], v, q[i + 2]]);
  const spot = (v: THREE.Vector3): [number, number] => [v.dot(along), v.dot(up)];
  parts.add(top, triangles(fan(p), spot));
  parts.add(under, triangles(fan([...low].reverse()), spot));
  parts.add(edge, triangles(p.flatMap((a, i) => { const j = (i + 1) % p.length; return [a, low[i], low[j], a, low[j], p[j]]; }), spot));
};

/* ---------- Coverings ---------- */

/** The tile scan is a mid grey, so this is how much to brighten a colour put on it */
const SCAN = 0.235;
const pictures = new Map<string, THREE.CanvasTexture>();
/** A pale pattern that repeats every few feet, to put any colour on */
const pattern = (name: string, feet: number, draw: (c: CanvasRenderingContext2D, n: number) => void) => {
  let texture = pictures.get(name);
  if (!texture) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
    draw(canvas.getContext("2d")!, 256);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.setScalar(1 / feet);
    texture.anisotropy = 8;
    pictures.set(name, texture);
  }
  return texture;
};
/** Folded metal: a raised rib every foot or so, light on one side and in shadow on the other */
const ribs = () => pattern("ribs", 4, (c, n) => {
  c.fillStyle = "#d6d6d6"; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 4; i++) {
    const x = (i * n) / 4;
    for (const [from, wide, tone] of [[8, 7, "#ffffff"], [15, 7, "#e6e6e6"], [22, 9, "#8b8b8b"], [31, 6, "#b9b9b9"]] as const) { c.fillStyle = tone; c.fillRect(x + from, 0, wide, n); }
  }
});
/** Upright ribs, for a wall panel */
export const ribbed = (color: string) => new THREE.MeshStandardMaterial({ color, map: ribs(), roughness: 0.6, metalness: 0.15 });
/** Rows of overlapping shingles, no two quite the same shade */
const tabs = () => pattern("tabs", 4.5, (c, n) => {
  let s = 9;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [rows, wide] = [6, 5];
  const [h, w] = [n / rows, n / wide];
  for (let j = 0; j < rows; j++) for (let i = 0; i < wide; i++) {
    const tone = Math.round(180 + random() * 62);
    const x = i * w + (j % 2 ? w / 2 : 0);
    for (const at of [x, x - n]) {
      c.fillStyle = `rgb(${tone},${tone},${tone})`; c.fillRect(at, j * h, w, h);
      c.fillStyle = "rgba(0,0,0,0.42)"; c.fillRect(at, j * h, 2.5, h);
      c.fillStyle = "rgba(0,0,0,0.5)"; c.fillRect(at, (j + 1) * h - 4, w, 4);
      c.fillStyle = "rgba(255,255,255,0.22)"; c.fillRect(at, (j + 1) * h - 9, w, 4);
    }
  }
});

export const covering = (cover: keyof typeof COVERS, colour: RoofColour) => {
  const { color } = ROOF_COLOURS[colour];
  if (cover === "tiles") return scanned("roof", { until: color, color: new THREE.Color(color).multiplyScalar(1 / SCAN), roughness: 0.95, relief: 1.4 });
  const bright = new THREE.Color(color).multiplyScalar(1.12); // the pattern darkens it a little
  return cover === "metal"
    ? new THREE.MeshStandardMaterial({ color: bright, map: ribs(), metalness: colour === "copper" ? 0.4 : 0.15, roughness: 0.42 })
    : new THREE.MeshStandardMaterial({ color: bright, map: tabs(), roughness: 0.95 });
};
/** White edges on the classic roofs and dark ones on the modern, and a cap for the ridge in a deeper shade of the covering */
export const trimOf = (choice: RoofChoice) => {
  const classic = ROOFS[choice.roof].classic;
  return {
    edge: new THREE.MeshStandardMaterial({ color: classic ? "#f6f4ef" : "#2f3235", roughness: 0.6 }),
    cap: new THREE.MeshStandardMaterial({ color: new THREE.Color(ROOF_COLOURS[colourOf(choice)].color).multiplyScalar(0.8), roughness: coverOf(choice) === "metal" ? 0.45 : 0.85 }),
  };
};

/* ---------- The roof ---------- */

/** A flat upright shape, cut into triangles */
const panel = (points: P3[], shift: number) => {
  const n = facingOf(points);
  const out = new THREE.Vector3(...n);
  const side = Math.abs(n[0]) > 0.7 ? 2 : 0;
  const flat = points.map((p) => new THREE.Vector2(p[side], p[1]));
  const corners = points.map((p) => new THREE.Vector3(...p).addScaledVector(out, shift));
  const list = THREE.ShapeUtils.triangulateShape(flat, []).flatMap(([a, b, c]) => {
    const [p, q, r] = [corners[a], corners[b], corners[c]];
    return q.clone().sub(p).cross(r.clone().sub(p)).dot(out) < 0 ? [p, r, q] : [p, q, r];
  });
  return triangles(list, (v) => [side ? v.z : v.x, v.y]);
};
/** Grows a shape evenly around its middle, to frame a window */
const around = (points: P3[], by: number): P3[] => {
  const mid = [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);
  return points.map((p) => { const long = Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]) || 1; return p.map((v, k) => v + ((v - mid[k]) / long) * by) as P3; });
};

interface RoofLook { choice: RoofChoice; shape: RoofShape; wall: THREE.Material; evening: boolean; /** Leaves out posts that would stand in a doorway */ clear?: (x: number, z: number) => boolean }

/** Every roof but the flat one */
export const buildSlopes = ({ choice, shape, wall, evening, clear = () => true }: RoofLook) => {
  const group = new THREE.Group();
  const parts = collector();
  const classic = ROOFS[choice.roof].classic;
  const cover = coverOf(choice);
  const top = covering(cover, colourOf(choice));
  const { edge, cap } = trimOf(choice);
  const under = classic ? edge : scanned("wood", { until: "#8a5530", color: "#b0724a", roughness: 0.7 });
  const frame = new THREE.MeshStandardMaterial({ color: "#2a2b2c", metalness: 0.6, roughness: 0.45 });
  const pane = new THREE.MeshStandardMaterial({ color: "#5c6a72", roughness: 0.03, metalness: 0.75, emissive: "#ffcf90", emissiveIntensity: evening ? 0.8 : 0.12 });
  const lift = ([x, y, z]: P3): P3 => [x, y + THICK, z];
  const line = (from: P3, to: P3, radius: number, material: THREE.Material) => {
    const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const length = p.distanceTo(q);
    if (length < 0.2) return;
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    parts.add(material, new THREE.CylinderGeometry(radius, radius, length, 8), new THREE.Matrix4().compose(p.add(q).multiplyScalar(0.5), turn, new THREE.Vector3(1, 1, 1)));
  };
  for (const p of shape.parts) {
    for (const s of p.slopes) slabInto(parts, s.map(lift), THICK, top, edge, under);
    for (const w of p.walls) parts.add(wall, layFeet(panel(w, 0)));
    for (const g of p.glass) { parts.add(frame, panel(around(g, 0.3), 0.05)); parts.add(pane, panel(g, 0.1)); }
  }
  const round = cover === "tiles" ? 0.26 : 0.17;
  for (const [a, b] of shape.ridges) line(lift(a), lift(b), round, cap);
  for (const [a, b] of shape.eaves) line([a[0], a[1] + THICK - 0.3, a[2]], [b[0], b[1] + THICK - 0.3, b[2]], 0.21, edge);
  const pale = scanned("render", { color: "#f3f1ec", roughness: 0.9, relief: 0.5 });
  for (const { x, z, h } of shape.posts) {
    if (!clear(x, z)) continue;
    parts.box(pale, [1.3, 1.5, 1.3, x, 0, z]); parts.box(pale, [0.8, h - 1.9, 0.8, x, 1.5, z]); parts.box(pale, [1.3, 0.5, 1.3, x, h - 0.5, z]);
  }
  // Beams that carry a wing's posts
  if (choice.roof === "valley" && shape.posts.length === 2) {
    const [p, q] = shape.posts;
    parts.box(pale, [Math.abs(q.x - p.x) + 1, 0.8, Math.abs(q.z - p.z) + 1, (p.x + q.x) / 2, p.h - 0.85, (p.z + q.z) / 2]);
  }
  parts.into(group);
  return group;
};

/** Plants and solar panels, laid inside the edge of a flat roof */
export const plantedTop = (areas: [x0: number, z0: number, x1: number, z1: number][], y: number) => {
  const group = new THREE.Group();
  const green = scanned("grass", { until: "#6f7f4a", color: "#a9cc84", roughness: 1 });
  for (const [n, [a, b, c, d]] of areas.entries()) group.add(solid(layFeet(new THREE.BoxGeometry(c - a, 0.3, d - b)), green, (a + c) / 2, y + n * 0.006, (b + d) / 2));
  const [a, b, c, d] = areas[0];
  const parts = collector();
  const cells = new THREE.MeshStandardMaterial({ color: "#1d3767", roughness: 0.16, metalness: 0.35 });
  const rail = new THREE.MeshStandardMaterial({ color: "#c9ced2", metalness: 0.7, roughness: 0.4 });
  // Two rows of panels of about 1.1 by 1.75 m, tilted a little
  const [w, h] = [3.7, 5.7];
  const [across, rows] = [Math.min(5, Math.floor((c - a - 6) / (w + 0.25))), Math.min(2, Math.floor((d - b - 4) / (h + 2)))];
  const tilt = 0.22;
  for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
    const place = new THREE.Matrix4().makeRotationX(tilt).setPosition((a + c) / 2 + (i - (across - 1) / 2) * (w + 0.25), y + 1.15, (b + d) / 2 + (j - (rows - 1) / 2) * (h + 1.6));
    parts.box(rail, [w, 0.12, h, 0, 0, 0], place);
    for (let u = 0; u < 3; u++) for (let v = 0; v < 5; v++) parts.box(cells, [w / 3 - 0.12, 0.05, h / 5 - 0.12, (u - 1) * (w / 3), 0.11, (v - 2) * (h / 5)], place);
    for (const s of [-1, 1]) parts.box(rail, [0.12, 1.9, 0.12, s * (w / 2 - 0.4), -1.75, -h / 2 + 0.6], place);
  }
  if (rows * across > 0) parts.into(group);
  return group;
};

/** A level roof over each rectangle. `side` is the colour of its edge. */
export const flatTop = (areas: [x0: number, z0: number, x1: number, z1: number][], H: number, thick: number, side: THREE.Material, planted: boolean) => {
  const group = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: "#8d8f8e", roughness: 1 });
  for (const [x0, z0, x1, z1] of areas) {
    group.add(block(x1 - x0, thick, z1 - z0, side, (x0 + x1) / 2, H, (z0 + z1) / 2, 0.05));
    if (!planted) group.add(solid(new THREE.BoxGeometry(x1 - x0 - 1, 0.08, z1 - z0 - 1), grey, (x0 + x1) / 2, H + thick, (z0 + z1) / 2));
  }
  if (planted) group.add(plantedTop(areas.map(([a, b, c, d]) => [a + 0.7, b + 0.7, c - 0.7, d - 0.7]), H + thick));
  return group;
};
