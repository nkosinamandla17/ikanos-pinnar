/** The roof designs people can choose from, and what each can be covered with */

export type Roof =
  | "gable" | "hip" | "dutch" | "valley" | "cross" | "gambrel" | "pyramid" | "saltbox"
  | "clerestory" | "jerkinhead" | "butterfly" | "bonnet" | "m" | "shed" | "flat" | "arched";
export type Cover = "tiles" | "metal" | "shingles" | "plain" | "planted";
export type RoofColour = "clay" | "charcoal" | "brown" | "grey" | "blue" | "green" | "red" | "copper" | "sand";

/** A roof as someone chose it. Without a covering or colour it gets the ones that suit its design. */
export interface RoofChoice { roof: Roof; cover?: Cover; roofColour?: RoofColour }

interface Design {
  label: string;
  note: string;
  slope: string;
  cover: Cover;
  colour: RoofColour;
  /** Goes with a columned porch and timber windows. The others suit a modern front. */
  classic?: boolean;
}

export const ROOFS: Record<Roof, Design> = {
  gable: { label: "Gable", note: "Two slopes that meet at a ridge, with a triangle of wall at each end.", slope: "27°", cover: "tiles", colour: "charcoal" },
  hip: { label: "Hip", note: "Slopes on all four sides, so every wall gets some shade.", slope: "18°", cover: "tiles", colour: "clay", classic: true },
  dutch: { label: "Dutch gable", note: "A hip roof with a small gable on top, which can let air into the roof.", slope: "18° at the edge, 27° above", cover: "metal", colour: "blue", classic: true },
  valley: { label: "Hip and valley", note: "A hip roof with a wing. The slopes meet in valleys that carry the rain down.", slope: "18°", cover: "shingles", colour: "brown", classic: true },
  cross: { label: "Cross gable", note: "Two gable roofs that cross each other, with a gable on every side.", slope: "27°", cover: "tiles", colour: "brown" },
  gambrel: { label: "Gambrel", note: "Steep sides and a gentle top, like a barn. It leaves plenty of room under the roof.", slope: "63° at the sides, 18° on top", cover: "metal", colour: "red", classic: true },
  pyramid: { label: "Pyramid", note: "Four slopes that meet at one point. It suits a square house best.", slope: "34°", cover: "shingles", colour: "blue", classic: true },
  saltbox: { label: "Saltbox", note: "A short steep slope on one side and a long gentle one on the other.", slope: "40° and 18°", cover: "shingles", colour: "grey", classic: true },
  clerestory: { label: "Clerestory", note: "A raised middle with a row of windows, which brings daylight deep into the house.", slope: "34° and 18°", cover: "metal", colour: "green" },
  jerkinhead: { label: "Jerkinhead", note: "A gable roof with its two points cut back, so the wind has less to catch.", slope: "23°", cover: "tiles", colour: "clay", classic: true },
  butterfly: { label: "Butterfly", note: "Two slopes that fall to the middle, which makes rainwater easy to collect.", slope: "18°", cover: "metal", colour: "grey" },
  bonnet: { label: "Bonnet", note: "Steeper on top, then gentle at the edge to cover a veranda all the way round.", slope: "27° on top, 14° over the veranda", cover: "shingles", colour: "sand", classic: true },
  m: { label: "M roof", note: "Two gable roofs side by side, with a gutter between them.", slope: "27°", cover: "shingles", colour: "brown" },
  shed: { label: "Shed", note: "One single slope from the high side to the low side. A simple roof to build.", slope: "14°", cover: "metal", colour: "grey" },
  flat: { label: "Flat", note: "Looks level, with a slight fall so that rain runs off.", slope: "5° or less", cover: "plain", colour: "grey" },
  arched: { label: "Arched", note: "A curved roof of bent metal sheets, with a high ceiling under it.", slope: "Curved", cover: "metal", colour: "copper" },
};

export const COVERS: Record<Cover, string> = { tiles: "Tiles", metal: "Metal sheets", shingles: "Shingles", plain: "Plain", planted: "Planted, with solar" };

export const ROOF_COLOURS: Record<RoofColour, { label: string; color: string }> = {
  clay: { label: "Clay", color: "#a4553c" },
  charcoal: { label: "Charcoal", color: "#3d4044" },
  brown: { label: "Brown", color: "#6f4a38" },
  grey: { label: "Grey", color: "#8a9095" },
  blue: { label: "Blue", color: "#46698a" },
  green: { label: "Green", color: "#3a6b4c" },
  red: { label: "Red", color: "#9c2f2c" },
  copper: { label: "Copper", color: "#b26a47" },
  sand: { label: "Sand", color: "#b98d5b" },
};

/** Tiles need a slope of about 17° or more to keep rain out, and they can't follow a curve */
export const coversFor = (roof: Roof): Cover[] =>
  roof === "flat" ? ["plain", "planted"] : roof === "arched" ? ["metal"] : roof === "shed" || roof === "bonnet" ? ["metal", "shingles"] : ["tiles", "metal", "shingles"];

export const coverOf = ({ roof, cover }: RoofChoice): Cover => (cover && coversFor(roof).includes(cover) ? cover : ROOFS[roof].cover);
export const colourOf = ({ roof, roofColour }: RoofChoice): RoofColour => roofColour ?? ROOFS[roof].colour;

/** For example "hip, clay tiles" */
export const roofInWords = (choice: RoofChoice) => {
  const name = ROOFS[choice.roof].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  if (choice.roof === "flat") return coverOf(choice) === "planted" ? "flat, planted, with solar panels" : "flat";
  return `${name}, ${ROOF_COLOURS[colourOf(choice)].label.toLowerCase()} ${COVERS[coverOf(choice)].toLowerCase()}`;
};

export const isRoofChoice = (v: unknown): v is RoofChoice => {
  const r = v as RoofChoice;
  return !!r && r.roof in ROOFS && (r.cover === undefined || r.cover in COVERS) && (r.roofColour === undefined || r.roofColour in ROOF_COLOURS);
};
