import * as THREE from "three";
import { FURNITURE, type Kind } from "@/lib/tour";
import { block, darkMetal, glow, gloss, gold, halo, marble, pad, plain, print, rod, scanned, screen, slab, soft, solid, steel, underglow } from "./assets";

/**
 * Current-style furniture and appliances, drawn in code so each piece is exactly the size it says.
 * Everything is in feet, standing on y = 0 and facing +z. No piece copies a particular brand's product.
 */

type P = [x: number, z: number];

const cloth = (color: string) => scanned("linen", { color, roughness: 0.95, relief: 0.6 });
const boucle = (color: string) => scanned("carpet", { color, roughness: 1, relief: 1.3, reliefOnly: true });
const oak = () => scanned("wood", { until: "#b08a5c", roughness: 0.75 });
const blackGlass = () => new THREE.MeshStandardMaterial({ color: "#0b0c0d", roughness: 0.07 });
const NAVY = "#1b2a49";
/** Short pile that catches the light at its edges */
const velvet = (color: string) => {
  const sheen = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45);
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, sheen: 1, sheenColor: sheen, sheenRoughness: 0.35 });
};
const mirror = () => new THREE.MeshStandardMaterial({ color: "#dfe6ea", metalness: 1, roughness: 0.03 });

/* ---------- Outlines seen from above ---------- */

const power = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** (2 / n);
/** From an oval (n = 2) to nearly a rectangle (n = 8) */
const oval = (w: number, d: number, n = 2, count = 96): P[] =>
  Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2;
    return [(w / 2) * power(Math.cos(t), n), (d / 2) * power(Math.sin(t), n)];
  });

/** Points spread evenly along a line, so curves stay smooth and flutes come out equal */
const even = (points: P[], count: number, closed = false): P[] => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed);
  curve.arcLengthDivisions = 600;
  return curve.getSpacedPoints(count).slice(0, closed ? count : count + 1).map((v) => [v.x, v.z]);
};
const sideways = (points: P[], i: number, closed: boolean): P => {
  const n = points.length;
  const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
  const b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
};

/** A band of even thickness along a line, with round ends */
const band = (line: P[], thick: number): P[] => {
  const points = even(line, 60);
  const r = thick / 2;
  const edge = (s: number) => points.map(([x, z], i): P => { const [a, b] = sideways(points, i, false); return [x + a * r * s, z + b * r * s]; });
  const cap = (i: number, flip: number) => {
    const [a, b] = sideways(points, i, false);
    return Array.from({ length: 9 }, (_, k): P => {
      const t = ((k + 1) / 10) * Math.PI;
      const [c, s] = [Math.cos(t) * r * flip, Math.sin(t) * r * flip];
      return [points[i][0] + a * c - b * s, points[i][1] + b * c + a * s];
    });
  };
  return [...edge(1), ...cap(points.length - 1, 1), ...edge(-1).reverse(), ...cap(0, -1)];
};

/** Rounds every flute outwards around a closed outline */
const flutes = (outline: P[], size: number): P[] => {
  const round = even(outline, 400, true);
  const length = round.reduce((sum, p, i) => sum + Math.hypot(p[0] - round[(i + 1) % 400][0], p[1] - round[(i + 1) % 400][1]), 0);
  const count = Math.round(length / size);
  const points = even(outline, count * 7, true);
  return points.map(([x, z], i) => {
    const [a, b] = sideways(points, i, true);
    const out = Math.sin(((i % 7) / 7) * Math.PI) * size * 0.4;
    return [x + a * out, z + b * out];
  });
};
/** A row of flutes for a flat front */
const ribs = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, size = 0.11) => {
  const count = Math.round(w / size);
  const step = w / count;
  const line: P[] = [[-w / 2, -0.06]];
  for (let i = 0; i < count; i++) for (let k = 0; k <= 6; k++) line.push([-w / 2 + step * (i + 0.02 + (k / 6) * 0.96), Math.sin((k / 6) * Math.PI) * step * 0.42]);
  line.push([w / 2, -0.06]);
  return slab(line, h, material, { x, y, z, bevel: 0 });
};

const wave = (x: number, z: number) => Math.sin(x * 5 + z * 2.3) * 0.5 + Math.sin(x * 2.1 - z * 6.2 + 1) * 0.3 + Math.sin(x * 11 + z * 8.4) * 0.2;
const pillow = (a: number, b: number, c: number): [number, number, number] => {
  const puff = Math.pow(Math.max(0, (1 - a ** 4) * (1 - c ** 4)), 0.38);
  return [a * (1 - 0.06 * c * c), b * puff + 0.04 * wave(a * 1.6, c * 1.6) * puff, c * (1 - 0.1 * a * a)];
};

/** Back and arms in one wrap-around curve, lower towards the front */
const wrap = (w: number, d: number, h: number, thick: number, reach: number, material: THREE.Material, y: number, n: number, dip: number) => {
  const line: P[] = Array.from({ length: 41 }, (_, i) => {
    const t = Math.PI + reach - (i / 40) * (Math.PI + reach * 2);
    return [((w - thick) / 2) * power(Math.cos(t), n), -((d - thick) / 2) * power(Math.sin(t), n)];
  });
  const mesh = slab(band(line, thick), h, material, { y, bevel: thick * 0.42 });
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const front = THREE.MathUtils.smoothstep(p.getZ(i), -d * 0.3, d * 0.45);
    p.setY(i, p.getY(i) * (1 - dip * front));
  }
  return mesh;
};

const books = (x0: number, y: number, count: number, room: number, z: number, d: number, seed: number) => {
  const colors = ["#e6dfd2", "#8d9a86", "#c9b79a", "#3b4348", "#b5785a", "#d8d3c8", "#6d7f86"].map(plain);
  let x = x0;
  return Array.from({ length: count }, (_, i) => {
    const thick = 0.07 + ((i * 7 + seed * 3) % 5) * 0.013;
    const book = block(thick, room * (0.62 + ((i * 5 + seed) % 4) * 0.07), d, colors[(i * 3 + seed) % 7], x + thick / 2, y, z, 0.008);
    x += thick + 0.005;
    return book;
  });
};
/** A turned shape such as a vase or lampshade, from [radius, height] pairs */
const turned = (outline: [number, number][], material: THREE.Material, x: number, y: number, z: number) =>
  solid(new THREE.LatheGeometry(new THREE.SplineCurve(outline.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(40), 48), material, x, y, z);

const face = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number) => {
  const mesh = solid(new THREE.PlaneGeometry(w, h), material, x, y + h / 2, z);
  mesh.castShadow = false;
  return mesh;
};

const feet = (w: number, d: number, h: number, material: THREE.Material, inset = 0.3) =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz) => solid(new THREE.CylinderGeometry(0.06, 0.035, h, 14), material, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset))));
const cushion = (size: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) => soft(size, 0.5, size * 0.94, material, pillow, x, y, z).rotateY(turn).rotateX(1.2);

const greens = ["#3f6b34", "#55843f", "#2f5a30"];
/** Arching fronds or leaves, as one shape */
const fronds = (count: number, long: number, wide: number, leaflets: number, x: number, y: number, z: number, seed = 1) => {
  let n = seed * 7919;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const position: number[] = [];
  const colour: number[] = [];
  const tint = new THREE.Color();
  const face3 = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => { for (const v of [a, b, c]) { position.push(v.x, v.y, v.z); colour.push(tint.r, tint.g, tint.b); } };
  for (let f = 0; f < count; f++) {
    const turn = f * 2.4 + random() * 0.4;
    const lean = 0.25 + (f / count) * 0.85;
    const reach = long * (0.75 + random() * 0.3);
    const along = (t: number) => { const out = Math.sin(lean) * reach * t * (0.6 + 0.4 * t); return new THREE.Vector3(Math.cos(turn) * out, reach * Math.cos(lean) * t - reach * 0.42 * lean * t * t * t, Math.sin(turn) * out); };
    const across = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
    for (let i = 1; i <= leaflets; i++) {
      const t = 0.18 + (i / leaflets) * 0.82;
      const [root, next] = [along(t), along(Math.min(1.02, t + 0.07))];
      const size = wide * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.86 + 0.25);
      for (const s of [-1, 1]) {
        tint.set(greens[(f + i) % 3]).multiplyScalar(0.85 + random() * 0.4);
        const forward = next.clone().sub(root).normalize();
        const tip = root.clone().addScaledVector(across, s * size).addScaledVector(forward, size * 0.7).add(new THREE.Vector3(0, -size * 0.25, 0));
        const mid = root.clone().lerp(tip, 0.45).addScaledVector(forward, size * 0.14 + long * 0.012).add(new THREE.Vector3(0, size * 0.06, 0));
        const under = root.clone().lerp(tip, 0.45).addScaledVector(forward, -size * 0.14);
        face3(root, mid, tip); face3(root, tip, under);
      }
    }
    tint.set("#4a6b3a");
    for (let i = 0; i < 8; i++) { const [a, b] = [along(i / 8), along((i + 1) / 8)]; const t = across.clone().multiplyScalar(0.012 * long * 0.3); face3(a.clone().sub(t), b.clone().sub(t), b.clone().add(t)); face3(a.clone().sub(t), b.clone().add(t), a.clone().add(t)); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  geometry.computeVertexNormals();
  return solid(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 }), x, y, z);
};
/** A small potted plant for shelves and worktops */
const sprig = (x: number, y: number, z: number, size = 1, seed = 3, pot = "#f1efea") => [
  turned([[0.02, 0], [0.13 * size, 0.01], [0.17 * size, 0.2 * size], [0.18 * size, 0.3 * size]], gloss(pot, 0.4), x, y, z),
  fronds(11, 0.55 * size, 0.09 * size, 9, x, y + 0.26 * size, z, seed),
];
/** White blooms in a vase */
const flowers = (x: number, y: number, z: number, size = 1) => {
  const petal = plain("#f7f3ea");
  return [
    turned([[0.02, 0], [0.14 * size, 0.02], [0.17 * size, 0.2 * size], [0.09 * size, 0.38 * size], [0.12 * size, 0.46 * size]], steel(), x, y, z),
    ...Array.from({ length: 13 }, (_, i) => {
      const [t, r] = [i * 2.4, 0.075 * size * Math.sqrt(i)];
      return solid(new THREE.IcosahedronGeometry(0.105 * size, 1), petal, x + Math.cos(t) * r, y + (0.72 - r * r * 1.9 / size / size) * size, z + Math.sin(t) * r);
    }),
    fronds(9, 0.5 * size, 0.08 * size, 5, x, y + 0.42 * size, z, 5),
  ];
};
/** Handles on tall doors */
const bar = (x: number, y: number, z: number, h: number, material: THREE.Material) => block(0.055, h, 0.07, material, x, y, z + 0.05, 0.012);

/** A padded sofa body: base, seats, straight back and arms */
const seats = (w: number, d: number, h: number, count: number, wool: THREE.Material, arms: [left: boolean, right: boolean]) => {
  const arm = 0.62;
  const [l, r2] = [-w / 2 + (arms[0] ? arm : 0), w / 2 - (arms[1] ? arm : 0)];
  const each = (r2 - l) / count;
  return [
    block(w - 0.04, 0.75, d - 0.06, wool, 0, 0.32, 0, 0.1), pad(w - 0.02, h - 0.55, 0.75, wool, { y: 0.4, z: -d / 2 + 0.38, round: 0.2 }),
    ...([[-1, arms[0]], [1, arms[1]]] as const).filter(([, on]) => on).map(([s]) => pad(arm, 1.72, d - 0.04, wool, { x: s * (w / 2 - arm / 2), y: 0.34, round: 0.17 })),
    ...Array.from({ length: count }, (_, i) => pad(each - 0.02, 0.6, d - 0.72, wool, { x: l + each * (i + 0.5), y: 1, z: 0.35, round: 0.17, crown: 0.06 })),
    ...Array.from({ length: count }, (_, i) => pad(each - 0.05, 1.15, 0.55, wool, { x: l + each * (i + 0.5), y: 1.5, z: -d / 2 + 0.85, round: 0.22 }).rotateX(-0.12)),
  ];
};

/* ---------- Pieces ---------- */

const BUILT: Record<Kind, (w: number, d: number, h: number) => THREE.Object3D[]> = {
  sofa: (w, d, h) => [
    ...seats(w, d, h, 3, cloth("#a9a7a4"), [true, true]), ...feet(w, d, 0.34, gold()),
    cushion(1.4, velvet("#27477f"), -w * 0.33, 1.85, -0.25, 0.35), cushion(1.25, cloth("#e4e8ea"), -w * 0.2, 1.8, 0.02, 0.15),
    cushion(1.4, velvet("#4a6ea0"), w * 0.33, 1.85, -0.25, -0.35),
  ],
  sectional: (w, d, h) => {
    const wool = cloth("#bdb6ad");
    const deep = 3.1;
    const side = new THREE.Group().add(...seats(d - deep, deep, h, 2, wool, [false, true]));
    // The left arm runs forward, facing the middle
    side.rotation.y = Math.PI / 2;
    side.scale.x = -1;
    side.position.set(-w / 2 + deep / 2, 0, deep / 2);
    const back = new THREE.Group().add(...seats(w - deep, deep, h, 2, wool, [false, true]));
    back.position.set(deep / 2, 0, -d / 2 + deep / 2);
    const corner = new THREE.Group().add(
      block(deep - 0.04, 0.75, deep - 0.04, wool, 0, 0.32, 0, 0.1), pad(deep, h - 0.55, 0.75, wool, { y: 0.4, z: -deep / 2 + 0.38, round: 0.2 }), pad(0.75, h - 0.55, deep, wool, { x: -deep / 2 + 0.38, y: 0.4, round: 0.2 }),
      pad(deep - 0.72, 0.6, deep - 0.72, wool, { x: 0.35, y: 1, z: 0.35, round: 0.17, crown: 0.06 }),
      cushion(1.45, cloth("#55565a"), -0.45, 1.85, -0.5, 0.78), 
    );
    corner.position.set(-w / 2 + deep / 2, 0, -d / 2 + deep / 2);
    const metal = gold();
    const foot = (x: number, z: number) => block(0.12, 0.33, 0.12, metal, x, 0, z, 0.01);
    return [
      side, back, corner, foot(w / 2 - 0.2, -d / 2 + 0.2), foot(w / 2 - 0.2, -d / 2 + deep - 0.2), foot(-w / 2 + 0.2, d / 2 - 0.2), foot(-w / 2 + deep - 0.2, d / 2 - 0.2), foot(-w / 2 + 0.2, -d / 2 + 0.2),
      cushion(1.35, cloth("#efe8dc"), -w / 2 + 3.6, 1.8, -d / 2 + 1.25, 0.1), cushion(1.4, cloth("#55565a"), w / 2 - 1.25, 1.85, -d / 2 + 1.25, -0.3), cushion(1.3, cloth("#efe8dc"), w / 2 - 2.3, 1.8, -d / 2 + 1.3, -0.1),
    ];
  },
  armchair: (w, d, h) => {
    const wool = velvet("#b9ada1");
    return [
      ...feet(w, d, 0.5, gold(), 0.55), slab(oval(w - 0.4, d - 0.4, 2.5), 0.05, gold(), { y: 0.46, bevel: 0.01 }),
      slab(oval(w - 0.14, d - 0.14, 2.5), 0.62, wool, { y: 0.5, bevel: 0.2 }),
      wrap(w, d, h - 0.5, 0.55, 0.32, wool, 0.5, 2.5, 0.2),
      slab(oval(w - 0.95, d - 0.7, 2.8), 0.6, wool, { y: 0.98, z: 0.27, bevel: 0.25 }),
    ];
  },
  coffee: (w, _d, h) => {
    const metal = gold();
    const r = w / 2 - 0.08;
    const hoop = (y: number) => solid(new THREE.TorusGeometry(r, 0.045, 10, 80).rotateX(Math.PI / 2), metal, 0, y, 0);
    return [
      hoop(0.05), hoop(h - 0.2),
      ...Array.from({ length: 26 }, (_, i) => block(0.06, h - 0.2, 0.025, metal, Math.cos((i / 26) * Math.PI * 2) * r, 0.04, Math.sin((i / 26) * Math.PI * 2) * r, 0.005).rotateY(Math.PI / 2 - (i / 26) * Math.PI * 2)),
      slab(oval(w, w), 0.15, marble("White"), { y: h - 0.15, bevel: 0.04 }),
      ...flowers(0.15, h, -0.25, 1.15), ...[0, 1].map((i) => block(0.95 - i * 0.12, 0.09, 0.66 - i * 0.06, plain(["#3b4348", "#e6dfd2"][i]), -0.62, h + i * 0.09, 0.4, 0.01).rotateY(0.25 - i * 0.3)),
      turned([[0.02, 0], [0.17, 0.02], [0.2, 0.16], [0.16, 0.3], [0.13, 0.31]], metal, 0.72, h, 0.4),
    ];
  },
  tv: (w, d, h) => {
    const lacquer = gloss("#8f8b87", 0.2);
    const [wide, tall] = [4.76, 2.68]; // a 65 inch screen
    const metal = darkMetal();
    const back = -d / 2;
    const strip = block(w - 0.3, 0.04, 0.05, glow(), 0, 0.62, back + 0.2, 0.01);
    strip.castShadow = false;
    const wash = halo(w * 0.95, 1.7, "up", "#ffcf8e", 0.5);
    wash.position.set(0, 2.45, back + 0.03);
    return [
      // A console that floats clear of the floor, lit from below
      block(w, 1, d - 0.05, lacquer, 0, 0.66, -0.02, 0.03), ...[-1, 0, 1].map((i) => block(w / 3 - 0.03, 0.9, 0.05, lacquer, (i * w) / 3, 0.71, d / 2 - 0.03, 0.01)),
      block(w - 1, 0.68, 0.3, plain("#2b2a29"), 0, 0, back + 0.17), strip, underglow(w + 0.8, d + 1.2), wash,
      block(1, 1, 0.12, metal, 0, h - 2, back + 0.06), block(wide, tall, 0.09, metal, 0, h - tall, back + 0.17, 0.02), face(wide - 0.05, tall - 0.05, screen("sunset"), 0, h - tall + 0.025, back + 0.219),
      block(3, 0.17, 0.27, cloth("#35373a"), 0, 1.66, 0.2, 0.08),
      turned([[0.02, 0], [0.18, 0.02], [0.24, 0.22], [0.08, 0.42], [0.06, 0.55]], gold(), -w / 2 + 0.55, 1.66, 0), turned([[0.02, 0], [0.13, 0.02], [0.17, 0.16], [0.06, 0.3], [0.045, 0.38]], gold(), -w / 2 + 1, 1.66, 0.15),
      ...sprig(w / 2 - 0.6, 1.66, 0, 1.2),
    ];
  },
  lamp: (w, _d, h) => {
    const metal = gold();
    const shade = new THREE.MeshStandardMaterial({ color: "#fff6e6", emissive: "#ffd9a0", emissiveIntensity: 0.7, roughness: 0.8, side: THREE.DoubleSide });
    return [
      slab(oval(w * 0.7, w * 0.7), 0.1, marble("White"), { bevel: 0.03 }), rod(0.04, h - 0.5, metal, "y", 0, (h - 0.5) / 2 + 0.1, 0),
      solid(new THREE.CylinderGeometry(w * 0.4, w / 2, 1.05, 48, 1, true), shade, 0, h - 0.62, 0), solid(new THREE.SphereGeometry(0.15, 20, 14), glow("#fff0d2", 1.8), 0, h - 0.65, 0), solid(new THREE.SphereGeometry(0.05, 16, 12), metal, 0, h - 0.05, 0),
    ];
  },
  plant: (_w, _d, h) => [
    turned([[0.02, 0], [0.46, 0.01], [0.5, 0.1], [0.52, 1.25], [0.49, 1.3], [0.47, 1.2]], gold(), 0, 0, 0),
    solid(new THREE.CircleGeometry(0.47, 32).rotateX(-Math.PI / 2), plain("#3a2c22"), 0, 1.15, 0),
    ...[0, 1, 2].map((i) => rod(0.035, 0.9, plain("#6d7a45"), "y", Math.cos(i * 2.1) * 0.1, 1.55, Math.sin(i * 2.1) * 0.1)),
    fronds(15, h - 1.6, 0.42, 24, 0, 1.55, 0, 2),
  ],
  rug: (w, d, h) => {
    const top = solid(new THREE.PlaneGeometry(w - 0.02, d - 0.02).rotateX(-Math.PI / 2), print("rug"), 0, h + 0.001, 0);
    top.castShadow = false;
    return [block(w, h, d, plain("#cfc8bd"), 0, 0, 0, 0.02), top];
  },
  art: (w, d, h) => {
    const [metal, z] = [gold(), -d / 2 + 0.06];
    return [...[-1, 1].flatMap((s) => [block(0.07, h, 0.12, metal, s * (w / 2 - 0.035), 0, z, 0.01), block(w, 0.07, 0.12, metal, 0, s < 0 ? 0 : h - 0.07, z, 0.01)]), face(w - 0.1, h - 0.1, print("art"), 0, 0.05, z + 0.02)];
  },
  prints: (_w, d, h) => {
    const [metal, z] = [gold(), -d / 2 + 0.05];
    return [-1, 0, 1].flatMap((i) => [
      block(1.52, h, 0.08, metal, i * 2.02, 0, z, 0.01), face(1.44, h - 0.08, print("leaf"), i * 2.02, 0.04, z + 0.045),
    ]);
  },
  aircon: (w, d, h) => {
    const white = gloss("#f6f6f4", 0.35);
    return [
      block(w, h, d, white, 0, 0, 0, 0.1), block(w - 0.2, 0.18, 0.06, plain("#26282a"), 0, 0.07, d / 2 - 0.02, 0.02), block(w - 0.24, 0.03, 0.12, white, 0, 0.14, d / 2 + 0.01, 0.01).rotateX(0.4),
      block(w - 0.12, 0.015, 0.02, plain("#c9c9c6"), 0, 0.32, d / 2 - 0.004, 0.004),
    ];
  },
  island: (w, d, h) => {
    const stone = marble("White");
    const lacquer = gloss("#5f6366", 0.25);
    const strip = (z: number, y: number) => { const m = block(w - 0.7, 0.04, 0.05, glow(), 0, y, z, 0.01); m.castShadow = false; return m; };
    const wash = halo(w - 0.6, 1.4, "up", "#ffcf8e", 0.4);
    wash.position.set(0, h - 0.95, d / 2 - 0.32);
    wash.rotation.z = Math.PI;
    return [
      block(w, 0.2, d, stone, 0, h - 0.2, 0, 0.02), ...[-1, 1].map((s) => block(0.2, h - 0.2, d, stone, s * (w / 2 - 0.1), 0, 0, 0.02)), // stone runs down both ends
      block(w - 0.42, h - 0.55, d - 0.85, plain("#26282a"), 0, 0.3, 0), ribs(w - 0.46, h - 0.6, lacquer, 0, 0.32, d / 2 - 0.42, 0.17),
      ...[0, 1, 2, 3].map((i) => block((w - 0.5) / 4 - 0.02, h - 0.7, 0.06, lacquer, -(w - 0.5) / 2 + ((w - 0.5) / 4) * (i + 0.5), 0.36, -d / 2 + 0.38, 0.01)),
      block(w - 0.5, 0.3, d - 1.2, plain("#1b1c1d")), strip(d / 2 - 0.36, h - 0.24), strip(d / 2 - 0.5, 0.26), strip(-d / 2 + 0.5, 0.26), underglow(w + 0.8, d + 1.2), wash,
      ...sprig(-w / 2 + 0.8, h, -0.3, 1.3, 6), turned([[0.02, 0], [0.3, 0.02], [0.48, 0.2], [0.5, 0.26], [0.45, 0.22], [0.25, 0.07], [0.01, 0.05]], gold(), 0.4, h, 0),
      ...[["#d8b62c", 0.2, 0], ["#8aa832", 0.55, 0.12], ["#d8b62c", 0.45, -0.17]].map(([c, x, z]) => solid(new THREE.SphereGeometry(0.14, 20, 14), plain(c as string), x as number, h + 0.21, z as number)),
    ];
  },
  table: (w, d, h) => [
    slab(oval(w * 0.52, d * 0.5, 2.4), 0.1, gold(), { bevel: 0.02 }), slab(flutes(oval(w * 0.42, d * 0.36, 2.3), 0.15), h - 0.24, gloss("#5f6366", 0.3), { y: 0.08, bevel: 0 }),
    slab(oval(w, d, 2.5, 140), 0.16, marble("White"), { y: h - 0.16, bevel: 0.05 }), ...flowers(0, h, 0, 1.1),
  ],
  chair: (w, d, h) => {
    const wool = velvet("#a39b94");
    const wood = gold();
    const leg = (sx: number, sz: number, top: number) => {
      const [foot, head] = [new THREE.Vector3(sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07)), new THREE.Vector3(sx * (w / 2 - 0.17), top, sz * (d / 2 - 0.2))];
      const mesh = solid(new THREE.CylinderGeometry(0.06, 0.04, foot.distanceTo(head), 16), wood);
      mesh.position.lerpVectors(foot, head, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.sub(foot).normalize());
      return mesh;
    };
    return [
      ...[-1, 1].flatMap((s) => [leg(s, 1, 1.38), leg(s, -1, 2.1)]),
      slab(oval(w - 0.16, d - 0.2, 3.2), 0.1, wood, { y: 1.28, bevel: 0.03 }),
      slab(oval(w - 0.08, d - 0.12, 3), 0.28, wool, { y: 1.36, z: 0.02, bevel: 0.12 }),
      wrap(w, d, 0.82, 0.24, 0.02, wool, h - 0.82, 2.4, 0),
    ];
  },
  nightstand: (w, _d, h) => [
    slab(oval(w - 0.1, w - 0.1), h - 0.1, gloss(NAVY, 0.25), { bevel: 0.03 }), slab(oval(w, w), 0.1, marble("White"), { y: h - 0.1, bevel: 0.03 }),
    ...[-0.5, 0.5].map((x) => block(0.05, h - 0.1, 0.03, gold(), x, 0, Math.sqrt((w / 2 - 0.05) ** 2 - 0.25) + 0.01, 0.005)),
    ...flowers(-0.2, h, -0.2, 0.9), block(0.62, 0.08, 0.45, plain("#23314f"), 0.2, h, 0.25, 0.01).rotateY(0.2),
  ],
  wardrobe: (w, d, h) => {
    const navy = gloss(NAVY, 0.28);
    const white = gloss("#eeedea", 0.22);
    const metal = steel();
    const dark = plain("#2a2d33");
    const front = d / 2 - 0.05;
    const upper = 1.5;
    const doorTop = h - upper;
    const cell = w / 4; // white doors, lit glass middle, white doors, open shelves
    const x = (i: number) => -w / 2 + cell * (i + 0.5);
    const lit = (y: number, at: number, wide = cell - 0.2) => { const m = block(wide, 0.03, 0.04, glow("#fff1da", 1.5), at, y, -d / 2 + 0.16, 0.005); m.castShadow = false; return m; };
    const shirts = ["#f2f0ea", "#dfe3e8", "#27406f", "#f2f0ea", "#1d2c4d", "#c9ced6", "#27406f", "#e9e2d5", "#1d2c4d"];
    const shine = halo(cell - 0.1, doorTop - 2.6, "up", "#ffe9c8", 0.35);
    shine.position.set(x(1), (doorTop + 2.4) / 2, -d / 2 + 0.14);
    shine.rotation.z = Math.PI;
    const glass = new THREE.MeshStandardMaterial({ color: "#20262c", roughness: 0.03, transparent: true, opacity: 0.28 });
    return [
      // Carcass, with the middle and right bays left open
      block(w, 0.3, d - 0.25, dark, 0, 0, -0.1), block(w, h - 0.3, 0.08, navy, 0, 0.3, -d / 2 + 0.05, 0.005), block(w, upper, d - 0.12, navy, 0, doorTop, -0.06, 0.01),
      ...[-w / 2 + 0.04, -w / 2 + cell, -w / 2 + cell * 2, -w / 2 + cell * 3, w / 2 - 0.04].map((at) => block(0.08, h - 0.3, d - 0.1, navy, at, 0.3, -0.05, 0.005)),
      ...[0, 1, 2, 3].flatMap((i) => [-1, 1].map((s) => block(cell / 2 - 0.02, upper - 0.04, 0.06, navy, x(i) + (s * cell) / 4, doorTop + 0.02, front, 0.01))), ...[0, 1, 2, 3].flatMap((i) => [-1, 1].map((s) => bar(x(i) + s * 0.08, doorTop + 0.15, front, 0.45, metal))),
      ...[0, 2].flatMap((i) => [-1, 1].flatMap((s) => [block(cell / 2 - 0.02, doorTop - 0.34, 0.07, white, x(i) + (s * cell) / 4, 0.32, front, 0.012), bar(x(i) + s * 0.08, 2.4, front, 1.5, metal)])),
      // Lit middle: clothes above, drawers below
      ...[0, 1, 2].map((i) => block(cell - 0.12, 0.62, 0.07, navy, x(1), 0.33 + i * 0.65, front, 0.012)), ...[0, 1, 2].map((i) => block(0.5, 0.035, 0.05, metal, x(1), 0.62 + i * 0.65, front + 0.05, 0.01)),
      block(cell - 0.1, 0.06, d - 0.2, dark, x(1), 2.3, -0.05, 0.005), rod(0.035, cell - 0.1, metal, "x", x(1), doorTop - 0.45, -0.1), lit(doorTop - 0.06, x(1)), shine,
      ...shirts.map((c, i) => block(0.075, 2 + (i % 3) * 0.18, 1.05, cloth(c), x(1) - 0.76 + i * 0.19, doorTop - 2.7 - (i % 3) * 0.18, -0.1, 0.035)),
      ...[-1, 1].flatMap((s) => [face(cell / 2 - 0.08, doorTop - 2.42, glass, x(1) + (s * cell) / 4, 2.38, front), ...[-1, 1].map((e) => block(0.04, doorTop - 2.4, 0.05, darkMetal(), x(1) + (s * cell) / 4 + e * (cell / 4 - 0.04), 2.36, front, 0.005))]),
      // Open shelves
      ...[0, 1].map((i) => block(cell - 0.12, 0.62, 0.07, navy, x(3), 0.33 + i * 0.65, front, 0.012)), ...[0, 1].map((i) => block(0.5, 0.035, 0.05, metal, x(3), 0.62 + i * 0.65, front + 0.05, 0.01)),
      ...[1.65, 2.75, 3.85, 4.95].flatMap((y) => [block(cell - 0.1, 0.07, d - 0.2, navy, x(3), y, -0.05, 0.005), lit(y - 0.04, x(3))]), lit(doorTop - 0.06, x(3)),
      ...flowers(x(3), 1.72, 0.1, 0.95), ...books(x(3) - 0.7, 2.82, 7, 0.9, 0, 0.6, 2), ...sprig(x(3) + 0.35, 3.92, 0.1, 1.2, 8), block(0.7, 0.55, 0.35, plain("#1f2329"), x(3), 5.02, 0.1, 0.08), underglow(w + 0.4, d + 1, "#fff0d8", 0.5),
    ];
  },
  dressing: (w, d, h) => {
    const grey = gloss("#7d8185", 0.18);
    const slats = gloss("#5d6165", 0.35);
    const back = -d / 2;
    const deep = 1.45;
    // Half-moon mirror with a lit rim, straight on the left
    const r = 1.75;
    const moon = (size: number) => { const s = new THREE.Shape(); s.moveTo(0, -size); s.absarc(0, 0, size, -Math.PI / 2, Math.PI / 2, false); s.lineTo(0, -size); return s; };
    const flat = (size: number, material: THREE.Material, z: number, x = 0) => { const m = solid(new THREE.ShapeGeometry(moon(size), 48), material, -0.75 + x, 4.55, z); m.castShadow = false; return m; };
    const wash = halo(w, h - 0.4, "out", "#ffcf8e", 0.35);
    wash.position.set(0, h / 2 + 0.6, back + 0.24);
    return [
      block(w, h, 0.08, slats, 0, 0, back + 0.04, 0.005), ribs(w - 0.06, h - 0.02, slats, 0, 0.01, back + 0.1, 0.2), wash,
      flat(r + 0.1, glow("#ffe2b0", 1.5), back + 0.27, -0.06), flat(r, mirror(), back + 0.285),
      block(w, 0.55, deep, grey, 0, 2.1, back + deep / 2, 0.02), block(w + 0, 0.06, deep + 0.04, gloss("#8d9195", 0.1), 0, 2.65, back + deep / 2 + 0.02, 0.01), block(w - 0.08, 0.46, 0.05, grey, 0, 2.14, back + deep, 0.01),
      (() => { const m = block(w - 0.2, 0.03, 0.05, glow(), 0, 2.07, back + 0.25, 0.005); m.castShadow = false; return m; })(), underglow(w + 0.6, 2.4, undefined, 0.5),
      ...flowers(-w / 2 + 0.55, 2.71, back + 0.85, 1.05), ...[0, 1, 2].map((i) => block(0.13, 0.28 + i * 0.07, 0.13, [gold(), gloss("#141414"), gold()][i], 0.95 + i * 0.22, 2.71, back + 0.8, 0.02)),
      // Velvet stool
      slab(flutes(oval(1.25, 1.25), 0.2), 1.3, velvet(NAVY), { y: 0.12, z: d / 2 - 0.72, bevel: 0 }), slab(oval(1.3, 1.3), 0.3, velvet(NAVY), { y: 1.35, z: d / 2 - 0.72, bevel: 0.13 }), slab(oval(1.25, 1.25), 0.12, gold(), { z: d / 2 - 0.72, bevel: 0.01 }),
    ];
  },
  basin: (w, d, h) => {
    const stone = marble("Grey");
    const white = gloss("#f7f7f5", 0.08);
    const black = darkMetal();
    const back = -d / 2;
    const curve = (): P[] => [[-w / 2, back], [w / 2, back], ...Array.from({ length: 33 }, (_, i): P => { const t = (i / 32) * Math.PI; return [(w / 2) * power(Math.cos(t), 3.2), back + 0.5 + (d - 0.5) * power(Math.sin(t), 3.2)]; })];
    const lit = (y: number) => { const inset = curve().map(([a, b]): P => [a * 0.93, back + (b - back) * 0.92]); const m = slab(inset, 0.05, glow(), { y, bevel: 0 }); m.castShadow = false; return m; };
    const ringLight = solid(new THREE.RingGeometry(1.42, 1.54, 72), glow("#ffe2b0", 1.6), 0, 5.05, back + 0.12);
    ringLight.castShadow = false;
    const shine = halo(4.2, 4.2, "out", "#ffcf8e", 0.55);
    shine.position.set(0, 5.05, back + 0.02);
    const glass = solid(new THREE.CylinderGeometry(1.43, 1.43, 0.08, 72).rotateX(Math.PI / 2), mirror(), 0, h - 1.55, back + 0.09);
    const bowlZ = back + 1.05;
    return [
      slab(curve(), 0.4, stone, { y: 2.35, bevel: 0.03 }), lit(2.29), slab(curve(), 0.3, stone, { y: 0.35, bevel: 0.03 }), lit(0.29), block(w - 0.7, 0.35, d - 0.6, plain("#2b2c2e"), 0, 0, -0.2),
      ...[-1, 1].map((s) => block(0.25, 1.7, d - 0.75, white, s * (w / 2 - 0.2), 0.65, back + (d - 0.75) / 2, 0.02)), block(w - 0.4, 1.7, 0.1, white, 0, 0.65, back + 0.06),
      turned([[0.02, 0.06], [0.45, 0], [0.62, 0.18], [0.68, 0.4], [0.64, 0.41], [0.56, 0.2], [0.3, 0.1], [0.01, 0.09]], white, 0, 2.75, bowlZ),
      rod(0.06, 0.85, black, "y", -0.85, 3.17, back + 0.55), block(0.55, 0.07, 0.1, black, -0.62, 3.5, back + 0.6, 0.02), glass, ringLight, shine, underglow(w + 1, d + 1.2),
      ...sprig(w / 2 - 0.45, 2.75, back + 0.55, 1.3, 4), ...[0, 1].map((i) => solid(new THREE.CapsuleGeometry(0.2, 0.6, 6, 16).rotateX(Math.PI / 2), cloth("#f3f1ec"), -0.4 + i * 0.44, 0.86, back + 0.75)),
    ];
  },
  toilet: (w, d, h) => {
    const white = gloss("#f8f8f6", 0.07);
    const back = -d / 2;
    const body = slab(oval(w - 0.25, d - 0.35, 2.7), 1.2, white, { z: 0.12, bevel: 0.1 });
    const p = body.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.76 + 0.24 * THREE.MathUtils.smoothstep(p.getY(i), 0.1, 1.1); p.setX(i, p.getX(i) * k); p.setZ(i, back + (p.getZ(i) - back) * (0.82 + 0.18 * ((k - 0.76) / 0.24))); }
    return [body, slab(oval(w - 0.05, d - 0.68, 2.4), 0.1, white, { y: 1.22, z: 0.33, bevel: 0.04 }), slab(oval(w - 0.06, d - 0.7, 2.4), 0.1, white, { y: 1.34, z: 0.33, bevel: 0.045 }), block(w - 0.05, h - 1.2, 0.62, white, 0, 1.12, back + 0.32, 0.1), block(w, 0.12, 0.68, white, 0, h - 0.13, back + 0.34, 0.05), solid(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 32), steel(), 0, h, back + 0.34)];
  },
  shower: (w, d, h) => {
    const stone = marble("Grey");
    const black = darkMetal();
    const glass = new THREE.MeshStandardMaterial({ color: "#dfeaee", roughness: 0.02, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const [l, b] = [-w / 2, -d / 2];
    const r = w - 0.12;
    // A quarter circle, rounded at the front right corner
    const arc = (size: number): P[] => Array.from({ length: 41 }, (_, i): P => { const t = (i / 40) * (Math.PI / 2); return [l + 0.04 + size * power(Math.cos(t), 3), b + 0.04 + size * power(Math.sin(t), 3)]; });
    const rail = (y: number, tall: number) => slab([...arc(r), ...arc(r - 0.09).reverse()], tall, black, { y, bevel: 0 });
    const pane = slab([...arc(r - 0.035), ...arc(r - 0.05).reverse()], h - 0.4, glass, { y: 0.25, bevel: 0 });
    pane.castShadow = false;
    const niche = halo(1.1, 0.8, "out", "#ffcf8e", 0.7);
    niche.position.set(0.1, 4.35, b + 0.13);
    const post = (at: P) => block(0.08, h - 0.2, 0.08, black, at[0], 0.18, at[1], 0.01);
    return [
      slab([[l, b], [l + r + 0.06, b], ...arc(r + 0.06), [l, b + r + 0.06]], 0.18, gloss("#f3f3f1", 0.2), { bevel: 0.03 }), slab([[l + 0.1, b + 0.1], ...arc(r - 0.16)], 0.02, stone, { y: 0.175, bevel: 0 }),
      block(w, h, 0.1, stone, 0, 0, b + 0.05, 0.005), block(0.1, h, d, stone, l + 0.05, 0, 0, 0.005), rail(0.17, 0.09), rail(h - 0.12, 0.12), pane, post(arc(r)[0]), post(arc(r)[40]),
      ...[0.46, 0.54].map((t) => { const at = arc(r + 0.05)[Math.round(t * 40)]; return rod(0.03, 1.1, black, "y", at[0], 3.6, at[1]); }),
      // Rain head, control and lit shelf
      rod(0.035, 1.05, black, "z", -0.1, h - 0.75, b + 0.6), slab(oval(0.9, 0.9, 8), 0.05, black, { x: -0.1, y: h - 0.85, z: b + 1.1, bevel: 0.01 }), block(0.2, 0.5, 0.1, black, -0.95, 3.6, b + 0.14, 0.02),
      block(1.1, 0.05, 0.4, stone, 0.1, 3.95, b + 0.28, 0.01), niche, ...[0, 1].map((i) => turned([[0.02, 0], [0.09, 0.01], [0.09, 0.3], [0.03, 0.38], [0.03, 0.48]], gloss("#1a1a1b", 0.15), -0.15 + i * 0.25, 4, b + 0.28)), ...sprig(0.48, 4, b + 0.28, 0.7, 9),
    ];
  },
  bed: (w, d, h) => {
    const frame = velvet(NAVY);
    const sheet = cloth("#f3efe8");
    const duvet = (a: number, b: number, c: number): [number, number, number] => {
      const round = 1 - 0.5 * Math.pow(Math.max(Math.abs(a), Math.abs(c)), 14);
      const top = b > 0 ? 1 : 0;
      return [a * (1 + 0.012 * wave(c * 2, b)), b * round + top * 0.1 * wave(a * 1.5, c * 1.7), c * (1 + 0.008 * wave(a * 3, b))];
    };
    const quilt = (a: number, b: number, c: number): [number, number, number] => {
      const [x, y, z] = duvet(a, b, c);
      return [x, y + (b > 0 ? 0.05 * (Math.abs(Math.sin((a + c) * 13)) * Math.abs(Math.sin((a - c) * 13))) : 0), z];
    };
    const inside = w - 0.42;
    const across = 8;
    const along = 9;
    return [
      block(w - 0.5, 0.2, d - 0.6, gold(), 0, 0, 0), block(w - 0.2, 1.1, d - 0.3, frame, 0, 0.18, 0, 0.1),
      // Channels: headboard, both sides and the foot
      block(w, h - 0.2, 0.2, frame, 0, 0.2, -d / 2 + 0.1, 0.09), ...Array.from({ length: across }, (_, i) => pad(w / across - 0.01, h - 0.2, 0.34, frame, { x: (i - (across - 1) / 2) * (w / across), y: 0.2, z: -d / 2 + 0.24, round: 0.16 })),
      ...Array.from({ length: across }, (_, i) => pad(w / across - 0.01, 1.14, 0.3, frame, { x: (i - (across - 1) / 2) * (w / across), y: 0.18, z: d / 2 - 0.15, round: 0.14 })),
      ...[-1, 1].flatMap((s) => Array.from({ length: along }, (_, i) => pad(0.26, 1.14, (d - 0.5) / along - 0.01, frame, { x: s * (w / 2 - 0.13), y: 0.18, z: -d / 2 + 0.4 + ((d - 0.6) / along) * (i + 0.5), round: 0.125 }))),
      block(inside, 0.95, d - 0.7, sheet, 0, 1, 0.05, 0.22), soft(inside + 0.1, 0.8, d * 0.62, cloth("#ece6db"), duvet, 0, 1.26, d * 0.13), soft(inside + 0.24, 0.82, d * 0.34, velvet(NAVY), quilt, 0, 1.37, d * 0.2),
      soft(inside * 0.4, 0.84, d * 0.45, cloth("#a3a6ab"), duvet, -w * 0.27, 1.46, d * 0.18),
      ...[-1, 1].flatMap((s) => [
        soft(w * 0.45, 0.65, 1.5, sheet, pillow, s * w * 0.22, 1.72, -d / 2 + 1.3).rotateX(0.42), soft(w * 0.38, 0.55, 1.25, velvet(NAVY), pillow, s * w * 0.2, 1.98, -d / 2 + 1.7).rotateX(0.75),
      ]),
      soft(1.5, 0.5, 0.95, cloth("#d8d2c8"), pillow, 0, 1.95, -d / 2 + 2.25).rotateX(0.8),
    ];
  },
  desk: (w, d, h) => {
    const white = new THREE.MeshStandardMaterial({ color: "#e9e8e4", roughness: 0.45 });
    const metal = steel();
    return [
      slab(oval(w, d, 12, 160), 0.1, oak(), { y: h - 0.1, bevel: 0.03 }),
      ...[-1, 1].flatMap((s) => [
        block(0.24, 0.1, d - 0.2, white, s * (w / 2 - 0.45), 0, 0, 0.04), block(0.28, 1.35, 0.2, white, s * (w / 2 - 0.45), 0.08, -0.1, 0.03),
        block(0.2, h - 0.2, 0.13, white, s * (w / 2 - 0.45), 0.1, -0.1, 0.02),
      ]),
      block(w - 0.9, 0.12, 0.16, white, 0, h - 0.23, -0.1),
      block(0.38, 0.05, 0.12, blackGlass(), w / 2 - 0.65, h - 0.15, d / 2 - 0.08, 0.015),
      // Screen, keyboard and mouse
      block(0.75, 0.025, 0.55, metal, 0, h, -0.5, 0.01), block(0.16, 0.8, 0.05, metal, 0, h, -0.66, 0.02),
      block(2.35, 1.35, 0.06, metal, 0, h + 0.4, -0.58, 0.02), face(2.31, 1.31, screen("desktop"), 0, h + 0.42, -0.546),
      block(1.35, 0.035, 0.42, plain("#efeeea"), -0.1, h, 0.35, 0.015), ...[0, 1, 2, 3].map((i) => block(1.27, 0.018, 0.08, plain("#cfcec9"), -0.1, h + 0.026, 0.21 + i * 0.093, 0.006)),
      pad(0.2, 0.1, 0.34, plain("#efeeea"), { x: 0.85, y: h, z: 0.35, round: 0.05 }),
    ];
  },
  bookcase: (w, d, h) => {
    const grey = gloss("#5f6366", 0.25);
    const stone = marble("White");
    const back = -d / 2;
    const shelves = [1.9, 3.05, 4.2, 5.35];
    const lit = (y: number) => { const m = block(w - 0.3, 0.03, 0.04, glow(), 0, y, back + 0.12, 0.005); m.castShadow = false; return m; };
    return [
      block(w, h, 0.06, stone, 0, 0, back + 0.03, 0.005), ...[-1, 1].map((s) => block(0.1, h, d, grey, s * (w / 2 - 0.05), 0, 0, 0.01)), block(w, 0.12, d, grey, 0, h - 0.12, 0, 0.01), block(w - 0.2, 0.2, d - 0.2, plain("#26282a")),
      ...shelves.map((y) => block(w - 0.2, 0.08, d - 0.04, grey, 0, y, 0, 0.01)), ...shelves.slice(1).map((y) => lit(y - 0.03)), lit(h - 0.15),
      ...shelves.map((y, i) => { const wash = halo(w - 0.2, 1.05, "up", "#ffcf8e", 0.45); wash.rotation.z = Math.PI; wash.position.set(0, y + (i === 3 ? 0.72 : 0.56), back + 0.07); return wash; }),
      ...[-1, 1].map((s) => block(w / 2 - 0.13, 1.68, 0.06, grey, s * (w / 4 - 0.05), 0.2, d / 2 - 0.05, 0.01)),
      ...books(-1.3, 1.98, 9, 0.95, 0, 0.6, 0), ...books(0.3, 3.13, 9, 0.95, 0, 0.6, 2), ...books(-1.25, 4.28, 6, 0.95, 0, 0.6, 4),
      turned([[0.02, 0], [0.2, 0.02], [0.28, 0.25], [0.14, 0.5], [0.09, 0.6], [0.13, 0.68]], gold(), 0.75, 1.98, 0), ...sprig(-0.7, 3.13, 0, 1.3, 7), ...flowers(0.6, 4.28, 0, 1), ...sprig(0, 5.43, 0, 1.5, 11),
    ];
  },
  fridge: (w, d, h) => {
    const metal = new THREE.MeshStandardMaterial({ color: "#a9adb0", metalness: 1, roughness: 0.27 });
    const [upper, lower] = [metal, metal];
    const front = d / 2 - 0.09;
    const split = h * 0.42;
    const half = w / 2;
    return [
      block(w, h - 0.08, d - 0.2, plain("#55585a"), 0, 0.08, -0.1, 0.02), block(w - 0.12, 0.1, d - 0.5, darkMetal(), 0, 0, -0.1),
      ...[-1, 1].flatMap((s) => [
        block(half - 0.02, h - split - 0.07, 0.18, upper, s * (half / 2), split + 0.06, front, 0.02),
        block(half - 0.02, split - 0.2, 0.18, lower, s * (half / 2), 0.12, front, 0.02),
      ]),
      // The dark gap between the doors is the hand grip
      block(w - 0.03, 0.14, 0.1, darkMetal(), 0, split - 0.08, front - 0.05, 0.01),
      block(0.92, 1.62, 0.02, blackGlass(), half / 2, 3.45, d / 2 + 0.004, 0.008), face(0.86, 1.56, screen("fridge"), half / 2, 3.48, d / 2 + 0.016),
    ];
  },
  stove: (w, d, h) => {
    const metal = steel();
    const glass = blackGlass();
    const mark = new THREE.MeshStandardMaterial({ color: "#8b8f92", roughness: 0.4 });
    const front = d / 2 - 0.13;
    const zone = (x: number, z: number, r: number) => [
      solid(new THREE.RingGeometry(r - 0.012, r, 48).rotateX(-Math.PI / 2), mark, x * w, h + 0.003, z * d),
      ...[0, 1].map((t) => { const bar = solid(new THREE.PlaneGeometry(0.14, 0.012).rotateX(-Math.PI / 2), mark, x * w, h + 0.003, z * d); bar.rotation.y = (t * Math.PI) / 2; return bar; }),
    ];
    return [
      block(w, h - 0.05, d - 0.2, metal, 0, 0, -0.1), block(w, 0.05, d - 0.03, glass, 0, h - 0.05, -0.015, 0.015),
      ...zone(-0.26, -0.22, 0.31), ...zone(0.26, -0.22, 0.25), ...zone(-0.26, 0.2, 0.25), ...zone(0.26, 0.2, 0.36),
      block(w - 0.02, 0.36, 0.2, glass, 0, h - 0.42, front + 0.02, 0.02), face(1.9, 0.24, screen("oven"), 0, h - 0.36, d / 2 - 0.006),
      block(w - 0.03, 1.72, 0.14, glass, 0, 0.8, front, 0.02), block(w - 0.03, 0.6, 0.14, metal, 0, 0.14, front, 0.02),
      block(w - 0.5, 0.05, 0.06, metal, 0, 2.32, d / 2 + 0.02, 0.02), ...[-1, 1].map((s) => block(0.05, 0.05, 0.1, metal, s * (w / 2 - 0.35), 2.32, d / 2 - 0.03, 0.01)),
      block(w - 0.2, 0.14, d - 0.5, darkMetal(), 0, 0, -0.1),
    ];
  },
  dishwasher: (w, d, h) => {
    const metal = steel();
    return [
      block(w - 0.1, 0.3, d - 0.4, darkMetal(), 0, 0, -0.1), block(w, h - 0.42, d - 0.16, plain("#606467"), 0, 0.3, -0.08, 0.01),
      block(w, 0.12, d, scanned("tile", { until: "#e4e2dd", roughness: 0.35 }), 0, h - 0.12, 0, 0.03),
      block(w - 0.02, h - 0.78, 0.15, metal, 0, 0.32, d / 2 - 0.095, 0.02), block(w - 0.02, 0.17, 0.15, metal, 0, h - 0.32, d / 2 - 0.095, 0.02),
      block(w - 0.06, 0.16, 0.06, darkMetal(), 0, h - 0.47, d / 2 - 0.13, 0.01),
      face(0.42, 0.09, screen("dish"), w / 2 - 0.35, h - 0.28, d / 2 - 0.018),
    ];
  },
  laundry: (w, d, h) => {
    const body = new THREE.MeshStandardMaterial({ color: "#3b3f43", metalness: 0.55, roughness: 0.38 });
    const chrome = steel();
    const front = d / 2 - 0.12;
    const y = h * 0.48;
    const ring = (r: number, tube: number, material: THREE.Material, z: number) => solid(new THREE.TorusGeometry(r, tube, 20, 72), material, 0, y, z);
    const bowl = new THREE.MeshStandardMaterial({ color: "#15181a", roughness: 0.05 });
    return [
      block(w - 0.2, 0.1, d - 0.4, darkMetal(), 0, 0, -0.1), block(w, h - 0.08, d - 0.12, body, 0, 0.08, -0.06, 0.06),
      block(w - 0.12, 0.42, 0.03, blackGlass(), 0, h - 0.58, front, 0.01), face(1.7, 0.32, screen("laundry"), 0, h - 0.53, front + 0.017),
      solid(new THREE.CylinderGeometry(0.88, 0.9, 0.06, 72).rotateX(Math.PI / 2), blackGlass(), 0, y, front + 0.02),
      ring(0.84, 0.045, chrome, front + 0.05),
      solid(new THREE.SphereGeometry(0.72, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.09), bowl, 0, y, front + 0.05),
      ring(0.7, 0.012, plain("#6f7478"), front + 0.055),
      block(0.05, 0.42, 0.06, chrome, -0.79, y - 0.21, front + 0.08, 0.02),
      block(w - 0.3, 0.012, 0.012, darkMetal(), 0, 0.5, front + 0.002, 0.004),
    ];
  },
  purifier: (w, _d, h) => {
    const white = new THREE.MeshStandardMaterial({ color: "#f1efea", roughness: 0.5 });
    const top = solid(new THREE.RingGeometry(w * 0.2, w * 0.22, 48).rotateX(-Math.PI / 2), glow("#8fd8c4", 1.3), 0, h + 0.004, 0);
    top.castShadow = false;
    return [
      slab(oval(w * 0.9, w * 0.9), 0.1, darkMetal(), { bevel: 0.02 }),
      slab(flutes(oval(w * 0.93, w * 0.93), 0.05), h * 0.62, cloth("#b9b6ae"), { y: 0.08, bevel: 0 }),
      slab(oval(w, w), h * 0.38 - 0.1, white, { y: h * 0.62 + 0.09, bevel: 0.05 }),
      slab(oval(w * 0.72, w * 0.72), 0.02, darkMetal(), { y: h - 0.018, bevel: 0 }), top,
    ];
  },
  vacuum: (w, d) => {
    const white = new THREE.MeshStandardMaterial({ color: "#f1efea", roughness: 0.4 });
    const dark = gloss("#232629");
    const z = d / 2 - 0.58;
    const lamp = face(0.3, 0.02, glow("#8fd8c4", 1.4), 0, 1.15, -d / 2 + 1.004);
    return [
      // Dock that empties and washes the robot
      slab(oval(w, 1, 7), 0.95, white, { y: 0.55, z: -d / 2 + 0.5, bevel: 0.06 }), block(w - 0.1, 0.5, 0.5, dark, 0, 0.06, -d / 2 + 0.27, 0.04),
      ...[-1, 1].map((s) => block(0.09, 0.6, 0.95, white, s * (w / 2 - 0.045), 0, -d / 2 + 0.5, 0.03)), block(w, 0.07, 1.25, dark, 0, 0, -d / 2 + 0.64, 0.02),
      slab(oval(w - 0.12, 0.88, 7), 0.02, dark, { y: 1.495, z: -d / 2 + 0.5, bevel: 0 }), lamp,
      slab(oval(1.14, 1.14), 0.25, white, { y: 0.075, z, bevel: 0.05 }), slab(oval(0.32, 0.32), 0.07, dark, { y: 0.32, z: z - 0.12, bevel: 0.02 }),
      solid(new THREE.RingGeometry(0.47, 0.48, 64).rotateX(-Math.PI / 2), dark, 0, 0.327, z),
    ];
  },
};

export const buildFurniture = (kind: Kind) => {
  const { w, d, h, hangs = 0 } = FURNITURE[kind];
  const piece = new THREE.Group().add(...BUILT[kind](w, d, h));
  piece.position.y = hangs;
  return new THREE.Group().add(piece);
};
