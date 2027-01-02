export interface View { angle: number; tilt: number; zoom: number }

/** What people can look at in 3D. Only a house on a stand of a known size has the first one. */
export type Seen = "stand" | "outside" | "inside";
export const seenOptions = (stand: boolean): { value: Seen; label: string }[] => (stand
  ? [{ value: "stand", label: "Whole stand" }, { value: "outside", label: "The house" }, { value: "inside", label: "Inside" }]
  : [{ value: "outside", label: "Outside" }, { value: "inside", label: "Inside, roof off" }]);
/** Where each one is seen from at first */
export const VIEWS: Record<Seen, View> = { stand: { angle: 348, tilt: 52, zoom: 1 }, outside: { angle: 335, tilt: 15, zoom: 1 }, inside: { angle: 340, tilt: 52, zoom: 1 } };
