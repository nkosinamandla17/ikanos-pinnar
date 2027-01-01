import * as THREE from "three";
import { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
import { dispose, filesIn } from "./assets";
import { raise, type StandHouse } from "./stand-ar";

/** The house as a file that iPhones and iPads can stand on the ground at full size */
export const houseFile = async (what: StandHouse) => {
  const house = raise(what);
  await filesIn(8000);
  const plain = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  // Bumps and shine would make the file many times larger, for detail nobody sees across a stand
  const simple = (m: THREE.Material) => {
    let made = plain.get(m);
    if (!made) {
      const from = m as THREE.MeshStandardMaterial;
      made = new THREE.MeshStandardMaterial({ color: from.color, map: from.map ?? null, roughness: from.roughness ?? 0.8, metalness: Math.min(0.4, from.metalness ?? 0), transparent: from.transparent, opacity: from.opacity });
      plain.set(m, made);
    }
    return made;
  };
  const scene = new THREE.Group();
  house.updateMatrixWorld(true);
  house.traverse((o) => {
    // Soft light on the walls is drawn with see-through sheets, which that viewer can't show
    if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).blending === THREE.AdditiveBlending || (o.material as THREE.MeshBasicMaterial).alphaMap) return;
    const mesh = new THREE.Mesh(o.geometry, simple(o.material as THREE.Material));
    mesh.applyMatrix4(o.matrixWorld);
    scene.add(mesh);
  });
  scene.scale.setScalar(0.3048);
  scene.updateMatrixWorld(true);
  try {
    const bytes = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 512 });
    return new Blob([bytes], { type: "model/vnd.usdz+zip" });
  } finally {
    dispose(house);
    plain.forEach((m) => m.dispose());
  }
};
