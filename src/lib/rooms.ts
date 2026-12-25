import type { Room, RoomKind, Unit } from "@/lib/property";
import { FURNITURE, boxOf, doorAt, fits, intoRoom, type Design, type Item, type Kind } from "@/lib/tour";
import { toFeet } from "@/lib/units";

export const ROOM_KINDS: Record<RoomKind, string> = { open: "Living area", living: "Living room", kitchen: "Kitchen", bedroom: "Bedroom", bathroom: "Bathroom" };

export interface TourRoom {
  id: string;
  label: string;
  room: Room;
  /** Nobody has measured it: the size is a guess from the number of bedrooms and bathrooms */
  estimated?: boolean;
}

const guess = (kind: RoomKind, nth: number) => {
  const [w, d] = kind === "bathroom" ? [2.4, 2.6] : nth === 0 ? [4, 3.8] : [3.4, 3.2];
  return { kind, w: toFeet(w), d: toFeet(d) };
};
export const guessRooms = ({ beds, baths }: Pick<Unit, "beds" | "baths">) => [
  ...Array.from({ length: Math.ceil(beds) }, (_, i) => guess("bedroom", i)),
  ...Array.from({ length: Math.ceil(baths) }, (_, i) => guess("bathroom", i)),
];

/** Every room of a home, the main one first. Rooms the manager hasn't measured are guessed. */
export const roomsOf = (unit: Pick<Unit, "room" | "beds" | "baths">): TourRoom[] => {
  const { w, d, h, more } = unit.room;
  const list = more ?? guessRooms(unit);
  const main: RoomKind = list.some((r) => r.kind === "kitchen") ? "living" : "open";
  const seen: Partial<Record<RoomKind, number>> = {};
  return [
    { id: "main", label: ROOM_KINDS[main], room: { w, d, h, kind: main } },
    ...list.map((r) => {
      const n = (seen[r.kind] = (seen[r.kind] ?? 0) + 1);
      const alone = list.filter((o) => o.kind === r.kind).length === 1;
      return { id: `${r.kind}-${n}`, label: alone ? ROOM_KINDS[r.kind] : `${ROOM_KINDS[r.kind]} ${n}`, room: { w: r.w, d: r.d, h, kind: r.kind }, estimated: !more };
    }),
  ];
};

/* ---------- Furniture each room opens with ---------- */

const FINISHES: Record<RoomKind, Omit<Design, "items">> = {
  open: { wall: "greige", floor: "marble", cabinet: "grey" },
  living: { wall: "greige", floor: "marble", cabinet: "grey" },
  kitchen: { wall: "white", floor: "stone", cabinet: "black" },
  bedroom: { wall: "slate", floor: "oak", cabinet: "grey" },
  bathroom: { wall: "white", floor: "stone", cabinet: "grey" },
};

/** A layout to start from. Pieces that don't fit the room are left out. */
export const starter = (room: Room): Design => {
  const kind = room.kind ?? "open";
  const { w, d } = room;
  const items: Item[] = [];
  const put = (piece: Kind, x: number, z: number, turn: Item["turn"] = 0) => {
    const item = intoRoom({ id: `start-${items.length}`, kind: piece, x, z, turn }, room);
    const b = boxOf(item);
    // Leave space to open the door
    const atDoor = !FURNITURE[piece].flat && !FURNITURE[piece].hangs && b.x1 > doorAt(room) - 1.5 && b.z1 > d / 2 - 3;
    if (atDoor || !fits(item, items, room)) return false;
    items.push(item);
    return true;
  };
  /** Back against a wall, as near as possible to a point along it */
  const against = (wall: "back" | "right" | "left", piece: Kind, along: number) => {
    const half = FURNITURE[piece].d / 2;
    for (let step = 0; step <= 16; step++) {
      const at = along + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.5;
      if (wall === "back" ? put(piece, at, half - d / 2) : wall === "right" ? put(piece, w / 2 - half, at, 1) : put(piece, half - w / 2, at, 3)) return items.at(-1)!;
    }
    return null;
  };

  if (kind === "open" || kind === "living") {
    const tv = against("right", "tv", -d / 2 + 5);
    const z = tv?.z ?? 0;
    const sofa = Math.max(w / 2 - 11, -w / 2 + (kind === "open" ? 4 : 1.5));
    put("rug", w / 2 - 6.4, z, 1);
    put("sofa", sofa, z, 3);
    put("coffee", w / 2 - 6, z);
    if (kind === "open" && put("table", -w / 2 + 4.2, d / 2 - 2.9)) for (const s of [-1, 1]) { put("chair", -w / 2 + 4.2 + s * 1.2, d / 2 - 5.2); put("chair", -w / 2 + 4.2 + s * 1.2, d / 2 - 0.75, 2); }
    if (kind === "living") against("left", "bookcase", -d / 2 + 2);
    put("plant", w / 2 - 1, -d / 2 + 1);
  }
  if (kind === "kitchen") {
    against("right", "fridge", -d / 2 + 1.5);
    against("right", "laundry", -d / 2 + 5);
    if (w >= 13) put("island", -w / 2 + 6.5, -d / 2 + 4, 1);
    if (put("table", 0.5, d / 2 - 4.5, 0)) for (const s of [-1, 1]) { put("chair", 0.5 + s * 1.2, d / 2 - 6.8); put("chair", 0.5 + s * 1.2, d / 2 - 2.2, 2); }
  }
  if (kind === "bedroom") {
    const bed = against("left", "bed", -0.5);
    if (bed) { put("nightstand", -w / 2 + 0.8, bed.z - 3.4, 3); put("nightstand", -w / 2 + 0.8, bed.z + 3.4, 3); }
    against("right", "wardrobe", -d / 2 + 4);
    put("rug", -w / 2 + 6, bed?.z ?? 0, 1);
    put("aircon", 0, d / 2, 2);
  }
  if (kind === "bathroom") {
    put("shower", w / 2 - 1.65, -d / 2 + 1.65, 1);
    against("left", "basin", 0.5);
    if (!against("back", "toilet", -w / 2 + 1)) against("left", "toilet", d / 2 - 1);
  }
  return { ...FINISHES[kind], items };
};
