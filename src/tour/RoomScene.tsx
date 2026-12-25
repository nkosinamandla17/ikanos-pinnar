import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Room } from "@/lib/property";
import { FURNITURE, fits, intoRoom, type Design, type Item } from "@/lib/tour";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { dispose, filesIn, lightFromRoom, materialsBuilt, onAsset } from "./assets";
import { buildFurniture } from "./furniture";
import { buildRoom, hideFarSides, openLights, roomLights, shadowFloor } from "./models";

export type View = "above" | "walk" | "camera";

interface RoomSceneProps {
  room: Room;
  design: Design;
  view: View;
  selected: string | null;
  measuring: boolean;
  onSelect: (id: string | null) => void;
  onMove: (item: Item) => void;
  onMeasure: (feet: number | null) => void;
  onError: () => void;
}

const EYE = 5.4;
const BACKDROP = "#d6d9da";
/** Milliseconds without movement before the finer picture is drawn */
const SETTLE = 140;

/** The 3D room. React owns the design; this draws it and reports drags, taps and measurements. */
const RoomScene = (props: RoomSceneProps) => {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const engine = useRef<ReturnType<typeof createEngine> | null>(null);
  const { room, design, view, selected, measuring } = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      engine.current = createEngine(host.current!, latest, () => setReady(true));
    } catch {
      latest.current.onError();
      return;
    }
    return () => { engine.current?.destroy(); engine.current = null; };
  }, []);

  useEffect(() => engine.current?.setRoom(room, design), [room, design.wall, design.floor, design.cabinet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => engine.current?.setView(view), [view, room]);
  useEffect(() => engine.current?.setItems(design.items, selected), [design.items, selected]);
  useEffect(() => engine.current?.clearMeasure(), [measuring, view]);

  return (
    <>
      <div ref={host} className="absolute inset-0 touch-none" />
      {!ready && <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-lg">Loading the room…</p>}
    </>
  );
};

function createEngine(host: HTMLDivElement, latest: { current: RoomSceneProps }, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // shadows are redrawn only when something moves
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", "3D room. In the walk-through, use the arrow keys to move and turn.");
  canvas.style.outlineOffset = "-3px";
  host.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  lightFromRoom(scene, 0.62);
  let lights = new THREE.Group();
  const shade = shadowFloor(200, 200);
  shade.visible = false;
  scene.add(lights, shade);
  const furniture = new THREE.Group();
  const marks = new THREE.Group();
  scene.add(furniture, marks);
  let shell = new THREE.Group();
  scene.add(shell);
  // Drawn around the piece's stated size, so light spilling onto the floor doesn't count
  const extent = new THREE.Mesh(new THREE.BoxGeometry());
  const outline = new THREE.BoxHelper(extent, "#1769e0");
  outline.visible = false;
  scene.add(outline);

  const orbit = new OrbitControls(camera, canvas);
  orbit.maxPolarAngle = Math.PI / 2 - 0.05;
  orbit.enablePan = false;
  let view: View = "above";
  let yaw = 0;
  let pitch = 0;
  let queued = 0;
  let points: THREE.Vector3[] = [];

  // Soft shading where surfaces meet. It costs too much for every frame on a phone, so it's added once the view rests.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const shading = new GTAOPass(scene, camera);
  shading.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.15, samples: 16 });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(shading);
  composer.addPass(new OutputPass());
  let settle = 0;
  const [ahead, aside] = [new THREE.Vector3(), new THREE.Vector3()];

  let ready = false;
  let round = 0;
  /**
   * Gets files and materials ready before drawing. Drawing first would make the browser build
   * every material on the spot, again for each file that arrives, and lock the page for seconds.
   */
  const prepare = async () => {
    const mine = ++round;
    ready = false;
    clearTimeout(settle);
    await filesIn(8000);
    // Once for the screen, once for the mirror floor and the finer picture, which use other settings
    for (const target of [null, composer.renderTarget1]) {
      if (mine !== round) return;
      renderer.setRenderTarget(target);
      const built = materialsBuilt(renderer, scene, camera);
      renderer.setRenderTarget(null);
      await built;
    }
    if (mine !== round) return;
    ready = true;
    renderer.shadowMap.needsUpdate = true;
    draw();
    onReady();
  };

  const draw = () => {
    queued = 0;
    if (!ready) return;
    if (view === "walk") camera.rotation.set(pitch, yaw, 0, "YXZ");
    hideFarSides(shell, camera);
    // Art on a wall you're looking through from behind goes with that wall
    for (const node of furniture.children) if (node.userData.hangs) node.visible = view === "camera" || node.getWorldDirection(ahead).dot(aside.copy(camera.position).sub(node.position)) > 0;
    renderer.render(scene, camera);
    clearTimeout(settle);
    if (view !== "camera") settle = window.setTimeout(() => composer.render(), SETTLE);
  };
  const redraw = () => { if (!queued) queued = requestAnimationFrame(draw); };
  const recast = () => { renderer.shadowMap.needsUpdate = true; redraw(); };
  const forget = onAsset(() => void prepare());
  const relight = () => {
    scene.remove(lights);
    lights.traverse((o) => { if (o instanceof THREE.Light) o.dispose(); });
    const { room } = latest.current;
    lights = view === "camera" ? openLights(Math.hypot(room.w, room.d) / 2 + 4) : roomLights(room);
    scene.add(lights);
    shade.visible = view === "camera";
    scene.background = view === "camera" ? null : new THREE.Color(BACKDROP);
    void prepare();
  };
  orbit.addEventListener("change", redraw);

  const frame = () => {
    const { w, d, h } = latest.current.room;
    const aspect = camera.aspect;
    camera.fov = view === "walk" ? 70 : 45;
    const across = Math.hypot(w, d);
    // Small rooms are tall for their floor, so they need more distance to fit in the picture
    const reach = (view === "camera" ? across * 0.85 : Math.max(across * 1.15, across * 0.6 + 11)) * Math.max(1, 1.35 / aspect);
    camera.position.set(reach * 0.5, reach * 0.62, reach * 0.85);
    orbit.target.set(0, h * 0.2, 0);
    orbit.minDistance = 5;
    orbit.maxDistance = reach * 2;
    if (view === "walk") {
      const [x, z] = [w / 2 - Math.min(3, w * 0.18), d / 2 - Math.min(2, d * 0.15)];
      camera.position.set(x, EYE, z);
      yaw = Math.atan2(x, z + 3);
      pitch = -0.12;
    }
    camera.updateProjectionMatrix();
    orbit.enabled = view !== "walk";
    if (view !== "walk") orbit.update();
    redraw();
  };

  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const first = !canvas.dataset.ready;
    canvas.dataset.ready = "1";
    renderer.setSize(w, h);
    composer.setPixelRatio(2); // drawn at double size on ordinary screens, then shrunk, for smooth edges
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (first) frame();
    draw();
  });
  resize.observe(host);

  /* Pointer: drag furniture, look around, or measure */
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let drag: { item: Item; dx: number; dz: number } | null = null;
  let look: { x: number; y: number; moved: number } | null = null;
  let press: { x: number; y: number } | null = null;

  const aim = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
  };
  const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
  const nearest = () => ray.intersectObjects([shell, furniture], true).find((hit) => shown(hit.object));
  const hitItem = () => {
    // The nearest solid surface wins, so furniture behind the kitchen or a wall can't be grabbed
    const hit = nearest();
    let node: THREE.Object3D | null = hit?.object ?? null;
    while (node && !node.userData.id) node = node.parent;
    return latest.current.design.items.find((i) => i.id === node?.userData.id);
  };
  const onGround = () => ray.ray.intersectPlane(ground, new THREE.Vector3());

  const addPoint = () => {
    const hit = nearest();
    const at = hit?.point ?? (view === "camera" ? onGround() : null);
    if (!at) return;
    if (points.length === 2) clearMeasure();
    points.push(at.clone());
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13), new THREE.MeshBasicMaterial({ color: "#1769e0", depthTest: false }));
    dot.position.copy(at);
    dot.renderOrder = 2;
    marks.add(dot);
    if (points.length === 2) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: "#1769e0", depthTest: false }));
      line.renderOrder = 2;
      marks.add(line);
    }
    latest.current.onMeasure(points.length === 2 ? points[0].distanceTo(points[1]) : null);
    redraw();
  };
  const clearMeasure = () => {
    points = [];
    dispose(marks);
    marks.clear();
    latest.current.onMeasure(null);
    redraw();
  };

  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return;
    press = { x: e.clientX, y: e.clientY };
    aim(e);
    const item = latest.current.measuring ? undefined : hitItem();
    const at = item && onGround();
    if (item) {
      latest.current.onSelect(item.id);
      if (at) drag = { item, dx: item.x - at.x, dz: item.z - at.z };
      e.stopImmediatePropagation(); // stop the view turning while furniture is dragged
      canvas.setPointerCapture(e.pointerId);
    } else if (view === "walk") {
      look = { x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    }
  };
  const move = (e: PointerEvent) => {
    if (drag) {
      aim(e);
      const at = onGround();
      if (!at) return;
      const { room, design, onMove } = latest.current;
      const now = design.items.find((i) => i.id === drag!.item.id);
      const next = intoRoom({ ...drag.item, x: at.x + drag.dx, z: at.z + drag.dz }, room);
      if (now && (next.x !== now.x || next.z !== now.z) && fits(next, design.items, room)) onMove(next);
    } else if (look) {
      yaw += (e.clientX - look.x) * 0.005;
      pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - look.y) * 0.005));
      look = { ...look, x: e.clientX, y: e.clientY };
      redraw();
    }
  };
  const up = (e: PointerEvent) => {
    const tapped = press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6;
    if (tapped && e.type === "pointerup" && !drag) {
      aim(e);
      if (latest.current.measuring) addPoint();
      else latest.current.onSelect(null);
    }
    drag = look = press = null;
  };

  const step = (forward: number, turn: number) => {
    const { w, d } = latest.current.room;
    yaw += turn;
    const keep = (v: number, size: number) => Math.max(-size / 2 + 1, Math.min(size / 2 - 1, v));
    camera.position.x = keep(camera.position.x - Math.sin(yaw) * forward, w);
    camera.position.z = keep(camera.position.z - Math.cos(yaw) * forward, d);
    redraw();
  };
  const key = (e: KeyboardEvent) => {
    const moves: Record<string, [number, number]> = { ArrowUp: [0.6, 0], ArrowDown: [-0.6, 0], ArrowLeft: [0, 0.12], ArrowRight: [0, -0.12] };
    if (view !== "walk" || !moves[e.key]) return;
    e.preventDefault();
    step(...moves[e.key]);
  };
  // Capture phase, so this runs before the orbit controls
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", key);

  return {
    setRoom: (room: Room, design: Design) => {
      scene.remove(shell);
      dispose(shell);
      shell = buildRoom(room, design, true);
      shell.visible = view !== "camera";
      scene.add(shell);
      relight();
    },
    setView: (next: View) => {
      view = next;
      shell.visible = view !== "camera";
      relight();
      frame();
    },
    setItems: (items: Item[], selected: string | null) => {
      const keep = new Set(items.map((i) => i.id));
      for (const node of [...furniture.children]) if (!keep.has(node.userData.id)) { furniture.remove(node); dispose(node); }
      outline.visible = false;
      let added = false;
      for (const item of items) {
        let node = furniture.children.find((n) => n.userData.id === item.id);
        if (!node) {
          node = buildFurniture(item.kind);
          node.userData.id = item.id;
          node.userData.hangs = FURNITURE[item.kind].hangs;
          node.name = FURNITURE[item.kind].label;
          furniture.add(node);
          added = true;
        }
        node.position.set(item.x, 0, item.z);
        node.rotation.y = (-item.turn * Math.PI) / 2;
        if (item.id === selected) {
          const { w, d, h, hangs = 0 } = FURNITURE[item.kind];
          extent.position.set(item.x, hangs + h / 2, item.z);
          extent.rotation.y = node.rotation.y;
          extent.scale.set(w, h, d);
          outline.setFromObject(extent);
          outline.visible = true;
        }
      }
      if (added) void prepare();
      else recast();
    },
    clearMeasure,
    destroy: () => {
      round++;
      ready = false;
      cancelAnimationFrame(queued);
      clearTimeout(settle);
      forget();
      resize.disconnect();
      orbit.dispose();
      dispose(scene);
      extent.geometry.dispose();
      shading.dispose();
      composer.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export default RoomScene;
