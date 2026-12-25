import * as THREE from "three";
import type { Room } from "@/lib/property";
import type { Design, Kind } from "@/lib/tour";
import { dispose, lightFromRoom } from "./assets";
import { buildFurniture } from "./furniture";
import { buildRoom, openLights, shadowFloor } from "./models";

const FOOT = 0.3048; // WebXR works in metres
export type ArTool = Kind | "measure" | "model";

export const arSupported = async () => {
  try {
    return (await navigator.xr?.isSessionSupported("immersive-ar")) ?? false;
  } catch {
    return false;
  }
};

interface ArOptions {
  overlay: HTMLElement;
  room: Room;
  design: Design;
  tool: () => ArTool;
  onReady: (ready: boolean) => void;
  onMeasure: (feet: number | null) => void;
  onEnd: () => void;
}

/** Tracked AR: finds real surfaces, then places furniture at actual size, a 1:20 model of the unit, or measuring points. */
export const startAr = async ({ overlay, room, design, tool, onReady, onMeasure, onEnd }: ArOptions) => {
  // Ask first: the browser only allows this straight after the tap
  const session = await navigator.xr!.requestSession("immersive-ar", {
    requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"], domOverlay: { root: overlay },
  });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new THREE.Scene();
  try {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    lightFromRoom(scene, 0.8);
    scene.add(openLights(5));
    await renderer.xr.setSession(session);
    const viewer = await session.requestReferenceSpace("viewer");
    const source = await session.requestHitTestSource!({ space: viewer });

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#1769e0" }));
    ring.matrixAutoUpdate = false;
    ring.visible = false;
    scene.add(ring);

    let points: THREE.Vector3[] = [];
    const marks = new THREE.Group();
    scene.add(marks);

    session.addEventListener("select", () => {
      if (!ring.visible) return;
      const at = new THREE.Vector3().setFromMatrixPosition(ring.matrix);
      const current = tool();
      if (current === "measure") {
        if (points.length === 2) { points = []; dispose(marks); marks.clear(); }
        points.push(at);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012), new THREE.MeshBasicMaterial({ color: "#1769e0" }));
        dot.position.copy(at);
        marks.add(dot);
        if (points.length === 2) marks.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: "#1769e0" })));
        onMeasure(points.length === 2 ? points[0].distanceTo(points[1]) / FOOT : null);
        return;
      }
      const piece = new THREE.Group();
      if (current === "model") {
        piece.add(buildRoom(room, design));
        for (const item of design.items) {
          const node = buildFurniture(item.kind);
          node.position.set(item.x, 0, item.z);
          node.rotation.y = (-item.turn * Math.PI) / 2;
          piece.add(node);
        }
        piece.scale.setScalar(FOOT / 20);
      } else {
        piece.add(buildFurniture(current), shadowFloor(12, 12));
        piece.scale.setScalar(FOOT);
      }
      piece.position.copy(at);
      // Face the person who placed it
      const eye = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
      piece.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z);
      scene.add(piece);
    });
    // Buttons in the overlay must not also place something
    overlay.addEventListener("beforexrselect", (e) => { if ((e.target as HTMLElement).closest("button, label, select")) e.preventDefault(); });

    let ready = false;
    renderer.setAnimationLoop((_, frame) => {
      const space = renderer.xr.getReferenceSpace();
      const pose = frame && space ? frame.getHitTestResults(source!)[0]?.getPose(space) : undefined;
      ring.visible = !!pose;
      if (pose) ring.matrix.fromArray(pose.transform.matrix);
      if (ring.visible !== ready) onReady((ready = ring.visible));
      renderer.render(scene, renderer.xr.getCamera());
    });
    session.addEventListener("end", () => {
      renderer.setAnimationLoop(null);
      dispose(scene);
      renderer.dispose();
      onEnd();
    });
    return session;
  } catch (error) {
    dispose(scene);
    renderer.dispose();
    await session.end().catch(() => undefined);
    throw error;
  }
};
