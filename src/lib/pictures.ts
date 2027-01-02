/** Photos of the demo, kept apart from the other data in this browser because they are large */
const KEY = "ikainos-pictures-1";
type Shelf = Record<string, string>;

const read = (): Shelf => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" ? saved as Shelf : {};
  } catch {
    return {};
  }
};

/** Throws when the browser has no room left */
export const keepPicture = (id: string, src: string) => localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: src }));
/** Empties the shelf, or fills it again. Answers with what was on it, for an undo. */
export const swapPictures = (next: Shelf = {}) => {
  const old = read();
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Blocked: nothing was kept. */ }
  return old;
};

/** Photos for the made-up people and builds of the demo. public/samples/README.txt says who took them. */
const SAMPLES: Record<string, string> = {
  1: "slab", 2: "bricks", 3: "walls", blocks: "blocks", house: "house", storeys: "storeys", board: "board", lamp: "lamp", basin: "basin", tank: "tank",
};
/** Someone else's work, so the page has to say that it is a sample */
export const isSamplePicture = (id: string) => id.startsWith("sample-");

export const demoPicture = (id: string): string | null => {
  if (!isSamplePicture(id)) return read()[id] ?? null;
  const name = SAMPLES[id.slice(7)];
  return name ? `${import.meta.env.BASE_URL}samples/${name}.webp` : null;
};
