import { DESIGNS, choicesOf, type Design } from "@/lib/design";
import { RATES, WALLS, type Quality, type Wall } from "@/lib/plan";
import { isRoofChoice, type RoofChoice } from "@/lib/roof";

/** How a house looks and how well it is finished */
export interface HouseStyle extends RoofChoice { wall: Wall; quality: Quality; design: Design }
export const isHouseStyle = (v: unknown): v is HouseStyle => { const s = v as HouseStyle; return isRoofChoice(s) && s.wall in WALLS && s.quality in RATES && s.design in DESIGNS; };
export const styled = (design: Design, quality: Quality = "premium"): HouseStyle => ({ ...choicesOf(design), quality });
