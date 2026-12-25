import * as THREE from "three";
import type { Room } from "@/lib/property";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { CABINETS, FLOORS, WALL_PAINTS, doorAt, hasKitchen, kitchen, windowOf, type Design } from "@/lib/tour";
import { block, darkMetal, glow, gloss, halo, layFeet, marble, picture, plain, rod, scanned, screen, slab, solid, steel } from "./assets";

/** Everything here is in feet, standing on y = 0. */

/* ---------- The room ---------- */

/** Smooth doors without handles: a dark finger groove runs along the edge you open them by */
const doors = (from: number, to: number, h: number, material: THREE.Material, y: number, z: number, wide = 1.7) => {
  const count = Math.max(1, Math.round((to - from) / wide));
  const w = (to - from) / count;
  return Array.from({ length: count }, (_, i) => block(w - 0.025, h, 0.07, material, from + w * (i + 0.5), y, z, 0.012));
};

const buildKitchen = (room: Room, design: Pick<Design, "cabinet">) => {
  const { w: depth, d: length, h } = kitchen(room);
  const group = new THREE.Group();
  const [, color] = CABINETS[design.cabinet];
  const front = design.cabinet === "wood" ? scanned("wood", { until: color, roughness: 0.4 }) : gloss(color, 0.2);
  const dark = darkMetal();
  const stone = design.cabinet === "black" || design.cabinet === "navy" ? marble("Grey") : marble("White");
  const inside = plain("#26282a");
  const body = depth - 0.12;
  const face = body - 0.035;
  const [left, right] = [-length / 2, length / 2];
  const ceiling = room.h - SOFFIT.drop;
  // A tall unit with a built-in oven and microwave stands in the corner when the wall is long enough
  const tall = length >= 6 ? 2.2 : 0;
  const low = right - tall;
  const run = low - left;
  const middle = (left + low) / 2;

  group.add(
    block(length, 0.32, body - 0.3, inside, 0, 0, (body - 0.3) / 2, 0.005), block(run, h - 0.6, body - 0.07, inside, middle, 0.32, (body - 0.07) / 2, 0.005),
    ...doors(left, low, 1.15, front, 0.34, face), ...doors(left, low, 1.0, front, 1.62, face), // drawers in two rows
    block(length, 0.03, 0.05, glow(), 0, 0.27, body - 0.34, 0.005),
  );
  const floorLight = halo(length + 1, 1.8, "out", "#ffcf8e", 0.6);
  floorLight.rotation.x = -Math.PI / 2;
  floorLight.position.set(0, 0.02, body);
  group.add(floorLight);

  // Worktop in four pieces around a black sink
  const [sw, sd, top, back] = [1.6, 1.05, h - 0.14, 0.45];
  const sink = left + Math.min(1.5, run / 2);
  const slabs: [number, number, number, number][] = [[left, sink - sw / 2, 0, depth], [sink + sw / 2, low, 0, depth], [sink - sw / 2, sink + sw / 2, 0, back], [sink - sw / 2, sink + sw / 2, back + sd, depth]];
  slabs.forEach(([a, b, c, d]) => group.add(block(b - a, 0.14, d - c, stone, (a + b) / 2, top, (c + d) / 2, 0.006)));
  const basin = solid(new THREE.BoxGeometry(sw, 0.6, sd), new THREE.MeshStandardMaterial({ color: "#2a2b2c", roughness: 0.4, side: THREE.BackSide }), sink, top - 0.18, back + sd / 2);
  const neck = solid(new THREE.TorusGeometry(0.27, 0.035, 12, 24, Math.PI).rotateY(Math.PI / 2), dark, sink, h + 0.85, 0.49);
  group.add(basin, neck, rod(0.035, 0.85, dark, "y", sink, h + 0.425, 0.22), rod(0.035, 0.15, dark, "y", sink, h + 0.78, 0.76), rod(0.07, 0.06, dark, "y", sink, h + 0.03, 0.22), rod(0.02, 0.3, dark, "x", sink + 0.15, h + 0.2, 0.22));

  // Marble behind the worktop, washed by a strip under the wall cupboards
  group.add(solid(layFeet(new THREE.PlaneGeometry(run, 5 - h)), stone, middle, h + (5 - h) / 2, 0.02));
  const wash = halo(run, 5 - h, "up", "#ffd9a3", 0.55);
  wash.rotation.z = Math.PI;
  wash.position.set(middle, h + (5 - h) / 2, 0.035);
  group.add(wash);
  const uppers = ceiling - 5;
  if (uppers > 1) {
    group.add(block(run, uppers, 0.95, inside, middle, 5, 0.475, 0.005), ...doors(left, low, uppers - 0.03, front, 5.015, 0.98), block(run - 0.1, 0.03, 0.06, glow(), middle, 4.97, 0.5, 0.005));
  }
  if (run > 4.4) {
    const hob = low - 1.35;
    group.add(
      block(1.95, 0.03, 1.55, gloss("#0b0c0d", 0.06), hob, h, 1.02, 0.01),
      ...[[-0.5, 0.8, 0.27], [0.45, 0.75, 0.33], [-0.5, 1.35, 0.2], [0.45, 1.4, 0.2]].map(([x, z, r]) => solid(new THREE.RingGeometry(r - 0.012, r, 48).rotateX(-Math.PI / 2), plain("#8b8f92"), hob + x, h + 0.034, z)),
    );
  }
  if (tall) {
    const x = right - tall / 2;
    const [oven, microwave] = [2.35, 4.35];
    const glass = gloss("#0b0c0d", 0.05);
    const steelBar = steel();
    group.add(
      block(tall, ceiling - 0.32, body - 0.07, inside, x, 0.32, (body - 0.07) / 2, 0.005),
      ...doors(low, right, 1.95, front, 0.34, face, 2.2), ...doors(low, right, ceiling - 5.8, front, 5.78, face, 1.1),
      block(0.03, ceiling - 0.34, body, front, low - 0.015, 0.34, body / 2, 0.005),
      block(tall - 0.03, 1.95, 0.08, glass, x, oven, face, 0.015), block(tall - 0.03, 1.38, 0.08, glass, x, microwave, face, 0.015),
      rod(0.03, tall - 0.5, steelBar, "x", x, oven + 1.5, face + 0.14), ...[-1, 1].map((s) => rod(0.02, 0.12, steelBar, "z", x + s * (tall / 2 - 0.4), oven + 1.5, face + 0.08)),
      rod(0.03, 0.95, steelBar, "y", x + 0.55, microwave + 0.69, face + 0.12),
    );
    const display = solid(new THREE.PlaneGeometry(1.5, 0.19), screen("oven"), x, oven + 1.76, face + 0.042);
    group.add(display);
  }
  // Fixed cupboards beside the window would streak the wall with shadow; corner shading grounds them instead
  group.traverse((o) => { o.castShadow = false; });
  // Turned to stand on the left wall
  group.rotation.y = Math.PI / 2;
  group.position.set(-room.w / 2, 0, -room.d / 2 + length / 2);
  return group;
};

const SOFFIT = { drop: 0.42 };

/** A dropped border with hidden strip lights, downlights and a ring chandelier. Hidden when seen from above. */
const buildCeiling = ({ w, d, h }: Room) => {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#fbfaf7", roughness: 0.9, emissive: "#f4efe8", emissiveIntensity: 0.22 });
  const { drop } = SOFFIT;
  const wide = Math.min(2.2, Math.min(w, d) * 0.17);
  const y = h - drop;
  const [iw, id] = [w - wide * 2, d - wide * 2];
  const light = glow("#ffe2b4", 1.5);
  group.add(
    ...[-1, 1].flatMap((s) => [
      block(w, drop, wide, white, 0, y, s * (d / 2 - wide / 2), 0.01), block(wide, drop, id, white, s * (w / 2 - wide / 2), y, 0, 0.01),
      block(iw, 0.04, 0.05, light, 0, y + 0.1, s * (id / 2 - 0.02), 0.01), block(0.05, 0.04, id, light, s * (iw / 2 - 0.02), y + 0.1, 0, 0.01),
    ]),
  );
  const wash = halo(iw, id, "in", "#ffcf8e", 0.6);
  wash.rotation.x = Math.PI / 2;
  wash.position.y = h - 0.012;
  group.add(wash);
  const lamp = glow("#fff3df", 1.6);
  const rim = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 });
  const spots = (length: number) => { const n = Math.max(2, Math.round(length / 4)); return Array.from({ length: n }, (_, i) => -length / 2 + (length / n) * (i + 0.5)); };
  const downlight = (x: number, z: number) => group.add(
    solid(new THREE.CircleGeometry(0.15, 24).rotateX(Math.PI / 2), lamp, x, y - 0.012, z), solid(new THREE.RingGeometry(0.15, 0.2, 24).rotateX(Math.PI / 2), rim, x, y - 0.011, z),
  );
  for (const s of [-1, 1]) {
    spots(w - 1).forEach((x) => downlight(x, s * (d / 2 - wide / 2 - 0.15)));
    spots(id).forEach((z) => downlight(s * (w / 2 - wide / 2 - 0.15), z));
  }
  // Rings hang only where people can still walk underneath
  if (h >= 8.5 && Math.min(w, d) >= 10) {
    const metal = steel();
    const ring = (r: number, at: number, x: number) => {
      const line: [number, number][] = Array.from({ length: 73 }, (_, i) => [x + Math.cos((i / 72) * Math.PI * 2) * r, Math.sin((i / 72) * Math.PI * 2) * r]);
      const band = solid(new THREE.CylinderGeometry(r, r, 0.14, 72, 1, true), metal, x, at, 0);
      const lit = solid(new THREE.TorusGeometry(r - 0.03, 0.028, 10, 72).rotateX(Math.PI / 2), lamp, x, at - 0.05, 0);
      (band.material as THREE.Material).side = THREE.DoubleSide;
      group.add(band, lit, ...[12, 36, 60].map((i) => rod(0.008, h - at, metal, "y", line[i][0], (h + at) / 2, line[i][1])));
    };
    ring(1.05, h - 1.15, -0.2);
    ring(0.65, h - 1.5, 0.35);
  }
  group.traverse((o) => { o.castShadow = false; });
  return group;
};

/** Raised panel outlines, as on classic plastered walls */
const panels = (from: number, to: number, h: number, material: THREE.Material) => {
  const count = Math.round((to - from) / 4.6);
  if (to - from < 1.6) return [];
  const n = Math.max(1, count);
  const w = (to - from) / n;
  const [y0, y1, t] = [0.95, h - SOFFIT.drop - 0.5, 0.09];
  return Array.from({ length: n }, (_, i) => {
    const x = from + w * (i + 0.5);
    const pw = w - 0.55;
    return [...[y0, y1 - t].map((y) => block(pw, t, 0.045, material, x, y, 0.022, 0.015)), ...[-1, 1].map((s) => block(t, y1 - y0, 0.045, material, x + s * (pw / 2 - t / 2), y0, 0.022, 0.015))];
  }).flat();
};

/** A curtain hanging in even folds */
const curtain = (x: number, w: number, h: number, material: THREE.Material) => {
  const folds = Math.round(w / 0.26);
  const steps = folds * 8;
  const wave = (i: number) => Math.sin((i / 8) * Math.PI * 2) * 0.1;
  const line = Array.from({ length: steps + 1 }, (_, i): [number, number] => [-w / 2 + (w * i) / steps, wave(i)]);
  const cloth = slab([...line.map(([a, b]): [number, number] => [a, b + 0.025]), ...line.reverse().map(([a, b]): [number, number] => [a, b - 0.025])], h, material, { x, y: 0.06, z: 0.32, bevel: 0 });
  cloth.castShadow = false; // its folds would streak the side walls
  return cloth;
};

const buildWindow = (trim: THREE.Material, { x: wx, y: wy, w, h }: ReturnType<typeof windowOf>) => {
  const group = new THREE.Group();
  const deep = 0.42;
  const z = -deep / 2 + 0.02;
  const [y0, y1] = [-h / 2, h / 2];
  group.add(
    block(w, 0.16, deep, trim, 0, y0, z, 0.01), block(w, 0.16, deep, trim, 0, y1 - 0.16, z, 0.01),
    ...[-1, 1].map((s) => block(0.16, h, deep, trim, s * (w / 2 - 0.08), y0, z, 0.01)),
    block(0.14, h, 0.16, trim, 0, y0, -0.2, 0.01),
    // Casing and sill
    ...[-1, 1].map((s) => block(0.32, h + 0.3, 0.08, trim, s * (w / 2 + 0.15), y0, 0.04, 0.02)),
    block(w + 0.62, 0.32, 0.08, trim, 0, y1, 0.04, 0.02), block(w + 0.9, 0.12, 0.42, trim, 0, y0 - 0.08, 0.17, 0.03),
  );
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.02, transparent: true, opacity: 0.07 }));
  glass.position.z = -0.2;
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, h + 0.3), picture("view.webp", 1.9));
  outside.position.z = -0.38;
  group.add(glass, outside);
  group.position.set(wx, wy, 0);
  return group;
};

const buildDoor = (trim: THREE.Material) => {
  const group = new THREE.Group();
  const metal = darkMetal();
  const [w, h] = [3, 6.67];
  const paint = new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.5 });
  group.add(
    ...[-1, 1].map((s) => block(0.3, h + 0.3, 0.09, trim, s * (w / 2 + 0.15), 0, 0.045, 0.02)), block(w, 0.3, 0.09, trim, 0, h, 0.045, 0.02),
    block(w - 0.04, h - 0.04, 0.03, paint, 0, 0.02, 0.015, 0.005),
    ...[-1, 0, 1].map((s) => block(s ? 0.45 : 0.4, h - 0.04, 0.05, paint, s * (w / 2 - 0.245), 0.02, 0.03, 0.012)),
    ...[[0.02, 0.75], [2.7, 0.65], [h - 0.6, 0.55]].map(([y, t]) => block(w - 0.1, t, 0.05, paint, 0, y, 0.029, 0.012)),
    rod(0.1, 0.05, metal, "z", w / 2 - 0.25, 3.1, 0.08), rod(0.03, 0.42, metal, "x", w / 2 - 0.42, 3.1, 0.17), rod(0.03, 0.14, metal, "z", w / 2 - 0.25, 3.1, 0.12),
  );
  return group;
};

/** A faint mirror image laid over polished floors, stronger towards the far side as on real stone */
const polish = (w: number, d: number) => {
  const mesh = new Reflector(new THREE.PlaneGeometry(w, d), {
    textureWidth: 1024, textureHeight: 1024,
    shader: {
      name: "Polish",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 at; varying vec3 toEye;
        void main() { at = textureMatrix * vec4(position, 1.0); vec4 world = modelMatrix * vec4(position, 1.0); toEye = cameraPosition - world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
      fragmentShader: `uniform sampler2D tDiffuse; varying vec4 at; varying vec3 toEye;
        void main() {
          vec2 p = at.xy / at.w; vec3 sum = vec3(0.0);
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += texture2D(tDiffuse, p + vec2(i, j) * 0.0016).rgb;
          float up = clamp(normalize(toEye).y, 0.0, 1.0);
          gl_FragColor = vec4(sum / 9.0, 0.1 + 0.55 * pow(1.0 - up, 3.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  (mesh.material as THREE.ShaderMaterial).transparent = true;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.006;
  return mesh;
};

/**
 * Floor, ceiling, walls, door, window and kitchen. Walls and ceiling face inwards, so from outside
 * you see past the near ones. Their trim is grouped with `userData.facing`, for `hideFarSides`.
 */
export const buildRoom = (room: Room, design: Omit<Design, "items">, mirror = false) => {
  const group = new THREE.Group();
  const { w, d, h } = room;
  const color = FLOORS[design.floor][1];
  const flat = (material: THREE.Material, turn: number, y: number) => {
    const mesh = solid(layFeet(new THREE.PlaneGeometry(w, d)), material, 0, y, 0);
    mesh.rotation.x = turn;
    group.add(mesh);
  };
  const polished = design.floor === "marble" || design.floor === "stone";
  const FINISH = {
    marble: {}, stone: {},
    oak: { until: color, roughness: 0.75 },
    walnut: { until: color, color: "#b58d78", roughness: 0.75 },
    tile: { until: color, color: "#f1f3f6", roughness: 0.6 },
    carpet: { until: color, color: "#d8d2ca", roughness: 1 },
  }[design.floor];
  flat(polished ? marble(design.floor === "marble" ? "White" : "Grey", 0.16) : scanned(design.floor as "oak", FINISH), -Math.PI / 2, 0);
  if (polished && mirror) group.add(polish(w, d));
  flat(new THREE.MeshStandardMaterial({ color: "#fbfaf7", roughness: 0.95, emissive: "#eef1f5", emissiveIntensity: 0.3 }), Math.PI / 2, h);

  const paint = new THREE.MeshStandardMaterial({ color: WALL_PAINTS[design.wall][1], roughness: 0.92 });
  const trim = new THREE.MeshStandardMaterial({ color: "#fbfaf6", roughness: 0.4 });
  const doorX = doorAt(room);
  const window = windowOf(room);
  const counter = hasKitchen(room) ? kitchen(room).d : 0;
  const sides: [length: number, turn: number, x: number, z: number, name: "back" | "front" | "left" | "right"][] = [
    [w, 0, 0, -d / 2, "back"], [w, Math.PI, 0, d / 2, "front"], [d, Math.PI / 2, -w / 2, 0, "left"], [d, -Math.PI / 2, w / 2, 0, "right"],
  ];
  for (const [length, turn, x, z, name] of sides) {
    const side = new THREE.Group();
    side.position.set(x, 0, z);
    side.rotation.y = turn;
    const shape = new THREE.Shape([[-length / 2, 0], [length / 2, 0], [length / 2, h], [-length / 2, h]].map(([a, b]) => new THREE.Vector2(a, b)));
    if (name === "back") {
      const [l, r, b, t] = [window.x - window.w / 2, window.x + window.w / 2, window.y - window.h / 2, window.y + window.h / 2];
      shape.holes.push(new THREE.Path([[l, b], [l, t], [r, t], [r, b]].map(([a, c]) => new THREE.Vector2(a, c))));
    }
    side.add(solid(layFeet(new THREE.ShapeGeometry(shape)), paint));

    const details = new THREE.Group();
    details.userData.facing = true;
    details.add(block(name === "back" ? length + 0.9 : length, 0.1, 0.45, trim, 0, h - 0.1, -0.235, 0.01)); // the wall's thickness, seen from above
    const mould = (from: number, to: number) => panels(from, to, h, paint).forEach((p) => details.add(p));
    const skirting = (from: number, to: number) => to - from > 0.1 && details.add(block(to - from, 0.42, 0.06, trim, (from + to) / 2, 0, 0.03, 0.015));
    if (name === "front") {
      const door = buildDoor(trim);
      door.position.x = -doorX;
      details.add(door);
      skirting(-length / 2, -doorX - 1.8);
      skirting(-doorX + 1.8, length / 2);
      mould(-doorX + 2, length / 2 - 0.2);
    } else {
      // The left wall's local x runs towards the back, where the kitchen stands
      const end = name === "left" ? length / 2 - counter : length / 2;
      skirting(-length / 2, end);
      if (name !== "back") mould(-length / 2 + 0.2, end - 0.2);
    }
    if (name === "back") {
      const reach = window.w / 2 + (window.bare ? 0 : 0.75);
      details.add(buildWindow(trim, window));
      if (!window.bare) {
        const fabric = scanned("linen", { color: "#5d6d80", roughness: 0.95, relief: 0.5 });
        const rail = h - SOFFIT.drop - 0.12;
        details.add(...[-1, 1].map((s) => curtain(window.x + s * reach, 1.4, rail - 0.1, fabric)), rod(0.045, reach * 2 + 1.6, darkMetal(), "x", window.x, rail, 0.32));
      }
      mould(-length / 2 + (counter ? 2.2 : 0.2), window.x - reach - 0.8);
      mould(window.x + reach + 0.8, length / 2 - 0.2);
    }
    side.add(details);
    group.add(side);
  }
  const ceiling = buildCeiling(room);
  ceiling.userData.under = h - SOFFIT.drop;
  group.add(ceiling);
  if (counter) group.add(buildKitchen(room, design));
  return group;
};

const at = new THREE.Vector3();
const inward = new THREE.Vector3();
/** Hides the trim of walls that are turned away from the camera */
export const hideFarSides = (shell: THREE.Object3D, camera: THREE.Camera) =>
  shell.children.forEach((side) => {
    if (side.userData.under) { side.visible = camera.position.y < side.userData.under; return; }
    const details = side.children.find((c) => c.userData.facing);
    if (!details) return;
    side.getWorldDirection(inward);
    details.visible = at.copy(camera.position).sub(side.position).dot(inward) > 0;
  });

/* ---------- Light ---------- */

const castFrom = (light: THREE.DirectionalLight, reach: number, detail: number) => {
  light.castShadow = true;
  light.shadow.mapSize.set(detail, detail);
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 6 });
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 3;
};

/** Sun and sky through the window */
export const roomLights = (room: Room) => {
  const { w, d, h } = room;
  const window = windowOf(room);
  // Small rooms gather light, so they get less
  const share = Math.min(1, (w * d) / 200);
  const group = new THREE.Group();
  const reach = Math.hypot(w, d, h) / 2 + 1;
  const sun = new THREE.DirectionalLight("#ffe9cc", 5);
  sun.position.set(0.42, 0.95, -1).multiplyScalar(reach * 1.6);
  castFrom(sun, reach, 2048);
  const sky = new THREE.SpotLight("#eaf2fb", 90 + 200 * share, 0, 1.2, 1, 1.7);
  // It stands outside and its shadows start inside, so the wall itself does not block it
  sky.position.set(window.x, window.y + 0.6, -d / 2 - 4);
  sky.target.position.set(window.x * 0.5, 1.5, d / 2);
  sky.castShadow = true;
  sky.shadow.mapSize.set(1024, 1024);
  sky.shadow.camera.near = 4.3;
  sky.shadow.bias = -0.002;
  sky.shadow.normalBias = 0.15;
  sky.shadow.radius = 8;
  // Warm light bounced down from the ceiling strips
  const warm = [-1, 1].map((s) => {
    const light = new THREE.PointLight("#ffeed9", 4 + 11 * share, 0, 1.6);
    light.position.set(w > d ? (s * w) / 4 : 0, h - 1.7, w > d ? 0 : (s * d) / 4);
    return light;
  });
  return group.add(sun, sun.target, sky, sky.target, ...warm);
};

/** Light from above, for furniture shown over a camera picture */
export const openLights = (reach: number) => {
  const sun = new THREE.DirectionalLight("#fff6ea", 2.2);
  sun.position.set(reach * 0.35, reach * 1.6, reach * 0.4);
  castFrom(sun, reach, 1024);
  sun.shadow.radius = 6;
  return new THREE.Group().add(sun, sun.target);
};

/** An invisible floor that only shows shadows, so furniture sits on the real one */
export const shadowFloor = (w: number, d: number) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.38 }));
  mesh.receiveShadow = true;
  return mesh;
};
