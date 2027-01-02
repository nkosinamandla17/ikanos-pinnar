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

/** A wall that gets higher */
const wall = (stage: number) => {
  const rows = [2, 9, 17][stage - 1] ?? 2;
  const bricks = Array.from({ length: rows }, (_, r) => Array.from({ length: 11 }, (_, c) => {
    const x = 60 + c * 46 - (r % 2 ? 23 : 0), y = 330 - r * 14;
    const hole = stage > 1 && r > 6 && r < 15 && c > 3 && c < 7;
    return hole ? "" : `<rect x="${x}" y="${y}" width="44" height="12" fill="${["#a8553a", "#b3603f", "#9c4c34"][(r * 7 + c * 3) % 3]}"/>`;
  }).join("")).join("");
  const lintel = rows > 15 ? '<rect x="206" y="118" width="170" height="16" fill="#b9b4aa"/>' : "";
  return `<rect width="600" height="400" fill="#cfe0ea"/><rect y="300" width="600" height="100" fill="#b98f63"/><rect x="26" y="344" width="548" height="18" fill="#c9c5bb"/>${bricks}${lintel}`;
};
const grid = (across: number, down: number, cell: (c: number, r: number) => string) => Array.from({ length: across * down }, (_, i) => cell(i % across, Math.floor(i / across))).join("");
/** Work that the sample service providers finished */
const WORK: Record<string, () => string> = {
  board: () => `<rect width="600" height="400" fill="#dcd7cc"/><rect x="170" y="50" width="260" height="290" rx="10" fill="#f6f6f4" stroke="#9aa0a3" stroke-width="5"/><rect x="195" y="85" width="210" height="96" fill="#3d4449"/><rect x="195" y="205" width="210" height="96" fill="#3d4449"/>${grid(7, 2, (c, r) => `<rect x="${200 + c * 29}" y="${92 + r * 120}" width="25" height="82" fill="#eceeee"/><rect x="${207 + c * 29}" y="${112 + r * 120}" width="11" height="28" fill="${c === 0 && !r ? "#c0392b" : "#2f6690"}"/>`)}`,
  lamp: () => `<rect width="600" height="400" fill="#e9e1d1"/><rect width="600" height="120" fill="#f8f5ee"/><path d="M300 120v46" stroke="#555" stroke-width="5"/><path d="M235 220a65 54 0 0 1 130 0z" fill="#c98b2b"/><circle cx="300" cy="226" r="17" fill="#fff3b8"/><path d="M235 222 120 400h360L365 222z" fill="#fff3b8" opacity=".55"/><rect x="70" y="262" width="52" height="70" rx="5" fill="#fff" stroke="#b9b4aa" stroke-width="3"/><rect x="86" y="282" width="20" height="30" fill="#ddd"/>`,
  basin: () => `<rect width="600" height="400" fill="#bcd3d3"/>${grid(10, 4, (c, r) => `<rect x="${c * 60 + 2}" y="${r * 60 + 2}" width="56" height="56" fill="#cfe2e1"/>`)}<path d="M300 205v-62q0-26 27-26h22v19h-16q-11 0-11 12v57z" fill="#8a9499"/><path d="M150 205h300q-6 92-96 100H246q-90-8-96-100z" fill="#fff"/><path d="M182 222h236q-12 54-78 58H260q-66-4-78-58z" fill="#e6eceb"/><rect x="268" y="303" width="64" height="97" fill="#f4f7f6"/>`,
  tank: () => `<rect width="600" height="400" fill="#cfe0ea"/><rect y="330" width="600" height="70" fill="#b98f63"/><path d="M210 210v130M390 210v130M210 340 390 212M390 340 210 212" stroke="#5c6468" stroke-width="9"/><rect x="195" y="200" width="210" height="13" fill="#5c6468"/><rect x="215" y="62" width="170" height="138" rx="12" fill="#3f7d4f"/>${grid(1, 5, (_, r) => `<path d="M215 ${86 + r * 24}h170" stroke="#35683f" stroke-width="4"/>`)}<path d="M385 184h72v156" fill="none" stroke="#fff" stroke-width="9"/>`,
  tiles: () => `<rect width="600" height="400" fill="#8d867b"/>${grid(8, 6, (c, r) => `<path d="M${c * 82 - 30 + r * 6} ${r * 70 + 2}h78l6 65h-78z" fill="${["#e7ded0", "#dfd3c1", "#eae3d8"][(c * 2 + r * 5) % 3]}"/>`)}`,
};
/** The sample photos are drawn, and say so */
const drawn = (name: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">${WORK[name]?.() ?? wall(Number(name))}<rect y="368" width="600" height="32" fill="#fff" opacity=".8"/><text x="300" y="390" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#2b1c10">Sample picture</text></svg>`)}`;

export const demoPicture = (id: string): string | null => (id.startsWith("sample-") ? drawn(id.slice(7)) : read()[id] ?? null);
