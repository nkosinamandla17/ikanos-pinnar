/** Prices in US dollars for the list of materials. Each one says where it was seen and when, so anyone can check it. */

interface Source { name: string; on: string; url: string; note?: string }
export const SOURCES = {
  halsteds: { name: "Halsteds online shop, Harare", on: "2026-12-31", url: "https://halsteds.co.zw/mazorodze/" },
  propzone: { name: "Propertyzone, cost of a 130 m² house in Harare", on: "2026-11-09", url: "https://www.propzone.co.zw/en/knowledge-base/building-design-property-value/3-bedroom-house-construction-cost-zimbabwe/", note: "We use the middle of its price ranges, or a figure inside them." },
  index: { name: "Construction Zimbabwe, average prices in Harare", on: "2026-11-10", url: "https://construction.co.zw/" },
  zbms: { name: "Zimbabwe Building Materials Suppliers, Belvedere", on: "2026-12-31", url: "https://www.zbms.co.zw/product-tag/tile/", note: "The shop doesn't say when it last changed this price." },
  union: { name: "Union Hardware, Harare", on: "2026-12-31", url: "https://unionhardware.co.zw/product-category/tiles-flooring/tiles-for-sale-in-zimbabwe/cladding/" },
  none: { name: "No price found in Zimbabwe", on: "2026-12-31", url: "", note: "For shingles we use the price of roof tiles. Ask a supplier, then type in the real one." },
} satisfies Record<string, Source>;
export type SourceId = keyof typeof SOURCES;
export const sourceOf = (id: SourceId): Source => SOURCES[id];

interface Price {
  label: string;
  /** What one of them is */
  unit: string;
  usd: number;
  from: SourceId;
  /** Fitted by a tradesperson, work included. These follow the finish quality; materials for the shell don't. */
  fitted?: true;
}
const LIST = {
  cement: { label: "Cement", unit: "50 kg bag", usd: 12.5, from: "propzone" },
  bricks: { label: "Common bricks", unit: "1,000", usd: 118, from: "propzone" },
  face: { label: "Face bricks", unit: "1,000", usd: 240, from: "index" },
  river: { label: "River sand", unit: "m³", usd: 14, from: "propzone" },
  pit: { label: "Pit sand", unit: "m³", usd: 11, from: "propzone" },
  stone: { label: "Crushed stone", unit: "m³", usd: 30, from: "propzone" },
  mesh: { label: "Steel mesh for the floor slab", unit: "sheet, 2.4 × 6 m", usd: 40.58, from: "halsteds" },
  y12: { label: "Steel bars, 12 mm", unit: "bar, 6 m", usd: 5.07, from: "halsteds" },
  r6: { label: "Steel bars, 6 mm", unit: "bar, 6 m", usd: 1.86, from: "halsteds" },
  brickforce: { label: "Brickforce", unit: "roll, 20 m", usd: 1.98, from: "halsteds" },
  dpc: { label: "Damp course", unit: "roll, 20 m", usd: 3.22, from: "halsteds" },
  plastic: { label: "Plastic sheet under the slab", unit: "roll, 2 × 100 m", usd: 107, from: "halsteds" },
  timber: { label: "Roof timber, 38 × 114 mm", unit: "m", usd: 3.2, from: "index" },
  sheets: { label: "Coloured IBR roof sheets, 0.4 mm", unit: "sheet, 3.6 m", usd: 28.41, from: "halsteds" },
  ridge: { label: "Ridge caps", unit: "2.4 m", usd: 9.47, from: "halsteds" },
  tiles: { label: "Concrete roof tiles", unit: "tile", usd: 1.1, from: "zbms" },
  shingles: { label: "Shingles", unit: "m²", usd: 12, from: "none" },
  sealer: { label: "Waterproof roof paint", unit: "20 litres", usd: 168.55, from: "halsteds" },
  ceiling: { label: "Ceiling boards", unit: "board, 5.8 m", usd: 12.19, from: "halsteds" },
  paint: { label: "Paint", unit: "20 litres", usd: 38.01, from: "halsteds" },
  cladding: { label: "Slate wall tiles", unit: "box, 0.81 m²", usd: 34.02, from: "union" },
  boards: { label: "Timber boards for the outside walls", unit: "m", usd: 3.2, from: "index" },
  windows: { label: "Windows with glass and burglar bars, fitted", unit: "m²", usd: 150, from: "propzone", fitted: true },
  doorOut: { label: "Outside security doors, fitted", unit: "door", usd: 425, from: "propzone", fitted: true },
  doorIn: { label: "Inside doors, fitted", unit: "door", usd: 230, from: "propzone", fitted: true },
  floor: { label: "Floor tiles, laid", unit: "m²", usd: 29, from: "propzone", fitted: true },
  kitchen: { label: "Kitchen units with top and sink, fitted", unit: "m", usd: 1500, from: "propzone", fitted: true },
  bath: { label: "Bathroom with geyser, fitted", unit: "bathroom", usd: 1900, from: "propzone", fitted: true },
  power: { label: "Wiring, lights and plugs", unit: "m² of floor", usd: 42, from: "propzone", fitted: true },
  pipes: { label: "Water pipes and drains", unit: "m² of floor", usd: 29, from: "propzone", fitted: true },
  outside: { label: "Paths and rain drains around the house", unit: "m² of ground floor", usd: 15, from: "propzone" },
} satisfies Record<string, Price>;
export type PriceId = keyof typeof LIST;
export const PRICES: Record<PriceId, Price> = LIST;

/** The newest check. Some of the prices are older: each source shows its own date. */
export const PRICES_CHECKED = "2026-12-31";

/** Prices someone got from their own supplier. They win over ours. */
export type OwnPrices = Partial<Record<PriceId, number>>;
export const isOwnPrices = (v: unknown): v is OwnPrices =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.entries(v).every(([k, p]) => k in PRICES && typeof p === "number" && p >= 0 && p < 1e6);
