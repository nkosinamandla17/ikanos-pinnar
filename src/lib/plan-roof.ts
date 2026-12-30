import type { Plan } from "@/lib/plan";
import { roofShape, type RoofShape } from "@/lib/roof-shape";

/** Sizes of the planned house, in feet, shared by the 3D model and the quick drawing */
export const STOREY = 10;
export const OVERHANG = 2.4;
/** How far balconies and the flat roof reach out at the front */
export const REACH = 5;

/** Where things stand along the front of a house, from left to right */
export const frontOf = ({ width: W }: Plan) => {
  const garage = W >= 34 ? (W >= 52 ? 16 : 10) : 0;
  const right = garage ? W / 2 - garage - 3.4 : W / 2;
  const pier = right - 1.5;
  return { garage, right, pier, door: pier - 5 };
};

/** How the chosen roof sits on the house */
export const roofOf = (plan: Plan): RoofShape => {
  const { width: W, depth: D, floors } = plan;
  // The wing of a hip and valley roof covers the front door; a cross gable looks out over the living room
  const half = Math.min(W * 0.24, D * 0.42);
  const wing = plan.roof === "valley"
    ? { side: "front" as const, at: plan.type === "house" ? frontOf(plan).door : 0, half: Math.min(6.6, D * 0.3), reach: 7 }
    : W >= D && plan.type === "house" ? { side: "front" as const, at: -W / 2 + half + 1.2, half, reach: floors > 1 ? REACH - 1.2 : 1.6 } : undefined;
  return roofShape(plan.roof, { areas: [[-W / 2, -D / 2, W / 2, D / 2]], height: floors * STOREY, over: OVERHANG, wing, front: plan.type === "house" ? REACH - OVERHANG + 0.9 : 0 });
};
