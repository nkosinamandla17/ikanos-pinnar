import * as THREE from "three";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Scanned materials and lighting live in public/3d. All are CC0; public/3d/README.txt lists where each came from. */
const url = (file: string) => `${import.meta.env.BASE_URL}3d/${file}`;

/* Views redraw only when something changes, so they ask to be told when a file arrives. */
const watchers = new Set<() => void>();
export const onAsset = (redraw: () => void) => {
  watchers.add(redraw);
  return () => { watchers.delete(redraw); };
};
const arrived = () => watchers.forEach((w) => w());

const loading = new Set<Promise<unknown>>();
/** Notes a file that is on its way until it has been put to use */
const track = (work: Promise<unknown>) => {
  loading.add(work);
  void work.finally(() => loading.delete(work));
};
/** Resolves once every file asked for has arrived or failed, or after `limit` milliseconds on a slow connection */
export const filesIn = async (limit: number) => {
  const end = Date.now() + limit;
  while (loading.size && Date.now() < end)
    await Promise.race([Promise.all(loading), new Promise((done) => setTimeout(done, end - Date.now()))]);
};

/**
 * Builds a scene's materials in the background. Like three's own `compileAsync`, except that
 * things may be removed from the scene while it waits, and it gives up after ten seconds.
 */
export const materialsBuilt = async (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
  renderer.compile(scene, camera);
  const programs = (renderer.info.programs ?? []) as unknown as { isReady: () => boolean }[];
  for (const end = Date.now() + 10000; Date.now() < end && !programs.every((p) => p.isReady());)
    await new Promise((done) => setTimeout(done, 15));
};

/** Width in feet that one copy of each scan covers */
const SCANS = {
  oak: 5.6, walnut: 5.6, tile: 4.9, carpet: 2.2, splash: 4.2, wood: 6, linen: 0.9,
  brick: 9.8, render: 6.5, timber: 6.5, stone: 6.5, roof: 4.9, grass: 6.5,
  marbleWhite: 7, marbleGrey: 7, marbleBlack: 5,
} as const;
export type Scan = keyof typeof SCANS;
const RELIEF_ONLY: Scan[] = ["linen", "render"];
const COLOUR_ONLY: Scan[] = ["marbleWhite", "marbleGrey", "marbleBlack"];

const textures = new Map<string, Promise<THREE.Texture>>();
const loadTexture = (file: string, colour: boolean, feet = 1) => {
  let found = textures.get(file);
  if (!found) {
    found = new THREE.TextureLoader().loadAsync(url(file)).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(1 / feet);
      t.anisotropy = 8;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    textures.set(file, found);
    found.catch(() => textures.delete(file)); // so a dropped connection can be retried
  }
  return found;
};

interface Finish extends THREE.MeshStandardMaterialParameters {
  /** Plain colour shown until the scan arrives, or if it never does */
  until?: string;
  relief?: number;
  /** Use only the bumps of the scan, so any colour can be put on it */
  reliefOnly?: boolean;
}

/** A material from a scan. It starts as a plain colour and gains its detail when the files load. */
export const scanned = (scan: Scan, { until, relief = 1, reliefOnly = RELIEF_ONLY.includes(scan), ...rest }: Finish = {}) => {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, ...rest });
  const tint = material.color.clone();
  if (until) material.color.set(until);
  const load = (kind: "color" | "normal" | "rough", apply: (t: THREE.Texture) => void) =>
    track(loadTexture(`${scan}-${kind}.webp`, kind === "color", SCANS[scan]).then((t) => { apply(t); material.needsUpdate = true; arrived(); }, () => undefined));
  const colourOnly = COLOUR_ONLY.includes(scan);
  if (!colourOnly) load("normal", (t) => { material.normalMap = t; material.normalScale.setScalar(relief); });
  if (!reliefOnly) {
    load("color", (t) => { material.map = t; material.color.copy(tint); });
    if (!colourOnly) load("rough", (t) => { material.roughnessMap = t; });
  }
  return material;
};

/** A picture that glows by itself, for the view outside the window */
export const picture = (file: string, brightness: number) => {
  const material = new THREE.MeshBasicMaterial({ color: "#cfe0ea" });
  track(loadTexture(file, true).then((t) => { material.map = t; material.color.setScalar(brightness); material.needsUpdate = true; arrived(); }, () => undefined));
  return material;
};

let garden: Promise<THREE.Texture> | undefined;
/** Lights a scene with a photo taken outdoors, so windows reflect sky and trees */
export const lightFromGarden = (scene: THREE.Scene, strength: number) => {
  garden ??= new THREE.TextureLoader().loadAsync(url("garden.webp"));
  scene.environmentIntensity = strength;
  track(garden.then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = t;
    arrived();
  }, () => {
    garden = undefined;
    scene.add(new THREE.HemisphereLight("#ffffff", "#8a8f78", 2));
    arrived();
  }));
};

let light: Promise<THREE.DataTexture> | undefined;
/** Lights the scene with light captured in a real room, which is what gives metal and polish something to reflect */
export const lightFromRoom = (scene: THREE.Scene, strength: number) => {
  light ??= new RGBELoader().loadAsync(url("light.hdr"));
  scene.environmentIntensity = strength;
  track(light.then((t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = t;
    arrived();
  }, () => {
    light = undefined;
    scene.add(new THREE.HemisphereLight("#ffffff", "#b9a894", 2));
    arrived();
  }));
};

/* ---------- Plain materials ---------- */

export const steel = () => new THREE.MeshStandardMaterial({ color: "#c4c7c9", metalness: 1, roughness: 0.32 });
export const darkMetal = () => new THREE.MeshStandardMaterial({ color: "#2a2b2c", metalness: 0.8, roughness: 0.45 });
export const plain = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });

/** Lacquered or glazed surfaces */
export const gloss = (color: string, roughness = 0.14) => new THREE.MeshStandardMaterial({ color, roughness });
export const gold = () => new THREE.MeshStandardMaterial({ color: "#d3ad69", metalness: 1, roughness: 0.27 });
export const marble = (kind: "White" | "Grey" | "Black", roughness = 0.12) =>
  scanned(`marble${kind}`, { until: { White: "#eeeeec", Grey: "#8e9194", Black: "#1c1c1e" }[kind], roughness });
/** A lit strip or lamp */
export const glow = (color = "#ffdca6", strength = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });

const glowPictures = new Map<string, THREE.CanvasTexture>();
/** "out": light spilling past a shape's edges. "in": light spreading inwards from a frame. "up": light fading upwards. */
const spill = (kind: "out" | "in" | "up") => {
  let texture = glowPictures.get(kind);
  if (!texture) {
    const n = 128;
    const canvas = Object.assign(document.createElement("canvas"), { width: n, height: n });
    const c = canvas.getContext("2d")!;
    const pixels = c.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const [x, y] = [((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n];
      const edge = Math.min(x, 1 - x, y, 1 - y) * 2; // 0 at the rim, 1 in the middle
      const value = kind === "up" ? y ** 2.2 * Math.min(1, Math.min(x, 1 - x) * 12) : kind === "in" ? Math.max(0, 1 - edge * 1.9) ** 2.6 : Math.min(1, Math.min(x * 4, (1 - x) * 4, 1) * Math.min(y * 4, (1 - y) * 4, 1)) ** 2;
      pixels.data.set([255, 255, 255, value * 255], i * 4);
    }
    c.putImageData(pixels, 0, 0);
    texture = new THREE.CanvasTexture(canvas);
    glowPictures.set(kind, texture);
  }
  return texture;
};
/** The soft light a hidden strip throws on a nearby surface. It can't be clicked and casts nothing. */
export const halo = (w: number, d: number, kind: "out" | "in" | "up", color = "#ffcf8e", strength = 0.7) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color, map: spill(kind), transparent: true, opacity: strength, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.raycast = () => undefined;
  return mesh;
};
/** Light under a piece, on the floor around it */
export const underglow = (w: number, d: number, color?: string, strength?: number) => {
  const mesh = halo(w, d, "out", color, strength);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
};

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const text = (c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, color = "#f3f4f4", align: CanvasTextAlign = "left") => {
  c.font = `500 ${size}px "Radio Canada", sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(words, x, y);
};
const tile = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, 14);
  c.fill();
};
/** What the lit displays show */
const SCREENS = {
  fridge: [282, 512, (c, w) => {
    text(c, "9:41", 22, 48, 54);
    text(c, "Friday", 24, 92, 22, "#aeb6b8");
    tile(c, 18, 124, w - 36, 118, "#33443d"); text(c, "Tonight", 36, 154, 20, "#b9cbc1"); text(c, "Tomato pasta", 36, 194, 28);
    tile(c, 18, 256, 116, 104, "#4a3a30"); text(c, "3°", 76, 300, 38, "#fff", "center"); text(c, "Fridge", 76, 336, 18, "#d9c8bb", "center");
    tile(c, 148, 256, 116, 104, "#2f3f4d"); text(c, "-18°", 206, 300, 38, "#fff", "center"); text(c, "Freezer", 206, 336, 18, "#bccad6", "center");
    tile(c, 18, 374, w - 36, 116, "#2a2d2f"); text(c, "Shopping", 36, 402, 20, "#aeb6b8"); text(c, "Milk, eggs", 36, 442, 26);
  }],
  oven: [768, 96, (c, w, h) => { text(c, "Bake", 30, h / 2, 34, "#aeb6b8"); text(c, "180°C", w / 2, h / 2, 56, "#fff", "center"); text(c, "Start", w - 30, h / 2, 34, "#ffb27a", "right"); }],
  laundry: [680, 128, (c, w, h) => { text(c, "Wash and dry", 26, h / 2, 40); text(c, "1:38", w - 200, h / 2, 60, "#fff", "center"); c.strokeStyle = "#8fd8c4"; c.lineWidth = 6; c.beginPath(); c.arc(w - 60, h / 2, 34, 0, 7); c.stroke(); c.fillStyle = "#8fd8c4"; c.beginPath(); c.moveTo(w - 70, h / 2 - 15); c.lineTo(w - 70, h / 2 + 15); c.lineTo(w - 44, h / 2); c.fill(); }],
  sunset: [1024, 576, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.6);
    [["#23365e", 0], ["#7a5a86", 0.45], ["#e58a5c", 0.8], ["#ffd28a", 1]].forEach(([color, at]) => sky.addColorStop(at as number, color as string));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const hills = (base: number, size: number, color: string, seed: number, flip = 1) => {
      c.fillStyle = color; c.beginPath(); c.moveTo(0, h * 0.6);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.6 - flip * (base + size * Math.abs(Math.sin(x * 0.0061 + seed) * 0.7 + Math.sin(x * 0.017 + seed * 2) * 0.3)));
      c.lineTo(w, h * 0.6); c.fill();
    };
    hills(20, 170, "#5c4a70", 1); hills(8, 110, "#33375a", 3.2);
    const lake = c.createLinearGradient(0, h * 0.6, 0, h);
    [["#ffc681", 0], ["#b86c62", 0.35], ["#1f2f52", 1]].forEach(([color, at]) => lake.addColorStop(at as number, color as string));
    c.fillStyle = lake; c.fillRect(0, h * 0.6, w, h * 0.4);
    c.globalAlpha = 0.55; hills(8, 70, "#33375a", 3.2, -1); c.globalAlpha = 1;
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,214,150,${0.25 - i * 0.005})`; c.fillRect(w * 0.5 + Math.sin(i * 7) * 60 - 60, h * 0.61 + i * 5, 120 - i, 2); }
  }],
  art: [512, 640, (c, w, h) => {
    c.fillStyle = "#e9ddc9"; c.fillRect(0, 0, w, h);
    [["#a9b9c8", 0.42], ["#6f8cab", 0.52], ["#2f4b73", 0.6], ["#8ea6bd", 0.76], ["#c2ced8", 0.88]].forEach(([color, at], n) => {
      c.fillStyle = color as string; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (at as number) + Math.sin(x * 0.011 + n * 2.1) * 44 + Math.sin(x * 0.043 + n) * 13 + Math.sin(x * 0.12 + n * 3) * 5 + (n < 3 ? (x / w) * 90 - 30 : 0));
      c.lineTo(w, h); c.fill();
    });
  }],
  leaf: [320, 512, (c, w, h) => {
    c.fillStyle = "#f3eee4"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#8c6d3c"; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, h * 0.9); c.lineTo(w / 2, h * 0.14); c.stroke();
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
      const y = h * (0.74 - i * 0.05); const long = 98 * Math.sin(((i + 2.5) / 15) * Math.PI);
      c.fillStyle = i % 2 ? "#b8935a" : "#6e6a60"; c.beginPath(); c.moveTo(w / 2, y);
      c.quadraticCurveTo(w / 2 + s * long * 0.4, y - 48, w / 2 + s * long, y - 62); c.quadraticCurveTo(w / 2 + s * long * 0.6, y - 12, w / 2, y); c.fill();
    }
  }],
  rug: [768, 512, (c, w, h) => {
    c.fillStyle = "#cfc8bd"; c.fillRect(0, 0, w, h);
    let s = 7; const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) {
      const [x, y] = [random() * w, random() * h];
      const patch = Math.sin(x * 0.021) + Math.sin(y * 0.027 + 1) + Math.sin((x + y) * 0.013);
      c.fillStyle = patch > 0.5 ? ["#5d7391", "#7f92a8", "#3f5678"][i % 3] : ["#e6e0d5", "#b9b1a5", "#ddd6ca"][i % 3];
      c.globalAlpha = 0.6; c.fillRect(Math.round(x / 6) * 6, Math.round(y / 4) * 4, 6 + (i % 4) * 5, 4);
    }
    c.globalAlpha = 0.85; c.strokeStyle = "#56698a"; c.lineWidth = 9; c.strokeRect(26, 26, w - 52, h - 52); c.lineWidth = 3; c.strokeRect(42, 42, w - 84, h - 84);
  }],
  dish: [256, 56, (c, w, h) => text(c, "Eco 2:10", w / 2, h / 2, 38, "#fff", "center")],
  desktop: [1024, 580, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, w, h);
    [["#d8c3a5", 0], ["#a9836a", 0.5], ["#4d5d5b", 1]].forEach(([color, at]) => sky.addColorStop(at as number, color as string));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    tile(c, 120, 80, 560, 380, "#f7f5f0"); tile(c, 150, 115, 260, 26, "#3b4348");
    for (let i = 0; i < 6; i++) tile(c, 150, 170 + i * 42, 480 - ((i * 73) % 170), 14, "#cdc8bd");
    tile(c, 640, 170, 280, 300, "#26302f"); [90, 150, 120, 190].forEach((tall, i) => tile(c, 670 + i * 58, 445 - tall, 40, tall, "#c98d63"));
  }],
} satisfies Record<string, [number, number, Draw]>;
const screens = new Map<string, THREE.CanvasTexture>();
const drawn = (name: keyof typeof SCREENS) => {
  let texture = screens.get(name);
  if (!texture) {
    const [w, h, draw] = SCREENS[name];
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#0b0c0d";
    c.fillRect(0, 0, w, h);
    (draw as Draw)(c, w, h);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    screens.set(name, texture);
  }
  return texture;
};
export const screen = (name: keyof typeof SCREENS) => new THREE.MeshBasicMaterial({ map: drawn(name) });
export const print = (name: keyof typeof SCREENS) => new THREE.MeshStandardMaterial({ map: drawn(name), roughness: 0.9 });

/* ---------- Shapes ---------- */

/** Lays a scan over a shape at real scale. The grain follows the longer side when `grain` is set. */
export const layFeet = (geometry: THREE.BufferGeometry, grain?: [number, number, number]) => {
  const { position: p, normal: n } = geometry.attributes;
  const uv = new Float32Array(p.count * 2);
  // Loose triangles pick one direction each, so the scan never smears across a bend
  const facing = (i: number, axis: 0 | 1 | 2) => {
    const first = i - (i % 3);
    return Math.abs(geometry.index ? n.getComponent(i, axis) : n.getComponent(first, axis) + n.getComponent(first + 1, axis) + n.getComponent(first + 2, axis));
  };
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [facing(i, 0), facing(i, 1), facing(i, 2)];
    const [a, b] = ay >= ax && ay >= az ? [0, 2] : ax >= az ? [2, 1] : [0, 1];
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    const swap = grain && grain[a] > grain[b];
    uv[i * 2] = v[swap ? b : a];
    uv[i * 2 + 1] = v[swap ? a : b];
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
};

export const solid = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** A block with softened edges, standing on y */
export const block = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, edge = 0.03) =>
  solid(layFeet(new RoundedBoxGeometry(w, h, d, 2, Math.min(edge, w / 2.1, h / 2.1, d / 2.1)), [w, h, d]), material, x, y + h / 2, z);

let folds = [36, 6];
/** Makes something with plainer cloth and padding, for when it's seen from far away */
export const plainly = <T,>(make: () => T): T => {
  folds = [10, 3];
  try { return make(); } finally { folds = [36, 6]; }
};

/** Cloth and padding: a box whose points are moved by `shape`, given -1 to 1 along each side */
export const soft = (w: number, h: number, d: number, material: THREE.Material, shape: (a: number, b: number, c: number) => [number, number, number], x = 0, y = 0, z = 0) => {
  const box = new THREE.BoxGeometry(2, 2, 2, folds[0], folds[1], folds[0]);
  box.deleteAttribute("uv");
  box.deleteAttribute("normal");
  const geometry = mergeVertices(box);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, b, c] = shape(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, (a * w) / 2, (b * h) / 2, (c * d) / 2);
  }
  geometry.computeVertexNormals();
  return solid(layFeet(geometry.toNonIndexed()), material, x, y + h / 2, z);
};

/** A firm cushion: a box with fully rounded edges and a slight rise in the middle */
export const pad = (w: number, h: number, d: number, material: THREE.Material, { x = 0, y = 0, z = 0, round = 0.2, crown = 0 }) => {
  const half = [w / 2, h / 2, d / 2];
  const edge = Math.min(round, ...half);
  return soft(w, h, d, material, (...at) => {
    const point = at.map((v, i) => Math.sin((v * Math.PI) / 2) * half[i]); // more points near the edges
    const core = point.map((v, i) => Math.max(edge - half[i], Math.min(half[i] - edge, v)));
    const out = point.map((v, i) => v - core[i]);
    const long = Math.hypot(...out) || 1;
    const [a, b, c] = core.map((v, i) => (v + (out[i] / long) * edge) / half[i]);
    return [a, b + (b > 0 ? (crown / half[1]) * (1 - a * a) * (1 - c * c) : 0), c];
  }, x, y, z);
};

interface Extrusion { x?: number; y?: number; z?: number; bevel?: number; curve?: number }
const pull = (shape: THREE.Shape, depth: number, bevel: number, curve: number) =>
  new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, curveSegments: curve, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bevel > 0.1 ? 7 : 3 }).translate(0, 0, bevel);

/** An outline seen from above, raised to height `h` with rounded edges */
export const slab = (outline: [number, number][], h: number, material: THREE.Material, { x = 0, y = 0, z = 0, bevel = 0.05 }: Extrusion = {}) => {
  const shape = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, -b)));
  const geometry = toCreasedNormals(pull(shape, h, Math.min(bevel, h / 2.1), 1).rotateX(-Math.PI / 2), 0.7);
  return solid(layFeet(geometry), material, x, y, z);
};

/** An outline seen from the front, with depth `d` */
export const extrude = (shape: THREE.Shape, d: number, material: THREE.Material, { x = 0, y = 0, z = 0, bevel = 0, curve = 12 }: Extrusion = {}) =>
  solid(layFeet(toCreasedNormals(pull(shape, d, bevel, curve).translate(0, 0, -d / 2), 0.5)), material, x, y, z);

export const rod = (radius: number, length: number, material: THREE.Material, along: "x" | "y" | "z", x: number, y: number, z: number) => {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 20);
  if (along === "x") geometry.rotateZ(Math.PI / 2);
  if (along === "z") geometry.rotateX(Math.PI / 2);
  return solid(geometry, material, x, y, z);
};

/** Frees what a view made. Scans are shared, so they stay for the next one. */
export const dispose = (root: THREE.Object3D) =>
  root.traverse((o) => {
    if ("dispose" in o && typeof o.dispose === "function") o.dispose(); // mirrors hold a picture of their own
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
  });
