import type { Shape } from "@/lib/floor-plan";

/** An upright rectangle on the ground: left, back, right, front */
export type Area = [x0: number, z0: number, x1: number, z1: number];

/** Straight edges worth keeping: places where a good length of outside wall stands. Small steps in a wall are evened out. */
const edgesOf = (marks: Map<number, number>, near: number, least: number) => {
  const list = [...marks].sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  let rest = list;
  while (rest.length) {
    let [best, at] = [0, 0];
    for (const [v] of rest) { const total = rest.reduce((s, [u, n]) => s + (Math.abs(u - v) <= near / 2 ? n : 0), 0); if (total > best) { best = total; at = v; } }
    if (best < least && out.length > 1) break;
    out.push(at);
    rest = rest.filter(([v]) => Math.abs(v - at) > near);
  }
  return out.sort((a, b) => a - b);
};

/** The building as rectangles: every largest one that fits inside it. Sizes are in feet. */
export const areasOf = ({ x0, y0, cell, w, h, d }: Shape): Area[] => {
  const [across, down] = [new Map<number, number>(), new Map<number, number>()];
  const mark = (to: Map<number, number>, v: number) => to.set(v, (to.get(v) ?? 0) + cell);
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] !== 2;
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) if (inside(x, y) !== inside(x - 1, y)) mark(across, x0 + x * cell);
  for (let x = 0; x < w; x++) for (let y = 0; y <= h; y++) if (inside(x, y) !== inside(x, y - 1)) mark(down, y0 + y * cell);
  const [xs, ys] = [edgesOf(across, 1.4, 2.6), edgesOf(down, 1.4, 2.6)];
  if (xs.length < 2 || ys.length < 2) return [];
  const full = ys.slice(1).map((y1, j) => xs.slice(1).map((x1, i) => {
    let [n, k] = [0, 0];
    for (let a = 0.1; a < 1; a += 0.2) for (let b = 0.1; b < 1; b += 0.2) { n++; if (inside(Math.floor((xs[i] + (x1 - xs[i]) * a - x0) / cell), Math.floor((ys[j] + (y1 - ys[j]) * b - y0) / cell))) k++; }
    return k > n / 2;
  }));
  const whole = (i0: number, j0: number, i1: number, j1: number) => { for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (!full[j]?.[i]) return false; return true; };
  const found: Area[] = [];
  const [n, m] = [xs.length - 1, ys.length - 1];
  for (let i0 = 0; i0 < n; i0++) for (let j0 = 0; j0 < m; j0++) for (let i1 = i0 + 1; i1 <= n; i1++) for (let j1 = j0 + 1; j1 <= m; j1++) {
    if (!whole(i0, j0, i1, j1)) break;
    const more = (i0 > 0 && whole(i0 - 1, j0, i0, j1)) || (j0 > 0 && whole(i0, j0 - 1, i1, j0)) || (i1 < n && whole(i1, j0, i1 + 1, j1)) || (j1 < m && whole(i0, j1, i1, j1 + 1));
    if (!more) found.push([xs[i0], ys[j0], xs[i1], ys[j1]]);
  }
  return found.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
};

/** How far a spot is inside the building, measured square to the walls. A hipped roof rises with exactly this. */
export const depthAt = (areas: Area[], x: number, z: number) => Math.max(0, ...areas.map(([a, b, c, e]) => Math.min(x - a, c - x, z - b, e - z)));

/** Squares of a shape as few rectangles, each reaching a little under the walls beside it */
export const tilesOf = ({ x0, y0, cell, w, h }: Shape, is: (i: number) => boolean): Area[] => {
  const mark = new Uint8Array(w * h);
  for (let i = 0; i < mark.length; i++) if (is(i)) for (const j of [i, i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) mark[j] = 1;
  const out: Area[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mark[y * w + x]) continue;
    let end = x;
    while (end < w && mark[y * w + end]) end++;
    let low = y + 1;
    const same = (row: number) => { for (let i = x; i < end; i++) if (!mark[row * w + i]) return false; return true; };
    while (low < h && same(low)) low++;
    for (let j = y; j < low; j++) mark.fill(0, j * w + x, j * w + end);
    out.push([x0 + x * cell, y0 + y * cell, x0 + end * cell, y0 + low * cell]);
    x = end;
  }
  return out;
};
