import * as THREE from "three";
import type { PlanModel } from "@/tour/plan-house";
import type { PlanWall } from "@/lib/floor-plan";
import type { Plan } from "@/lib/plan";
import { STOREY } from "@/lib/plan-roof";
import { showLength } from "@/lib/units";
import { dispose, filesIn, lightFromGarden } from "./assets";
import { raiseHouse } from "./house";
import { raisePlanHouse } from "./plan-house";
import { shadowFloor } from "./models";

/** A whole house on its stand at full size, seen through the phone. Built in feet; the phone works in metres. */
const FOOT = 0.3048;

export type Show = "house" | "walls" | "ground";
export interface StandHouse {
  house: { plan: Plan } | { model: PlanModel };
  /** The walls of each floor in feet, around the middle of the house, with its front towards +z */
  floors: PlanWall[][];
  /** The outside of the ground floor, in the same feet */
  box: [left: number, back: number, right: number, front: number];
}

/** The finished house as one group, in feet */
export const raise = ({ house }: StandHouse) => ("plan" in house ? raiseHouse(house.plan).house : raisePlanHouse(house.model));

/** A sign that always faces the person and is never hidden by a wall */
const sign = (text: string, x: number, y: number, z: number, tall = 1) => {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  const font = "600 44px \"Radio Canada\", system-ui, sans-serif";
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 48;
  canvas.height = 72;
  c.font = font;
  c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(0, 0, canvas.width, canvas.height, 34); c.fill();
  c.fillStyle = "#141414"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, canvas.width / 2, 38);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.renderOrder = 5;
  sprite.scale.set((tall * canvas.width) / canvas.height, tall, 1);
  sprite.position.set(x, y, z);
  return sprite;
};

/** The outline to mark out on the ground: a line along every side, a peg in each corner and how long the sides are */
const groundMarks = (w: number, d: number) => {
  const group = new THREE.Group();
  const bright = new THREE.MeshBasicMaterial({ color: "#ffd21f" });
  const bar = (long: number, deep: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(long, 0.08, deep), bright); m.position.set(x, 0.04, z); group.add(m); };
  for (const s of [-1, 1]) { bar(w + 0.3, 0.3, 0, (s * d) / 2); bar(0.3, d + 0.3, (s * w) / 2, 0); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 12), bright); peg.position.set((x * w) / 2, 1.2, (z * d) / 2); group.add(peg); }
  group.add(sign(`Front, ${showLength(w)}`, 0, 1.6, d / 2, 0.9), sign(showLength(w), 0, 1.6, -d / 2, 0.9), ...[-1, 1].map((s) => sign(showLength(d), (s * w) / 2, 1.6, 0, 0.9)));
  return group;
};

const HEADS = { door: 6.9, gap: 6.9, window: 6.9 }, SILLS = { door: 0, gap: 0, window: 2.95 };
/** See-through walls with a frame in every opening, to hold against what the builder has put up */
const glassWalls = (floors: PlanWall[][]) => {
  const group = new THREE.Group();
  const skin = new THREE.MeshBasicMaterial({ color: "#3b8de0", transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  const edge = new THREE.LineBasicMaterial({ color: "#0b4f97" });
  const frame = new THREE.MeshBasicMaterial({ color: "#ff8a1f" });
  const tall = STOREY - 1;
  floors.forEach((walls, f) => {
    for (const w of walls) {
      const [dx, dz] = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
      const long = Math.hypot(dx, dz);
      if (long < 0.3) continue;
      const wall = new THREE.Group();
      wall.position.set(w.a[0], f * STOREY, w.a[1]);
      wall.rotation.y = -Math.atan2(dz, dx);
      const box = (material: THREE.Material, s0: number, s1: number, y0: number, y1: number, thick = w.t) => {
        if (s1 - s0 < 0.05 || y1 - y0 < 0.05) return;
        const shape = new THREE.BoxGeometry(s1 - s0, y1 - y0, thick).translate((s0 + s1) / 2, (y0 + y1) / 2, 0);
        wall.add(new THREE.Mesh(shape, material));
        if (material === skin) wall.add(new THREE.LineSegments(new THREE.EdgesGeometry(shape), edge));
      };
      let from = 0;
      for (const o of [...w.openings].sort((a, b) => a.at - b.at)) {
        const [s0, s1] = [Math.max(from, o.at - o.w / 2), Math.min(long, o.at + o.w / 2)];
        if (s1 - s0 < 0.3) continue;
        const [low, high] = [SILLS[o.kind], HEADS[o.kind]];
        box(skin, from, s0, 0, tall); box(skin, s0, s1, 0, low); box(skin, s0, s1, high, tall);
        for (const s of [s0, s1]) box(frame, s - 0.08, s + 0.08, low, high, w.t + 0.12);
        box(frame, s0, s1, high - 0.08, high + 0.08, w.t + 0.12);
        if (low) box(frame, s0, s1, low - 0.08, low + 0.08, w.t + 0.12);
        if (o.kind !== "gap") wall.add(sign(`${o.kind === "door" ? "Door" : "Window"} ${showLength(s1 - s0)}`, (s0 + s1) / 2, (low + high) / 2, 0, 0.75));
        from = s1;
      }
      box(skin, from, long, 0, tall);
      group.add(wall);
    }
  });
  return group;
};

/** Fetches everything the camera view needs, so that the phone has it when there is no signal */
export const fetchHouse = async (what: StandHouse) => {
  const scene = new THREE.Scene();
  lightFromGarden(scene, 1);
  scene.add(raise(what));
  await filesIn(60000);
  dispose(scene);
};

interface StandOptions {
  overlay: HTMLElement;
  what: StandHouse;
  /** The phone has found the ground, or lost it */
  onReady: (ready: boolean) => void;
  onPlaced: (placed: boolean) => void;
  onEnd: () => void;
}

/** Starts the camera. Point at the ground, tap where the middle of the front wall goes, and the house stands there. */
export const startStandAr = async ({ overlay, what, onReady, onPlaced, onEnd }: StandOptions) => {
  // Ask first: the browser only allows this straight after the tap
  const session = await navigator.xr!.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay", "anchors"], domOverlay: { root: overlay } });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const [left, back, right, front] = what.box;
  const [across, down] = [right - left, front - back];
  try {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    lightFromGarden(scene, 1.6);
    await renderer.xr.setSession(session);
    const viewer = await session.requestReferenceSpace("viewer");
    const source = await session.requestHitTestSource!({ space: viewer });

    /** Its origin is the middle of the front wall, and the house stands behind it */
    const base = new THREE.Group();
    base.scale.setScalar(FOOT);
    base.visible = false;
    const body = new THREE.Group();
    body.position.set(-(left + right) / 2, 0, -front);
    base.add(body);
    scene.add(base);
    const marks = groundMarks(across, down);
    marks.position.set((left + right) / 2, 0, (back + front) / 2);
    body.add(marks);
    const spread = Math.max(across, down) * FOOT;
    const sun = new THREE.DirectionalLight("#fff1da", 2.4);
    sun.position.set(-0.42, 0.8, 0.5).multiplyScalar(spread * 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 0.1, far: spread * 6 });
    const lamp = new THREE.Group().add(sun, sun.target, new THREE.HemisphereLight("#ffffff", "#a39a90", 0.9));
    scene.add(lamp);

    let finished: THREE.Group | undefined;
    let clear: THREE.Group | undefined;
    let show: Show = "house";
    let placed = false;
    let anchor: XRAnchor | undefined;
    const face = () => {
      marks.visible = !placed || show !== "house";
      if (finished) finished.visible = placed && show === "house";
      if (clear) clear.visible = placed && show === "walls";
    };
    /** Building the house takes a moment, so it waits until it is wanted */
    const fill = () => {
      if (show === "house" && !finished) { finished = new THREE.Group().add(raise(what), shadowFloor(across + 24, down + 24)); body.add(finished); }
      if (show === "walls" && !clear) { clear = glassWalls(what.floors); body.add(clear); }
      face();
    };
    const eye = () => renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
    const toViewer = () => { const e = eye(); base.rotation.y = Math.atan2(e.x - base.position.x, e.z - base.position.z); };
    let hit: XRHitTestResult | undefined;
    const put = () => {
      if (!hit || placed) return;
      placed = true;
      // Tied to the ground, so it stays put while the phone learns more about the place
      void hit.createAnchor?.()?.then((a) => { if (placed) anchor = a; else a.delete(); }, () => undefined);
      onPlaced(true);
      fill();
    };
    session.addEventListener("select", put);
    // Buttons over the picture must not also place the house
    overlay.addEventListener("beforexrselect", (e) => { if ((e.target as HTMLElement).closest("button, label, fieldset, select")) e.preventDefault(); });

    let ready = false;
    const slip = new THREE.Vector3(); // how far the buttons have moved it from the anchor
    renderer.setAnimationLoop((_, frame) => {
      const space = renderer.xr.getReferenceSpace();
      if (frame && space && !placed) {
        hit = frame.getHitTestResults(source!)[0];
        const at = hit?.getPose(space)?.transform.position;
        base.visible = !!at;
        if (at) { base.position.set(at.x, at.y, at.z); toViewer(); }
        if (!!at !== ready) onReady((ready = !!at));
      } else if (frame && space && anchor) {
        const at = frame.getPose(anchor.anchorSpace, space)?.transform.position;
        if (at) base.position.set(at.x, at.y, at.z).add(slip);
      }
      lamp.position.copy(base.position);
      renderer.render(scene, renderer.xr.getCamera());
    });
    face();
    session.addEventListener("end", () => {
      renderer.setAnimationLoop(null);
      dispose(scene);
      renderer.dispose();
      onEnd();
    });
    return {
      end: () => void session.end().catch(() => undefined),
      show: (next: Show) => { show = next; if (placed) fill(); },
      /** Lifts the house, to put it down somewhere else */
      again: () => { placed = false; anchor?.delete(); anchor = undefined; slip.set(0, 0, 0); face(); onPlaced(false); },
      turn: (degrees: number) => { base.rotation.y += (degrees * Math.PI) / 180; },
      /** Metres to the right and away, as the person sees it */
      move: (right: number, away: number) => {
        const look = renderer.xr.getCamera().getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        const step = new THREE.Vector3(-look.z * right + look.x * away, 0, look.x * right + look.z * away);
        slip.add(step);
        if (!anchor) base.position.add(step);
      },
    };
  } catch (error) {
    dispose(scene);
    renderer.dispose();
    await session.end().catch(() => undefined);
    throw error;
  }
};
export type StandAr = Awaited<ReturnType<typeof startStandAr>>;
