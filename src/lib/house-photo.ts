import { WALLS, type Wall } from "@/lib/plan";
import { ROOF_COLOURS, type RoofColour } from "@/lib/roof";

/**
 * Measures a house in a photo. Someone marks its corners and the front door; the rest is the geometry of a camera.
 * Everything happens on the device. All places are parts of the picture, from 0 to 1.
 */

/** One corner of the house: where the wall meets the ground and where it meets the roof */
export interface Post { x: number; top: number; foot: number }
export interface Marks {
  /** Left to right: two when only the front shows, three when a side shows too */
  posts: Post[];
  door: Post | null;
  floors: number;
}
export interface Measured { /** Metres */ width: number; /** Null when no side of the house shows */ depth: number | null; height: number; /** The front is the part to the right of the middle corner */ frontRight: boolean }

/** An ordinary front door with its frame */
export const DOOR = 2.032;
/** From the ground to the edge of the roof, when no door shows */
export const STOREY = 2.9;
/** A phone without zoom sees about as wide as a 28 mm lens on film of 36 mm */
const LENS = 28 / 36;

export const START: Marks = { posts: [{ x: 0.14, top: 0.38, foot: 0.74 }, { x: 0.86, top: 0.38, foot: 0.74 }], door: { x: 0.5, top: 0.52, foot: 0.74 }, floors: 1 };

const isPost = (v: unknown): v is Post => { const p = v as Post; return !!p && [p.x, p.top, p.foot].every((n) => Number.isFinite(n) && n >= 0 && n <= 1); };
export const isMarks = (v: unknown): v is Marks => { const m = v as Marks; return !!m && Array.isArray(m.posts) && (m.posts.length === 2 || m.posts.length === 3) && m.posts.every(isPost) && (m.door === null || isPost(m.door)) && [1, 2, 3].includes(m.floors); };

/** The height of the wall in the picture at a place between two corners. Its top and foot are straight lines there too. */
const wallAt = (a: Post, b: Post, x: number) => { const k = b.x === a.x ? 0 : Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))); return a.foot - a.top + (b.foot - b.top - (a.foot - a.top)) * k; };

/** Null when the marks can't be a house, for example with a corner upside down */
export const measure = ({ posts, door, floors }: Marks, w: number, h: number): Measured | null => {
  const list = [...posts].sort((a, b) => a.x - b.x);
  if (list.some((p) => p.foot - p.top < 0.02) || list.some((p, i) => i && p.x - list[i - 1].x < 0.02) || (door && door.foot - door.top < 0.01)) return null;
  const inside = (i: number) => !!door && door.x >= list[i].x && door.x <= list[i + 1].x;
  // The front is the part with the door. Without one, it's the wider part.
  const spans = list.slice(1).map((p, i) => p.x - list[i].x);
  const front = list.length === 2 ? 0 : inside(1) ? 1 : inside(0) ? 0 : spans[1] > spans[0] ? 1 : 0;
  const height = door ? (DOOR * wallAt(list[front], list[front + 1], door.x)) / (door.foot - door.top) : floors * STOREY;
  const focal = LENS * Math.max(w, h);
  // Every corner is equally high, so a shorter one is further away
  const spots = list.map((p) => { const tall = (p.foot - p.top) * h; return [((p.x - 0.5) * w * height) / tall, (focal * height) / tall]; });
  const long = (i: number) => Math.hypot(spots[i + 1][0] - spots[i][0], spots[i + 1][1] - spots[i][1]);
  const size = { width: long(front), depth: list.length === 3 ? long(1 - front) : null, height, frontRight: front === 1 };
  return Number.isFinite(size.width) && size.width > 2 && size.width < 80 ? size : null;
};

type Colour = [number, number, number];
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const typical = (list: Colour[]): Colour => [0, 1, 2].map((i) => middle(list.map((c) => c[i]))) as Colour;
const apart = (a: Colour, b: Colour) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ofHex = (hex: string): Colour => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Colour;
/** Sun and shade make the same colour lighter or darker, so a little of that hardly counts */
const unlike = (c: Colour, to: Colour) => Math.min(...[0.75, 0.85, 0.95, 1, 1.1, 1.2, 1.3].map((k) => apart(c.map((v) => v * k) as Colour, to) + 45 * Math.abs(Math.log(k))));
const nearest = <K extends string>(c: Colour, among: Record<K, { color: string }>) => (Object.keys(among) as K[]).sort((a, b) => unlike(c, ofHex(among[a].color)) - unlike(c, ofHex(among[b].color)))[0];
/** The lighter half of what is there: walls in the sun, without windows and shade */
const lit = (list: Colour[]) => [...list].sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2]).slice(0, Math.ceil(list.length / 2));

/** What the walls and the roof look most like. `data` is a small copy of the picture, four numbers for each point. */
export const coloursOf = (data: Uint8ClampedArray, w: number, h: number, { posts }: Marks): { wall: Wall; /** Null for a flat roof, where the sky starts right above the walls */ roof: RoofColour | null } => {
  const list = [...posts].sort((a, b) => a.x - b.x);
  const [left, right] = [list[0], list.at(-1)!];
  const pick = (from: number, to: number) => {
    const out: Colour[] = [];
    for (let x = Math.ceil((left.x + 0.02) * w); x < (right.x - 0.02) * w; x++) {
      const at = list.findIndex((p, i) => i > 0 && x / w <= p.x), [a, b] = [list[Math.max(1, at) - 1], list[Math.max(1, at)]];
      const k = (x / w - a.x) / (b.x - a.x), top = a.top + (b.top - a.top) * k, tall = wallAt(a, b, x / w);
      for (let y = Math.round((top + tall * from) * h); y < (top + tall * to) * h; y++) if (y >= 0 && y < h) { const i = (y * w + x) * 4; out.push([data[i], data[i + 1], data[i + 2]]); }
    }
    return out;
  };
  const sky = typical(Array.from({ length: w }, (_, x) => [data[x * 4], data[x * 4 + 1], data[x * 4 + 2]] as Colour));
  const above = pick(-0.3, -0.08);
  const roof = above.length ? typical(above) : sky;
  return { wall: nearest(typical(lit(pick(0.1, 0.85))), WALLS), roof: apart(roof, sky) < 45 ? null : nearest(roof, ROOF_COLOURS) };
};
