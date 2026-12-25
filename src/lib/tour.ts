import type { Room, RoomKind } from "@/lib/property";

interface Piece {
  label: string;
  w: number;
  d: number;
  h: number;
  group: "Living" | "Kitchen and laundry" | "Bedroom" | "Bathroom";
  /** Lies flat, so other pieces can stand on it */
  flat?: true;
  /** Hangs on a wall with its bottom this high, above floor-standing pieces */
  hangs?: number;
  /** L-shaped: how deep its back and its left arm are. The rest of its box is free floor. */
  corner?: readonly [back: number, left: number];
}
/** Real sizes in feet. "front" of each piece faces +z before turning. */
const PIECES = {
  sofa: { label: "Sofa", w: 7, d: 3, h: 2.6, group: "Living" },
  sectional: { label: "Corner sofa", w: 9.5, d: 7, h: 2.6, group: "Living", corner: [3.1, 3.1] },
  armchair: { label: "Curved armchair", w: 3, d: 3, h: 2.5, group: "Living" },
  coffee: { label: "Marble coffee table", w: 3.2, d: 3.2, h: 1.35, group: "Living" },
  tv: { label: "65-inch TV and console", w: 7, d: 1.4, h: 5.6, group: "Living" },
  lamp: { label: "Floor lamp", w: 1.5, d: 1.5, h: 5.2, group: "Living" },
  bookcase: { label: "Lit bookcase", w: 3, d: 1, h: 6.8, group: "Living" },
  plant: { label: "Palm in gold pot", w: 2, d: 2, h: 5, group: "Living" },
  rug: { label: "Rug", w: 9, d: 6, h: 0.05, group: "Living", flat: true },
  art: { label: "Framed art", w: 3, d: 0.15, h: 3.6, group: "Living", hangs: 3.9 },
  prints: { label: "Three gold prints", w: 5.6, d: 0.15, h: 2.4, group: "Living", hangs: 4.4 },
  aircon: { label: "Air conditioner", w: 2.9, d: 0.75, h: 1, group: "Living", hangs: 6.7 },
  desk: { label: "Standing desk", w: 4, d: 2, h: 2.5, group: "Living" },
  purifier: { label: "Air purifier", w: 1, d: 1, h: 2.2, group: "Living" },
  vacuum: { label: "Robot vacuum", w: 1.3, d: 1.9, h: 1.55, group: "Living" },
  island: { label: "Marble island", w: 6.5, d: 3, h: 3.05, group: "Kitchen and laundry" },
  table: { label: "Dining table", w: 5, d: 3, h: 2.5, group: "Kitchen and laundry" },
  chair: { label: "Dining chair", w: 1.5, d: 1.5, h: 2.7, group: "Kitchen and laundry" },
  fridge: { label: "Smart refrigerator", w: 3, d: 2.75, h: 5.8, group: "Kitchen and laundry" },
  stove: { label: "Induction stove", w: 2.5, d: 2.25, h: 3, group: "Kitchen and laundry" },
  dishwasher: { label: "Dishwasher", w: 2, d: 2.1, h: 2.9, group: "Kitchen and laundry" },
  laundry: { label: "Washer-dryer", w: 2.4, d: 2.7, h: 3.9, group: "Kitchen and laundry" },
  bed: { label: "Queen bed", w: 5, d: 6.75, h: 3.9, group: "Bedroom" },
  nightstand: { label: "Nightstand", w: 1.6, d: 1.6, h: 1.8, group: "Bedroom" },
  wardrobe: { label: "Lit wardrobe", w: 8, d: 2, h: 7.6, group: "Bedroom" },
  dressing: { label: "Dressing table", w: 4, d: 2.6, h: 6.8, group: "Bedroom" },
  basin: { label: "Vanity and mirror", w: 4, d: 1.9, h: 6.6, group: "Bathroom" },
  toilet: { label: "Toilet", w: 1.35, d: 2.35, h: 2.6, group: "Bathroom" },
  shower: { label: "Corner shower", w: 3.3, d: 3.3, h: 6.9, group: "Bathroom" },
} as const satisfies Record<string, Piece>;
export type Kind = keyof typeof PIECES;
export const FURNITURE: Record<Kind, Piece> = PIECES;
export const KINDS = Object.keys(PIECES) as Kind[];
export const GROUPS = (["Living", "Kitchen and laundry", "Bedroom", "Bathroom"] as const).map((label) => ({ label, kinds: KINDS.filter((k) => FURNITURE[k].group === label) }));

export const WALL_PAINTS = { greige: ["Greige", "#d6cec6"], white: ["White", "#f4f1ea"], sage: ["Sage", "#a9b8a0"], clay: ["Clay", "#cf9c80"], slate: ["Slate", "#7f929e"] } as const;
export const FLOORS = { marble: ["White marble", "#eeeeec"], stone: ["Grey marble", "#8e9194"], oak: ["Oak", "#c79a63"], walnut: ["Walnut", "#76503a"], tile: ["Tile", "#d3d2cc"], carpet: ["Carpet", "#a69b90"] } as const;
export const CABINETS = { grey: ["Grey", "#8b8e90"], black: ["Black", "#1d1f21"], cream: ["Cream", "#e9e0cd"], navy: ["Navy", "#1f2f4d"], green: ["Green", "#4c6350"], wood: ["Wood", "#a9764a"] } as const;

export interface Item { id: string; kind: Kind; /** Centre, in feet from the middle of the room */ x: number; z: number; turn: 0 | 1 | 2 | 3 }
export interface Design { items: Item[]; wall: keyof typeof WALL_PAINTS; floor: keyof typeof FLOORS; cabinet: keyof typeof CABINETS }

export const MAX_ITEMS = 30;
/** Smallest side of a room, in feet: 1.8 m */
export const MIN_ROOM = 5.9;

/** The back window: its middle and size. Bathrooms have a small one, high up. */
export const windowOf = ({ w, h, kind }: Room) =>
  kind === "bathroom" ? { x: 0, y: Math.min(6, h - 1.6), w: 2.6, h: 2, bare: true } : { x: Math.max(0, Math.min(1, w / 2 - 4.2)), y: Math.min(5, h - 2.7), w: Math.min(5, w - 3), h: 4.2, bare: false };

/** Kitchen counter along the left wall, starting at the back corner */
export const kitchen = (room: Room) => ({ w: 2, d: Math.max(3, Math.min(8, room.d - 5)), h: 3 });
/** Rooms with a counter. Tours from before there was a choice of rooms are all of this sort. */
export const hasKitchen = ({ kind = "open" }: Room) => kind === "open" || kind === "kitchen";
/** Middle of the door in the front wall */
export const doorAt = (room: Room) => Math.max(0, room.w / 2 - 3);

interface Box { x0: number; x1: number; z0: number; z1: number }
export const boxOf = (i: Pick<Item, "kind" | "x" | "z" | "turn">): Box => {
  const f = FURNITURE[i.kind];
  const [w, d] = i.turn % 2 ? [f.d, f.w] : [f.w, f.d];
  return { x0: i.x - w / 2, x1: i.x + w / 2, z0: i.z - d / 2, z1: i.z + d / 2 };
};
/** The parts of the floor a piece really covers */
const partsOf = (i: Pick<Item, "kind" | "x" | "z" | "turn">): Box[] => {
  const { w, d, corner } = FURNITURE[i.kind];
  if (!corner) return [boxOf(i)];
  const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i.turn];
  return [[-w / 2, w / 2, -d / 2, -d / 2 + corner[0]], [-w / 2, -w / 2 + corner[1], -d / 2, d / 2]].map(([x0, x1, z0, z1]) => {
    const [ax, bx] = [i.x + x0 * c - z0 * s, i.x + x1 * c - z1 * s];
    const [az, bz] = [i.z + x0 * s + z0 * c, i.z + x1 * s + z1 * c];
    return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
  });
};
const layer = (kind: Kind) => (FURNITURE[kind].flat ? "flat" : FURNITURE[kind].hangs ? "wall" : "floor");
const EPS = 1e-6;
const overlap = (a: Box, b: Box) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;

/** True when the piece is inside the walls and touches nothing else */
export const fits = (item: Item, items: Item[], room: Room) => {
  const b = boxOf(item);
  if (b.x0 < -room.w / 2 - EPS || b.x1 > room.w / 2 + EPS || b.z0 < -room.d / 2 - EPS || b.z1 > room.d / 2 + EPS) return false;
  const { h, hangs = 0 } = FURNITURE[item.kind];
  if (h + hangs > room.h) return false;
  const k = kitchen(room);
  const window = windowOf(room);
  const door = doorAt(room);
  const parts = partsOf(item);
  const hits = (other: Box) => parts.some((p) => overlap(p, other));
  if (hasKitchen(room) && hits({ x0: -room.w / 2, x1: -room.w / 2 + k.w, z0: -room.d / 2, z1: -room.d / 2 + k.d })) return false;
  // Nothing hangs across the window and its curtains, or over the door
  if (hangs && (hits({ x0: window.x - window.w / 2 - 1.5, x1: window.x + window.w / 2 + 1.5, z0: -room.d / 2, z1: -room.d / 2 + 0.1 }) || hits({ x0: door - 1.8, x1: door + 1.8, z0: room.d / 2 - 0.1, z1: room.d / 2 }))) return false;
  return items.every((o) => o.id === item.id || layer(o.kind) !== layer(item.kind) || !partsOf(o).some(hits));
};

/** Turns a hanging piece to face away from the wall it's nearest to, and puts it there */
const ontoWall = (item: Item, room: Room): Item => {
  const gaps = [item.z + room.d / 2, room.w / 2 - item.x, room.d / 2 - item.z, item.x + room.w / 2];
  const turn = gaps.indexOf(Math.min(...gaps)) as Item["turn"];
  const half = FURNITURE[item.kind].d / 2;
  const [x, z] = [[item.x, half - room.d / 2], [room.w / 2 - half, item.z], [item.x, room.d / 2 - half], [half - room.w / 2, item.z]][turn];
  return { ...item, turn, x, z };
};

/** Keeps the piece inside the walls and lines it up to 3 inches */
export const intoRoom = (item: Item, room: Room): Item => {
  if (FURNITURE[item.kind].hangs) {
    const { w } = FURNITURE[item.kind];
    const along = (v: number, size: number) => Math.max(w / 2 - size / 2, Math.min(size / 2 - w / 2, Math.round(v * 4) / 4));
    const on = ontoWall(item, room);
    return on.turn % 2 ? { ...on, z: along(on.z, room.d) } : { ...on, x: along(on.x, room.w) };
  }
  const b = boxOf({ ...item, x: 0, z: 0 });
  const place = (v: number, half: number, size: number) => {
    const limit = Math.max(0, size / 2 - half);
    return Math.min(limit, Math.max(-limit, Math.round(v * 4) / 4));
  };
  return { ...item, x: place(item.x, b.x1, room.w), z: place(item.z, b.z1, room.d) };
};

/** Free spot nearest the middle of the room, turning the piece if needed. Null when there is none. */
export const findSpot = (kind: Kind, items: Item[], room: Room, id: string): Item | null => {
  let best: Item | null = null;
  let bestDistance = Infinity;
  for (const turn of [0, 1] as const) {
    for (let x = -room.w / 2; x <= room.w / 2; x += 0.5) {
      for (let z = -room.d / 2; z <= room.d / 2; z += 0.5) {
        const distance = Math.hypot(x, z) + turn * 0.1;
        const item = FURNITURE[kind].hangs ? intoRoom({ id, kind, x, z, turn }, room) : { id, kind, x, z, turn };
        if (distance < bestDistance && fits(item, items, room)) { best = item; bestDistance = distance; }
      }
    }
  }
  return best;
};

/* ---------- Share links ---------- */

export interface SharedTour { name: string; room: Room; /** Which room of the home, such as bedroom-2 */ id?: string; design: Design }

/** The whole tour travels in the link, so it opens on any device without an account */
export const encodeTour = ({ name, room, id = "main", design }: SharedTour) =>
  new URLSearchParams({
    n: name, o: id, k: room.kind ?? "open", r: [room.w, room.d, room.h].join("x"), m: [design.wall, design.floor, design.cabinet].join("."),
    i: design.items.map((i) => [i.kind, i.x, i.z, i.turn].join("_")).join("~"),
  }).toString();

export const decodeTour = (text: string): SharedTour | null => {
  const q = new URLSearchParams(text);
  const size = (q.get("r") ?? "").split("x").map(Number);
  if (size.length !== 3 || !size.slice(0, 2).every((v) => v >= MIN_ROOM && v <= 60) || !(size[2] >= 7 && size[2] <= 20)) return null;
  const kind = q.get("k") ?? "open";
  const id = q.get("o") ?? "main";
  if (!["open", "living", "kitchen", "bedroom", "bathroom"].includes(kind) || !/^(main|[a-z]+-\d{1,2})$/.test(id)) return null;
  const room: Room = { w: size[0], d: size[1], h: size[2], kind: kind as RoomKind };
  const [wall, floor, cabinet] = (q.get("m") ?? "").split(".");
  if (!Object.hasOwn(WALL_PAINTS, wall) || !Object.hasOwn(FLOORS, floor ?? "") || !Object.hasOwn(CABINETS, cabinet ?? "")) return null;
  const items: Item[] = [];
  for (const [n, part] of (q.get("i") ?? "").split("~").filter(Boolean).slice(0, MAX_ITEMS).entries()) {
    const [kind, x, z, turn] = part.split("_");
    if (!Object.hasOwn(FURNITURE, kind) || !["0", "1", "2", "3"].includes(turn)) continue;
    const item = { id: `shared-${n}`, kind, x: Number(x), z: Number(z), turn: Number(turn) } as Item;
    if (Number.isFinite(item.x) && Number.isFinite(item.z) && fits(item, items, room)) items.push(item);
  }
  return { name: (q.get("n") ?? "Shared tour").slice(0, 80), room, id, design: { items, wall, floor, cabinet } as Design };
};
