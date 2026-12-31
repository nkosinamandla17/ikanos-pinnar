import type { Wall } from "@/lib/plan";
import type { RoofChoice } from "@/lib/roof";

/** Looks for a house built from a floor plan. Each one sets a roof and walls that suit it; people can change both afterwards. */
export type Design = "simple" | "frames" | "stone" | "black" | "lights" | "wide" | "columns" | "terrace" | "green" | "curves";

interface Look extends RoofChoice { label: string; note: string; wall: Wall }

export const DESIGNS: Record<Design, Look> = {
  frames: { label: "Bold frames", note: "Deep dark frames around the front windows, joined from floor to floor, with glass balconies and a flat roof.", roof: "flat", wall: "render" },
  stone: { label: "Stone and timber", note: "A stone wall that rises past the roof, timber windows, and plants along the balconies.", roof: "flat", wall: "render" },
  black: { label: "Black and white", note: "Dark walls between long white floors, with a wide roof that shades the glass.", roof: "flat", wall: "charcoal" },
  lights: { label: "Evening lights", note: "Grey walls with lines of light along the roof and the floors. Look at it in the evening.", roof: "flat", wall: "grey" },
  wide: { label: "Wide tiled roof", note: "A low dark roof that reaches far past the walls, with timber slats and black balcony rails.", roof: "hip", cover: "tiles", roofColour: "charcoal", wall: "render" },
  columns: { label: "Tiles and columns", note: "A clay tiled roof, round columns, and a raised band around every window.", roof: "hip", cover: "tiles", roofColour: "clay", wall: "render" },
  terrace: { label: "Roof terrace", note: "A flat roof with a rail around it, grooved corner pillars, and a small shade over every window.", roof: "flat", wall: "render" },
  green: { label: "Green balconies", note: "Warm walls, timber ceilings, and plants hanging from every edge. A timber frame shades the roof.", roof: "flat", wall: "sand" },
  curves: { label: "Smooth curves", note: "White floors and roof with rounded corners, like ribbons wrapped around the glass.", roof: "flat", wall: "render" },
  simple: { label: "Plain", note: "Clean walls and nothing added. Choose the roof and walls yourself.", roof: "hip", wall: "render" },
};

/** What a design sets when someone picks it */
export const choicesOf = (design: Design) => { const { roof, cover, roofColour, wall } = DESIGNS[design]; return { design, roof, cover, roofColour, wall }; };
