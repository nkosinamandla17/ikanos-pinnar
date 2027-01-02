import { builtFloors, builtPlot, roomSpots } from "@/lib/built";
import { middleOf, spanOf, type PlanWall } from "@/lib/floor-plan";
import { floorArea } from "@/lib/plan";
import type { SharedHouse } from "@/lib/share-house";
import { toSquareMetres } from "@/lib/units";
import type { StandHouse } from "@/tour/stand-ar";

/** A shared house, ready to be drawn or stood on the ground */
export const standHouse = (shared: SharedHouse): StandHouse & { /** Square metres on all floors */ area: number } => {
  if (shared.kind === "plan") {
    const { plan } = shared;
    const [w, d] = [plan.width / 2, plan.depth / 2];
    // The middle of each wall, which is one brick thick
    const t = 0.75;
    const [x, z] = [w - t / 2, d - t / 2];
    const corners: [number, number][] = [[-x, -z], [x, -z], [x, z], [-x, z]];
    const walls = corners.map((a, i): PlanWall => ({ a, b: corners[(i + 1) % 4], t, openings: [] }));
    return { house: { plan }, floors: Array.from({ length: plan.floors }, () => walls), box: [-w, -d, w, d], area: floorArea(plan) };
  }
  const { house, look } = shared;
  const built = builtFloors(house.floors);
  const [[cx, cz], [across, down]] = [middleOf(built[0].walls), spanOf(built[0].walls)];
  return { house: { model: { ...look, floors: roomSpots(built), plot: builtPlot(house) } }, floors: built.map((f) => f.walls), box: [cx - across / 2, cz - down / 2, cx + across / 2, cz + down / 2], area: Math.round(toSquareMetres(built.reduce((sum, f) => sum + f.area, 0))) };
};
