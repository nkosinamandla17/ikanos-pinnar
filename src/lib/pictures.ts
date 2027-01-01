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

/** The sample photos are drawn: a wall that gets higher */
const drawn = (stage: number) => {
  const rows = [2, 9, 17][stage - 1] ?? 2;
  const bricks = Array.from({ length: rows }, (_, r) => Array.from({ length: 11 }, (_, c) => {
    const x = 60 + c * 46 - (r % 2 ? 23 : 0), y = 330 - r * 14;
    const hole = stage > 1 && r > 6 && r < 15 && c > 3 && c < 7;
    return hole ? "" : `<rect x="${x}" y="${y}" width="44" height="12" fill="${["#a8553a", "#b3603f", "#9c4c34"][(r * 7 + c * 3) % 3]}"/>`;
  }).join("")).join("");
  const lintel = rows > 15 ? '<rect x="206" y="118" width="170" height="16" fill="#b9b4aa"/>' : "";
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="#cfe0ea"/><rect y="300" width="600" height="100" fill="#b98f63"/><rect x="26" y="344" width="548" height="18" fill="#c9c5bb"/>${bricks}${lintel}<text x="300" y="388" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#2b1c10">Sample picture</text></svg>`)}`;
};

export const demoPicture = (id: string): string | null => (id.startsWith("sample-") ? drawn(Number(id.slice(7))) : read()[id] ?? null);
