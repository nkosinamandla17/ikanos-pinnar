import { guessKinds, inFeet, middleOf, moved, movedPlot, roomsOf, shapeOf, type FloorPlan, type HousePlan } from "@/lib/floor-plan";

/** Every floor in feet around the middle of the house, with its rooms and size */
export const builtFloors = (floors: FloorPlan[]) => {
  const laid = floors.map((f) => inFeet(f));
  const [cx, cy] = middleOf(laid.flat());
  return laid.map((list, f) => {
    const walls = moved(list, [-cx, -cy]);
    const { feet, at, names } = floors[f];
    const shape = shapeOf(walls);
    const found = roomsOf(shape);
    const guesses = guessKinds(shape, found, walls, f > 0);
    const spots = names.map((n) => ({ ...n, room: found.ids[Math.floor((n.y * feet + at[1] - cy - shape.y0) / shape.cell) * shape.w + Math.floor((n.x * feet + at[0] - cx - shape.x0) / shape.cell)] }));
    const rooms = found.rooms.map((r, i) => ({ ...r, kind: spots.find((s) => s.room === r.id)?.kind ?? guesses[i] }));
    return { walls, rooms, shape, area: shape.inside, toPicture: (x: number, y: number) => ({ x: (x + cx - at[0]) / feet, y: (y + cy - at[1]) / feet }) };
  });
};
/** The stand around the middle of the house, where its built floors are */
export const builtPlot = ({ floors, plot }: HousePlan) => {
  if (!plot) return undefined;
  const [x, y] = middleOf(floors.flatMap(inFeet));
  return movedPlot(plot, [-x, -y]);
};
export type BuiltFloor = ReturnType<typeof builtFloors>[number];

/** What the 3D house needs to know of each floor */
export const roomSpots = (built: BuiltFloor[]) => built.map(({ walls, rooms }) => ({ walls, rooms: rooms.map(({ x, y, kind }) => ({ x, y, kind })) }));
