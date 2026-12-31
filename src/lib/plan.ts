import { isRoofChoice, roofInWords, type RoofChoice } from "@/lib/roof";
import { showLength, toFeet, toMetres } from "@/lib/units";

export type PropertyType = "house" | "apartment";
export type Quality = "basic" | "premium" | "luxury";
export type Wall = "render" | "sand" | "grey" | "charcoal" | "brick" | "timber" | "stone";

export interface Plan extends RoofChoice {
  type: PropertyType;
  /** Footprint in feet */
  width: number;
  depth: number;
  floors: number;
  wall: Wall;
  quality: Quality;
  /** User's own cost per square metre; null uses the rate for the quality */
  customRate: number | null;
}

export interface Project {
  id: string;
  name: string;
  location: string;
  budget: number;
  progress: number;
  plan: Plan;
}

export const LIMITS = {
  width: [20, 80],
  depth: [20, 60],
  floors: [1, 6],
} as const;

/**
 * US dollars per square metre, from the middle of 2026 estimates for Harare: basic 380-450, mid-range 550-700,
 * high-end 700-900 (propzone.co.zw and fingaz.co.zw, April 2026). Land and council fees are extra.
 */
export const RATES: Record<Quality, number> = { basic: 415, premium: 625, luxury: 800 };

/** Share of the total by building stage; adds up to 1 */
export const STAGES = [
  { name: "Framing", share: 0.25 },
  { name: "Electrical", share: 0.18 },
  { name: "Foundation", share: 0.15 },
  { name: "Plumbing", share: 0.15 },
  { name: "Finishing", share: 0.15 },
  { name: "Roofing", share: 0.12 },
];

export const WALLS: Record<Wall, { label: string; color: string }> = {
  render: { label: "White render", color: "#fbf8f2" },
  sand: { label: "Sand render", color: "#dccdb6" },
  grey: { label: "Grey render", color: "#959ca2" },
  charcoal: { label: "Charcoal render", color: "#34373b" },
  brick: { label: "Red brick", color: "#b9573c" },
  timber: { label: "Timber", color: "#c6955c" },
  stone: { label: "Grey stone", color: "#a9adad" },
};

export const DEFAULT_PLAN: Plan = {
  type: "house",
  width: toFeet(13.5),
  depth: toFeet(9),
  floors: 2,
  roof: "flat",
  wall: "render",
  quality: "premium",
  customRate: null,
};

export const SAMPLE_PROJECTS: Project[] = [
  {
    id: "sample-1",
    name: "Borrowdale villa",
    location: "Borrowdale, Harare",
    budget: 275000,
    progress: 65,
    plan: { ...DEFAULT_PLAN, width: toFeet(16.5), depth: toFeet(10), roof: "flat", quality: "luxury" },
  },
  {
    id: "sample-2",
    name: "Avenues flats",
    location: "The Avenues, Harare",
    budget: 320000,
    progress: 15,
    plan: { ...DEFAULT_PLAN, type: "apartment", width: toFeet(11), depth: toFeet(9), floors: 5, roof: "flat", wall: "brick" },
  },
  {
    id: "sample-3",
    name: "Hillside family house",
    location: "Hillside, Bulawayo",
    budget: 65000,
    progress: 100,
    plan: { ...DEFAULT_PLAN, width: toFeet(14.5), depth: toFeet(10.5), floors: 1, roof: "hip", wall: "render", quality: "basic" },
  },
];

/** Square metres over all floors */
export const floorArea = (p: Plan) => Math.round(toMetres(p.width) * toMetres(p.depth) * p.floors);
export const planRate = (p: Plan) => p.customRate ?? RATES[p.quality];
export const planCost = (p: Plan) => floorArea(p) * planRate(p);

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const statusOf = (progress: number) =>
  progress >= 100 ? "Completed" : progress >= 20 ? "In progress" : "Planning";

export const planSummary = (p: Plan) =>
  [
    `${p.type === "house" ? "House" : "Apartment building"}, ${p.floors} ${p.floors === 1 ? "floor" : "floors"}`,
    `Footprint: ${showLength(p.width)} x ${showLength(p.depth)}`,
    `Floor area: ${floorArea(p).toLocaleString("en-US")} m²`,
    `Roof: ${roofInWords(p)}. Walls: ${WALLS[p.wall].label.toLowerCase()}`,
    `Estimate: ${money(planCost(p))} at $${planRate(p)} per m²${p.customRate === null ? ` (${p.quality} finish)` : ""}`,
  ].join("\n");

const within = (v: unknown, [min, max]: readonly [number, number]) =>
  typeof v === "number" && v >= min && v <= max;

export const isPlan = (v: unknown): v is Plan => {
  const p = v as Plan;
  return (
    !!p &&
    ["house", "apartment"].includes(p.type) &&
    p.quality in RATES &&
    p.wall in WALLS &&
    isRoofChoice(p) &&
    within(p.width, LIMITS.width) &&
    within(p.depth, LIMITS.depth) &&
    within(p.floors, LIMITS.floors) &&
    (p.customRate === null || (typeof p.customRate === "number" && p.customRate >= 0))
  );
};

export const isProjectList = (v: unknown): v is Project[] =>
  Array.isArray(v) &&
  v.every(
    (p) =>
      p &&
      typeof p.id === "string" &&
      typeof p.name === "string" &&
      typeof p.location === "string" &&
      typeof p.budget === "number" &&
      typeof p.progress === "number" &&
      isPlan(p.plan),
  );
