import house480 from "@/assets/web/house-480.webp";
import house800 from "@/assets/web/house-800.webp";
import stand480 from "@/assets/web/stand-480.webp";
import stand800 from "@/assets/web/stand-800.webp";
import stand1200 from "@/assets/web/stand-1200.webp";
import tower480 from "@/assets/web/tower-480.webp";
import tower900 from "@/assets/web/tower-900.webp";
import type { Sale } from "@/lib/sales";

/** Example pictures, until listings have photos of their own. The browser picks the size that fits. */
const PICTURES = {
  stand: { src: stand800, srcSet: `${stand480} 480w, ${stand800} 800w, ${stand1200} 1200w` },
  flat: { src: tower900, srcSet: `${tower480} 480w, ${tower900} 900w` },
  house: { src: house800, srcSet: `${house480} 480w, ${house800} 800w` },
};
export const salePicture = (s: Sale) => PICTURES[s.kind === "stand" ? "stand" : s.tenure === "sectional" ? "flat" : "house"];

const size = (n: number) => `${n.toLocaleString("en-US")} m²`;
export const saleFacts = (s: Sale) =>
  s.kind === "stand" ? `${size(s.land)} of land` : `${s.beds} bed, ${s.baths} bath, ${size(s.area)}${s.land ? ` on ${size(s.land)}` : ""}`;
