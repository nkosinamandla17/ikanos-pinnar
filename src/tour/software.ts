import * as THREE from "three";

/**
 * Draws a house with the processor alone, for browsers where 3D graphics are switched off or blocked.
 * It draws the same model with sun, shadows and textures. It leaves out fine bumps and true reflections.
 *
 * First it finds the nearest triangle for each point of the picture, then it lights each point once.
 */

interface Lamp { sun: THREE.DirectionalLight; sky: THREE.HemisphereLight; reach: number; shade: number; onGround: boolean }

/* ---------- Colours and textures ---------- */

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const STEPS = 2047;
const SCREEN = Uint8ClampedArray.from({ length: STEPS + 1 }, (_, i) => { const v = i / STEPS; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
/** Bright light eases towards white instead of stopping dead */
const tone = (v: number) => SCREEN[(STEPS * (v < 0.76 ? v : 1 - 0.0576 / (v - 0.52))) | 0];

interface Texels { size: number; levels: Float32Array[] }
const texels = new WeakMap<object, Texels>();
/** A picture as numbers, at full size and at ever smaller sizes, so distant tiles don't flicker */
const read = (texture: THREE.Texture): Texels | null => {
  const image = texture.image as CanvasImageSource & { width: number } | undefined;
  if (!image?.width) return null;
  const known = texels.get(image);
  if (known) return known;
  const size = 256;
  const c = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d", { willReadFrequently: true })!;
  c.drawImage(image, 0, 0, size, size);
  const { data } = c.getImageData(0, 0, size, size);
  const colour = texture.colorSpace === THREE.SRGBColorSpace;
  const levels = [Float32Array.from(data, (v, i) => (i % 4 === 3 || !colour ? v / 255 : LINEAR[v]))];
  for (let n = size / 2; n >= 1; n /= 2) {
    const [from, to] = [levels[levels.length - 1], new Float32Array(n * n * 4)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) {
      const i = (y * 2 * n * 2 + x * 2) * 4 + k;
      to[(y * n + x) * 4 + k] = (from[i] + from[i + 4] + from[i + n * 8] + from[i + n * 8 + 4]) / 4;
    }
    levels.push(to);
  }
  const made = { size, levels };
  texels.set(image, made);
  return made;
};

/* ---------- The model as triangles ---------- */

interface Skin {
  r: number; g: number; b: number; er: number; eg: number; eb: number;
  map: Texels | null; glowMap: Texels | null; cut: Texels | null; repeat: number;
  lit: boolean; metal: number; rough: number; opacity: number; clear: boolean; add: boolean; ground: boolean;
}
const skin = (m: THREE.Material): Skin => {
  const s = m as THREE.MeshStandardMaterial;
  const glows = s.emissiveIntensity ?? 0;
  return {
    r: s.color.r, g: s.color.g, b: s.color.b, er: (s.emissive?.r ?? 0) * glows, eg: (s.emissive?.g ?? 0) * glows, eb: (s.emissive?.b ?? 0) * glows,
    map: s.map ? read(s.map) : null, glowMap: s.emissiveMap ? read(s.emissiveMap) : null, cut: s.alphaMap ? read(s.alphaMap) : null, repeat: s.map?.repeat.x ?? 1,
    lit: !(m instanceof THREE.MeshBasicMaterial), metal: s.metalness ?? 0, rough: s.roughness ?? 1, opacity: s.opacity, clear: s.transparent, add: s.blending === THREE.AdditiveBlending, ground: m instanceof THREE.ShadowMaterial,
  };
};

/** Numbers kept for each corner: place, direction it faces, spot on the texture, colour */
const CORNER = 11;
const collect = (scene: THREE.Scene) => {
  const skins: Skin[] = [];
  const parts: { mesh: THREE.Mesh; skin: number; from: number; to: number }[] = [];
  let count = 0;
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { index, attributes, groups } = o.geometry as THREE.BufferGeometry;
    const total = index ? index.count : attributes.position.count;
    const list = [o.material].flat() as THREE.Material[];
    for (const g of Array.isArray(o.material) && groups.length ? groups : [{ start: 0, count: total, materialIndex: 0 }]) {
      const made = skin(list[g.materialIndex ?? 0]);
      if (made.ground) continue;
      const to = Math.min(total, g.start + g.count);
      parts.push({ mesh: o, skin: skins.push(made) - 1, from: g.start, to });
      count += Math.floor((to - g.start) / 3);
    }
  });
  const corners = new Float32Array(count * 3 * CORNER);
  const skinOf = new Uint16Array(count);
  const casts = new Uint8Array(count);
  const [v, turn] = [new THREE.Vector3(), new THREE.Matrix3()];
  let at = 0;
  let tri = 0;
  for (const { mesh, skin: id, from, to } of parts) {
    const { index, attributes: { position, normal, uv, color } } = mesh.geometry as THREE.BufferGeometry;
    turn.getNormalMatrix(mesh.matrixWorld);
    for (let i = from; i + 2 < to; i += 3) {
      skinOf[tri] = id;
      casts[tri++] = mesh.castShadow ? 1 : 0;
      for (let k = 0; k < 3; k++) {
        const j = index ? index.getX(i + k) : i + k;
        v.fromBufferAttribute(position, j).applyMatrix4(mesh.matrixWorld);
        corners[at] = v.x; corners[at + 1] = v.y; corners[at + 2] = v.z;
        if (normal) v.fromBufferAttribute(normal, j).applyMatrix3(turn).normalize(); else v.set(0, 1, 0);
        corners[at + 3] = v.x; corners[at + 4] = v.y; corners[at + 5] = v.z;
        if (uv) { corners[at + 6] = uv.getX(j); corners[at + 7] = uv.getY(j); }
        for (let n = 0; n < 3; n++) corners[at + 8 + n] = color ? color.getComponent(j, n) : 1;
        at += CORNER;
      }
    }
  }
  return { skins, corners, skinOf, casts, count };
};

/**
 * Goes through a triangle row by row. Tells each row's first point, how many points it has, and the shares of the first two corners there,
 * with how much those change from point to point. Only visiting what lies inside matters: most triangles are long and thin, or tiny.
 */
type Row = (i: number, n: number, a: number, da: number, b: number, db: number) => void;
const fill = (w: number, h: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, visit: Row) => {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
  const x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
  const y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  if (x0 > x1) return;
  const [da, db] = [(by - cy) / area, (cy - ay) / area];
  const dc = -da - db;
  const px = x0 + 0.5;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const a = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
    const b = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
    const c = 1 - a - b;
    // Where along the row all three shares are above nothing
    let [low, high] = [0, x1 - x0];
    if (da > 0) low = Math.max(low, -a / da); else if (da < 0) high = Math.min(high, -a / da); else if (a < 0) continue;
    if (db > 0) low = Math.max(low, -b / db); else if (db < 0) high = Math.min(high, -b / db); else if (b < 0) continue;
    if (dc > 0) low = Math.max(low, -c / dc); else if (dc < 0) high = Math.min(high, -c / dc); else if (c < 0) continue;
    const first = Math.ceil(low - 1e-6);
    const n = Math.floor(high + 1e-6) - first + 1;
    if (n > 0) visit(y * w + x0 + first, n, a + first * da, da, b + first * db, db);
  }
};

/** Cuts off what lies behind the viewer, such as the lawn they stand on */
const inFront = (C: Float32Array, skinOf: ArrayLike<number>, count: number, far: (x: number, y: number, z: number) => number, least: number) => {
  const deep = Float32Array.from({ length: count * 3 }, (_, i) => far(C[i * CORNER], C[i * CORNER + 1], C[i * CORNER + 2]));
  if (deep.every((d) => d >= least)) return { C, skinOf, count };
  const corners: number[] = [], skins: number[] = [];
  for (let t = 0; t < count; t++) {
    const kept: number[][] = [];
    for (let n = 0; n < 3; n++) {
      const [i, j] = [t * 3 + n, t * 3 + ((n + 1) % 3)];
      const [p, q] = [i, j].map((k) => C.subarray(k * CORNER, (k + 1) * CORNER));
      if (deep[i] >= least) kept.push([...p]);
      if (deep[i] >= least !== deep[j] >= least) { const k = (least - deep[i]) / (deep[j] - deep[i]); kept.push(Array.from(p, (v, m) => v + (q[m] - v) * k)); }
    }
    for (let n = 2; n < kept.length; n++) { for (const v of [kept[0], kept[n - 1], kept[n]]) for (const x of v) corners.push(x); skins.push(skinOf[t]); }
  }
  return { C: Float32Array.from(corners), skinOf: skins, count: skins.length };
};

/** `rough` is for while the house is moving: its shadows are coarser */
export const drawWithoutGraphics = (scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, { sun, sky, reach, shade, onGround }: Lamp, rough = false) => {
  const MAP = rough ? 512 : 1024;
  scene.updateMatrixWorld();
  const all = collect(scene);
  const { skins, casts } = all;

  /* The sun's view: how far its light gets before it hits something */
  const aim = sun.target.position;
  const L = sun.position.clone().sub(aim).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(L).normalize();
  const up = L.clone().cross(right);
  const span = sun.shadow.camera.right;
  const scale = MAP / 2 / span;
  const near = new Float32Array(MAP * MAP).fill(-1e9);
  const [midX, midY] = [MAP / 2 - aim.dot(right) * scale, MAP / 2 - aim.dot(up) * scale];
  const sx = (x: number, y: number, z: number) => (x * right.x + y * right.y + z * right.z) * scale + midX;
  const sy = (x: number, y: number, z: number) => (x * up.x + y * up.y + z * up.z) * scale + midY;
  const sz = (x: number, y: number, z: number) => x * L.x + y * L.y + z * L.z;
  for (let t = 0; t < all.count; t++) {
    if (!casts[t]) continue;
    const C = all.corners;
    const [p, q, r] = [t * 3 * CORNER, (t * 3 + 1) * CORNER, (t * 3 + 2) * CORNER];
    const [d0, d1, d2] = [sz(C[p], C[p + 1], C[p + 2]), sz(C[q], C[q + 1], C[q + 2]), sz(C[r], C[r + 1], C[r + 2])];
    const cut = skins[all.skinOf[t]].cut?.levels[0];
    fill(MAP, MAP, sx(C[p], C[p + 1], C[p + 2]), sy(C[p], C[p + 1], C[p + 2]), sx(C[q], C[q + 1], C[q + 2]), sy(C[q], C[q + 1], C[q + 2]), sx(C[r], C[r + 1], C[r + 2]), sy(C[r], C[r + 1], C[r + 2]), (i, n, a, da, b, db) => {
      for (const end = i + n; i < end; i++, a += da, b += db) {
        const c = 1 - a - b;
        const d = a * d0 + b * d1 + c * d2;
        if (d <= near[i]) continue;
        if (cut) {
          const u = a * C[p + 6] + b * C[q + 6] + c * C[r + 6];
          const v = a * C[p + 7] + b * C[q + 7] + c * C[r + 7];
          if (cut[(Math.min(255, (v * 256) | 0) * 256 + Math.min(255, (u * 256) | 0)) * 4 + 1] < 0.4) continue;
        }
        near[i] = d;
      }
    });
  }
  const blur = Math.max(1, (sun.shadow.radius / 2.5) * (MAP / 1024));
  const [ring, spots] = rough ? [1, 9] : [2, 25];
  /** How much sun reaches a place, from 0 to 1. Asking around the spot softens the edge. */
  const sunAt = (x: number, y: number, z: number) => {
    const px = sx(x, y, z);
    const py = sy(x, y, z);
    const d = sz(x, y, z) + (rough ? 0.4 : 0.22);
    let open = 0;
    for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
      const mx = (px + i * blur) | 0;
      const my = (py + j * blur) | 0;
      if (mx < 0 || my < 0 || mx >= MAP || my >= MAP || near[my * MAP + mx] <= d) open++;
    }
    return open / spots;
  };

  /* The camera's view: which triangle is nearest at each point */
  const depth = new Float32Array(w * h);
  const owner = new Int32Array(w * h).fill(-1);
  const M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  const { C, skinOf, count } = inFront(all.corners, all.skinOf, all.count, (x, y, z) => M[3] * x + M[7] * y + M[11] * z + M[15], camera.near);
  const S = new Float32Array(count * 9); // for each corner: across, down, and one over the distance
  for (let i = 0; i < count * 3; i++) {
    const [x, y, z] = [C[i * CORNER], C[i * CORNER + 1], C[i * CORNER + 2]];
    const far = 1 / (M[3] * x + M[7] * y + M[11] * z + M[15]);
    S[i * 3] = ((M[0] * x + M[4] * y + M[8] * z + M[12]) * far * 0.5 + 0.5) * w;
    S[i * 3 + 1] = (0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) * far * 0.5) * h;
    S[i * 3 + 2] = far;
  }
  const cover = (t: number, visit: Row) => fill(w, h, S[t * 9], S[t * 9 + 1], S[t * 9 + 3], S[t * 9 + 4], S[t * 9 + 6], S[t * 9 + 7], visit);
  /** Shares of the corners as seen in space, not on the flat picture */
  const at = new Float32Array(CORNER);
  const blend = (t: number, a: number, b: number, c: number, far: number) => {
    const [s, p] = [t * 9, t * 3 * CORNER];
    const [ka, kb, kc] = [(a * S[s + 2]) / far, (b * S[s + 5]) / far, (c * S[s + 8]) / far];
    for (let n = 0; n < CORNER; n++) at[n] = ka * C[p + n] + kb * C[p + CORNER + n] + kc * C[p + 2 * CORNER + n];
  };
  const shares = new Float32Array(w * h * 2);
  const glass: number[] = [];
  for (let t = 0; t < count; t++) {
    const k = skins[skinOf[t]];
    if (k.clear) { glass.push(t); continue; }
    const cut = k.cut?.levels[1];
    const [fa, fb, fc] = [S[t * 9 + 2], S[t * 9 + 5], S[t * 9 + 8]];
    cover(t, (i, n, a, da, b, db) => {
      for (const end = i + n; i < end; i++, a += da, b += db) {
        const c = 1 - a - b;
        const far = a * fa + b * fb + c * fc;
        if (far <= depth[i]) continue;
        if (cut) {
          blend(t, a, b, c, far);
          if (cut[(Math.min(127, (at[7] * 128) | 0) * 128 + Math.min(127, (at[6] * 128) | 0)) * 4 + 1] < 0.4) continue;
        }
        depth[i] = far; owner[i] = t; shares[i * 2] = a; shares[i * 2 + 1] = b;
      }
    });
  }

  /* Light */
  const eye = camera.position;
  const power = sun.intensity / Math.PI;
  const [sr, sg, sb] = [sun.color.r * power, sun.color.g * power, sun.color.b * power];
  const around = scene.environmentIntensity;
  const extra = sky.intensity / Math.PI;
  const [hr, hg, hb] = [0.3 * around + sky.color.r * extra, 0.335 * around + sky.color.g * extra, 0.385 * around + sky.color.b * extra];
  const [gr, gg, gb] = [0.17 * around, 0.175 * around, 0.13 * around];
  const grain = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h; // width of one point, for each foot of distance
  const out = [0, 0, 0, 1];
  const pick = (m: Texels, u: number, v: number, level: number) => {
    const l = Math.min(m.levels.length - 1, Math.max(0, level));
    const n = m.size >> l;
    const [x, y] = [Math.floor((u - Math.floor(u)) * n) % n, Math.floor((1 - (v - Math.floor(v))) * n) % n];
    return [m.levels[l], (y * n + x) * 4] as const;
  };
  const light = (k: Skin, far: number) => {
    const [x, y, z] = [at[0], at[1], at[2]];
    let [r, g, b] = [k.r * at[8], k.g * at[9], k.b * at[10]];
    out[3] = k.opacity;
    if (k.map) {
      const [m, i] = pick(k.map, at[6] * k.repeat, at[7] * k.repeat, k.lit ? Math.round(Math.log2((grain / far) * k.repeat * k.map.size)) : 0);
      r *= m[i]; g *= m[i + 1]; b *= m[i + 2];
      if (k.clear) out[3] *= m[i + 3];
    }
    if (!k.lit) { out[0] = r; out[1] = g; out[2] = b; return; }
    let [nx, ny, nz] = [at[3], at[4], at[5]];
    let [vx, vy, vz] = [eye.x - x, eye.y - y, eye.z - z];
    const [nl, vl] = [1 / (Math.hypot(nx, ny, nz) || 1), 1 / Math.hypot(vx, vy, vz)];
    nx *= nl; ny *= nl; nz *= nl; vx *= vl; vy *= vl; vz *= vl;
    let facing = nx * vx + ny * vy + nz * vz;
    if (facing < 0) { if (!k.cut) { nx = -nx; ny = -ny; nz = -nz; } facing = -facing; }
    const slant = nx * L.x + ny * L.y + nz * L.z;
    const open = slant > 0 ? slant * sunAt(x + nx * 0.25, y + ny * 0.25, z + nz * 0.25) : 0;
    const half = ny * 0.5 + 0.5;
    const near = 0.72 + 0.28 * Math.min(1, Math.max(0, y) / 5); // less light gets in close to the ground
    const [ar, ag, ab] = [(gr + (hr - gr) * half) * near, (gg + (hg - gg) * half) * near, (gb + (hb - gb) * half) * near];
    // Polished things show the sky: glass and metal at a glance, everything else only when seen along its surface
    const ry = 2 * facing * ny - vy;
    const mirror = ry > 0 ? 0.55 + 0.75 * Math.min(1, ry * 2) : 0.28 + 0.27 * Math.max(0, 1 + ry * 5);
    const edge = (1 - facing) ** 5;
    const shine = (1 - k.rough) ** 2 * (0.04 + 0.96 * edge) * (1 - k.metal);
    const flat = 1 - k.metal;
    let [er, eg, eb] = [k.er, k.eg, k.eb];
    if (k.glowMap) { const [m, i] = pick(k.glowMap, at[6], at[7], 1); er *= m[i]; eg *= m[i + 1]; eb *= m[i + 2]; }
    out[0] = r * (flat * (sr * open + ar) + k.metal * mirror * hr * 2.2) + shine * mirror * hr * 2.2 + er;
    out[1] = g * (flat * (sg * open + ag) + k.metal * mirror * hg * 2.2) + shine * mirror * hg * 2.2 + eg;
    out[2] = b * (flat * (sb * open + ab) + k.metal * mirror * hb * 2.2) + shine * mirror * hb * 2.2 + eb;
  };

  const picture = new Float32Array(w * h * 4);
  const [ray, inverse] = [new THREE.Vector3(), new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)];
  for (let i = 0; i < w * h; i++) {
    const t = owner[i];
    if (t >= 0) {
      const [a, b] = [shares[i * 2], shares[i * 2 + 1]];
      blend(t, a, b, 1 - a - b, depth[i]);
      light(skins[skinOf[t]], depth[i]);
      picture[i * 4] = out[0]; picture[i * 4 + 1] = out[1]; picture[i * 4 + 2] = out[2]; picture[i * 4 + 3] = 1;
    } else if (onGround) {
      // Nothing here, so only the shadow on the ground shows, over the photo
      ray.set((((i % w) + 0.5) / w) * 2 - 1, 1 - ((Math.floor(i / w) + 0.5) / h) * 2, 0.5).applyMatrix4(inverse).sub(eye);
      if (ray.y >= 0) continue;
      const far = -eye.y / ray.y;
      const [x, z] = [eye.x + ray.x * far, eye.z + ray.z * far];
      const out = Math.hypot(x, z) / reach;
      if (out < 0.97) { const f = Math.min(1, Math.max(0, (out - 0.6) / 0.37)); picture[i * 4 + 3] = shade * (1 - sunAt(x, 0, z)) * (1 - f * f * (3 - 2 * f)); }
    }
  }
  for (const t of glass) {
    const k = skins[skinOf[t]];
    const [fa, fb, fc] = [S[t * 9 + 2], S[t * 9 + 5], S[t * 9 + 8]];
    cover(t, (i, count, a, da, b, db) => {
      for (const end = i + count; i < end; i++, a += da, b += db) {
        const c = 1 - a - b;
        const far = a * fa + b * fb + c * fc;
        if (far <= depth[i]) continue;
        blend(t, a, b, c, far);
        light(k, far);
        const o = out[3];
        const keep = k.add ? 1 : 1 - o;
        for (let n = 0; n < 3; n++) picture[i * 4 + n] = picture[i * 4 + n] * keep + out[n] * o;
        if (!k.add) picture[i * 4 + 3] += (1 - picture[i * 4 + 3]) * o;
      }
    });
  }

  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const c = canvas.getContext("2d")!;
  const image = c.createImageData(w, h);
  for (let i = 0; i < picture.length; i += 4) {
    for (let n = 0; n < 3; n++) image.data[i + n] = tone(picture[i + n]);
    image.data[i + 3] = picture[i + 3] * 255;
  }
  c.putImageData(image, 0, 0);
  return canvas;
};
