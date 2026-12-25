import house from "@/assets/property-visualization.jpg";
import tower from "@/assets/style/tower.jpg";
import type { Sale } from "@/lib/sales";

/** Example pictures, until listings have photos of their own */
export const salePicture = (s: Sale) => (s.kind === "stand" ? `${import.meta.env.BASE_URL}3d/site.webp` : s.tenure === "sectional" ? tower : house);

const size = (n: number) => `${n.toLocaleString("en-US")} m²`;
export const saleFacts = (s: Sale) =>
  s.kind === "stand" ? `${size(s.land)} of land` : `${s.beds} bed, ${s.baths} bath, ${size(s.area)}${s.land ? ` on ${size(s.land)}` : ""}`;
