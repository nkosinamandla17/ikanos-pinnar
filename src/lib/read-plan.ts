import { grow, lengthOf, shapeOf, type Kind, type Opening, type PlanWall } from "@/lib/floor-plan";

/**
 * Finds walls, doors and windows in a picture of a floor plan. It is plain arithmetic on the picture's points,
 * so nothing is sent anywhere. It works for walls drawn solid, as two lines, or as a single line.
 *
 * Everything is worked out for level walls. Upright ones use the same code on the picture turned on its side.
 */

/** One number for each point, 0 black to 255 white */
export interface Grey { w: number; h: number; d: Uint8Array }
/** 0 paper, 1 a faint mark, 2 ink */
interface Ink { w: number; h: number; d: Uint8Array }
/** A level stroke: from x0 to x1, with its upper and lower edges */
interface Bar { x0: number; x1: number; y0: number; y1: number }

const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/* ---------- From picture to ink ---------- */

/** Lightness, with colours counted as darker than they look, so yellow or green lines aren't lost */
export const greyOf = (rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Grey => {
  const d = new Uint8Array(w * h);
  for (let i = 0; i < d.length; i++) {
    const [r, g, b, a] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], rgba[i * 4 + 3] / 255];
    const v = 0.5 * (0.3 * r + 0.59 * g + 0.11 * b) + 0.5 * Math.min(r, g, b);
    d[i] = v * a + 255 * (1 - a);
  }
  return { w, h, d };
};

const flip = ({ w, h, d }: Ink): Ink => {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + y] = d[y * w + x];
  return { w: h, h: w, d: out };
};

/** Lightest (or darkest) value within `r` points to either side, along rows */
const spread = ({ w, h, d }: Grey, r: number, sign: 1 | -1): Grey => {
  const n = r * 2 + 1;
  const out = new Uint8Array(w * h);
  const wide = w + 2 * r;
  const [row, left, right] = [new Int16Array(wide), new Int16Array(wide), new Int16Array(wide)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < wide; x++) row[x] = sign * d[y * w + Math.min(w - 1, Math.max(0, x - r))];
    for (let x = 0; x < wide; x++) left[x] = x % n ? Math.max(left[x - 1], row[x]) : row[x];
    for (let x = wide - 1; x >= 0; x--) right[x] = x === wide - 1 || (x + 1) % n === 0 ? row[x] : Math.max(right[x + 1], row[x]);
    for (let x = 0; x < w; x++) out[y * w + x] = sign * Math.max(right[x], left[x + 2 * r]);
  }
  return { w, h, d: out };
};
const square = (g: Grey, r: number, sign: 1 | -1) => flip(spread(flip(spread(g, r, sign)), r, sign));

const soften = ({ w, h, d }: Grey): Grey => {
  const out = new Uint8Array(d);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++)
    out[i] = (d[i] * 4 + (d[i - 1] + d[i + 1] + d[i - w] + d[i + w]) * 2 + d[i - w - 1] + d[i - w + 1] + d[i + w - 1] + d[i + w + 1]) >> 4;
  return { w, h, d: out };
};

/** Marks every point that is darker than the paper or floor around it. Shade, coloured floors and grey paper drop out. */
export const inkOf = (picture: Grey): Ink => {
  let g = soften(picture);
  const { w, h } = g;
  const r = Math.round(Math.max(w, h) / 36);
  let paper = square(square(g, r, 1), r, -1);
  const tones = new Uint32Array(256);
  for (let i = 0; i < g.d.length; i += 7) tones[g.d[i]]++;
  let half = g.d.length / 14;
  const usual = tones.findIndex((n) => (half -= n) <= 0);
  const [dark, light] = [tones.slice(0, Math.round(usual * 0.7)), tones.slice(Math.round(usual * 1.35))].map((t) => t.reduce((s, n) => s + n, 0));
  if (usual < 130 && light > dark) { // a blueprint: light lines on a dark sheet
    g = { w, h, d: g.d.map((v) => 255 - v) };
    paper = square(square(g, r, 1), r, -1);
  }
  // Split "ink" from "paper" where the two groups differ most
  const count = new Float64Array(101);
  const share = new Uint8Array(w * h);
  for (let i = 0; i < share.length; i++) { share[i] = paper.d[i] < 24 ? 100 : Math.min(100, (g.d[i] * 100) / paper.d[i]); if (share[i] < 94) count[share[i]]++; }
  let [all, sum] = [0, 0];
  count.forEach((n, v) => { all += n; sum += n * v; });
  let [best, cut, n0, s0] = [0, 70, 0, 0];
  for (let v = 0; v < 94; v++) {
    n0 += count[v]; s0 += count[v] * v;
    const n1 = all - n0;
    if (!n0 || !n1) continue;
    const between = n0 * n1 * (s0 / n0 - (sum - s0) / n1) ** 2;
    if (between > best) { best = between; cut = v; }
  }
  cut = Math.min(80, Math.max(60, cut + 6));
  // On a clean page even the palest line is a line. On a photo it may be grain.
  let [clean, dust] = [0, 0];
  for (const v of share) if (v >= 97) clean++; else if (v >= 90) dust++;
  if (dust < clean * 0.05) cut = 85;
  return { w, h, d: share.map((v) => (v < cut ? 2 : v < Math.max(88, cut + 4) ? 1 : 0)) };
};

/** How far the drawing leans, in degrees, from -6 to 6. Level lines pile up in few rows only at the right angle. */
export const leanOf = (picture: Grey): number => {
  const ink = inkOf(picture);
  const { w, h, d } = ink;
  const points: [number, number][] = [];
  // Only points on an edge of a longer stroke say anything about direction
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    if (d[i] > 1 && (d[i - w] < 2 || d[i - 1] < 2)) points.push([x - w / 2, y - h / 2]);
  }
  const step = Math.max(1, Math.floor(points.length / 40000));
  const size = Math.ceil(Math.hypot(w, h)) + 4;
  const score = (deg: number) => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const [rows, cols] = [new Float32Array(size), new Float32Array(size)];
    for (let i = 0; i < points.length; i += step) {
      const [x, y] = points[i];
      rows[(y * c - x * s + size / 2) | 0]++; cols[(x * c + y * s + size / 2) | 0]++;
    }
    let total = 0;
    for (let i = 0; i < size; i++) total += rows[i] ** 2 + cols[i] ** 2;
    return total;
  };
  let [best, angle] = [score(0) * 1.03, 0];
  for (let a = -6; a <= 6; a += 0.5) { const v = score(a); if (v > best) { best = v; angle = a; } }
  for (const fine of [0.25, 0.1]) for (const a of [angle - fine, angle + fine]) { const v = score(a); if (v > best) { best = v; angle = a; } }
  return Math.round(angle * 100) / 100;
};

/* ---------- From ink to strokes ---------- */

/** Follows level strokes from left to right. Each keeps its thickness, so a thick wall and the thin window lines after it stay apart. */
const strokesOf = ({ w, h, d }: Ink, least: number): Bar[] => {
  const level = new Uint8Array(w * h); // stored on its side, so a column is read in one go
  for (let y = 0; y < h; y++) {
    let from = -1;
    for (let x = 0; x <= w; x++) {
      if (x < w && d[y * w + x] > 1) { if (from < 0) from = x; continue; }
      if (from >= 0 && x - from >= least) for (let k = from; k < x; k++) level[k * h + y] = 1;
      from = -1;
    }
  }
  type Live = { x0: number; x1: number; y0: number; y1: number; tops: number[]; ends: number[] };
  const done: Bar[] = [];
  let live: Live[] = [];
  const close = (t: Live) => { if (t.x1 - t.x0 + 1 >= least * 0.6) done.push({ x0: t.x0, x1: t.x1 + 1, y0: median(t.tops), y1: median(t.ends) + 1 }); };
  for (let x = 0; x < w; x++) {
    const taken = new Set<Live>();
    const fresh: Live[] = [];
    for (let y = 0; y < h; y++) {
      if (!level[x * h + y]) continue;
      let end = y;
      while (end + 1 < h && level[x * h + end + 1]) end++;
      const slack = 1.2 + Math.min(1.5, (end - y) * 0.12);
      const mate = live.find((t) => !taken.has(t) && Math.abs(t.y0 - y) <= slack && Math.abs(t.y1 - end) <= slack);
      if (mate) {
        taken.add(mate);
        mate.x1 = x; mate.y0 += (y - mate.y0) * 0.25; mate.y1 += (end - mate.y1) * 0.25; mate.tops.push(y); mate.ends.push(end);
      } else fresh.push({ x0: x, x1: x, y0: y, y1: end, tops: [y], ends: [end] });
      y = end;
    }
    live = live.filter((t) => { if (x - t.x1 <= 2) return true; close(t); return false; });
    live.push(...fresh);
  }
  live.forEach(close);
  return done;
};

/** Joins strokes that carry on in the same line after a small break */
const joined = (bars: Bar[], gap: number, slack: number): Bar[] => {
  const out: Bar[] = [];
  for (const b of [...bars].sort((p, q) => p.x0 - q.x0)) {
    const mate = out.find((o) => b.x0 - o.x1 <= Math.max(2, Math.min(gap, 0.2 * Math.max(b.x1 - b.x0, o.x1 - o.x0))) && b.x1 > o.x0 && Math.abs(o.y0 - b.y0) <= slack && Math.abs(o.y1 - b.y1) <= slack);
    if (!mate) { out.push({ ...b }); continue; }
    const [m, n] = [mate.x1 - mate.x0, b.x1 - b.x0];
    mate.y0 = (mate.y0 * m + b.y0 * n) / (m + n); mate.y1 = (mate.y1 * m + b.y1 * n) / (m + n);
    mate.x1 = Math.max(mate.x1, b.x1);
  }
  return out;
};


/* ---------- From strokes to walls ---------- */

const overlap = (a: Bar, b: Bar) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
const tall = (b: Bar) => b.y1 - b.y0;
const long = (b: Bar) => b.x1 - b.x0;
const mid = (b: Bar) => (b.y0 + b.y1) / 2;

/** The values that most of the length agrees on, best first. `list` holds pairs of value and length. */
const commonest = (list: [number, number][], from: number, to: number, most: number) => {
  const found: { at: number; total: number }[] = [];
  let rest = list.filter(([v]) => v >= from && v <= to);
  while (found.length < most && rest.length) {
    let [best, at] = [0, 0];
    const fine = new Float64Array(Math.ceil((to - from) * 2) + 3);
    for (const [v, n] of rest) fine[Math.round((v - from) * 2)] += n;
    for (let i = 0; i < fine.length; i++) {
      const v = from + i / 2;
      const near = 1 + v * 0.05;
      let total = 0;
      for (let k = -Math.floor(near * 2); k <= near * 2; k++) total += (fine[i + k] ?? 0) * (1 - Math.abs(k) / 2 / near / 2);
      if (total > best) { best = total; at = v; }
    }
    if (found[0] && best < found[0].total * 0.12) break;
    found.push({ at, total: best });
    rest = rest.filter(([v]) => Math.abs(v - at) > 1.5 + at * 0.07);
  }
  return found;
};

interface View { ink: Ink; thin: Bar[]; thick: Bar[]; all: Bar[] }
const viewOf = (ink: Ink, pen: number, bars: Bar[], most: number): View => {
  const heavy = Math.max(4, pen * 2.2, pen + 2);
  return { ink, thin: joined(bars.filter((b) => tall(b) < heavy), Math.max(4, pen * 3), 1.6), thick: bars.filter((b) => tall(b) >= heavy && tall(b) <= most), all: bars };
};

interface Pair { bar: Bar; top: Bar; low: Bar; /** Nothing else is drawn close by */ clean: boolean }
/** Pairs of thin lines that could be the two faces of a wall */
const pairsOf = ({ thin }: View, from: number, to: number): Pair[] => {
  const lines = [...thin].sort((a, b) => a.y0 - b.y0);
  const pairs: Pair[] = [];
  lines.forEach((top, i) => {
    for (let j = i + 1; j < lines.length; j++) {
      const low = lines[j];
      const d = low.y1 - top.y0;
      if (d > to) { if (low.y0 - top.y0 > to) break; continue; }
      const shared = overlap(top, low);
      if (d < from || shared < Math.max(8, d * 0.9)) continue;
      const bar = { x0: Math.max(top.x0, low.x0), x1: Math.min(top.x1, low.x1), y0: top.y0, y1: low.y1 };
      const step = mid(low) - mid(top);
      const beside = lines.filter((l) => l !== top && l !== low && overlap(l, bar) > shared * 0.5 && l.y1 > bar.y0 - d * 1.2 && l.y0 < bar.y1 + d * 1.2);
      // Stairs, tables and tiles are many lines at one distance. A wall has open floor on both sides.
      if (beside.some((l) => Math.abs(mid(top) - mid(l) - step) < 1 + step * 0.1 || Math.abs(mid(l) - mid(low) - step) < 1 + step * 0.1)) continue;
      pairs.push({ bar, top, low, clean: !beside.length });
    }
  });
  return pairs;
};
/** A line is the face of one wall only, so the longest pair keeps it */
const pick = (pairs: Pair[]): Bar[] => {
  const used = new Map<Bar, Bar[]>();
  const taken = (line: Bar, bar: Bar) => (used.get(line) ?? []).some((u) => overlap(u, bar) > long(bar) * 0.4);
  return [...pairs].sort((a, b) => long(b.bar) - long(a.bar) || tall(b.bar) - tall(a.bar)).filter(({ bar, top, low }) => {
    if (taken(top, bar) || taken(low, bar)) return false;
    for (const l of [top, low]) used.set(l, [...(used.get(l) ?? []), bar]);
    return true;
  }).map((p) => p.bar);
};

/** Looks for the curve of a door's swing beside a gap */
const swingIn = ({ ink: { w, h, d } }: View, x0: number, x1: number, y0: number, y1: number): 0 | 1 | 2 | 3 | undefined => {
  const g = x1 - x0;
  let [best, turn] = [0.7, -1];
  const at = (x: number, y: number, least = 1) => x >= 0 && y >= 0 && x < w && y < h && d[(y | 0) * w + (x | 0)] >= least;
  for (const end of [0, 1]) for (const side of [0, 1]) for (const hy of [y0, (y0 + y1) / 2, y1]) for (const half of [1, 0.5]) for (let k = 0.84; k <= 1.13; k += 0.04) {
    const r = g * k * half;
    if (r < 6) continue;
    const slack = 1 + r * 0.025;
    let [hits, inner] = [0, 0];
    for (let n = 0; n < 15; n++) {
      const turnBy = ((14 + n * 4.4) * Math.PI) / 180;
      const [c, s] = [(end ? -1 : 1) * Math.cos(turnBy), (side ? 1 : -1) * Math.sin(turnBy)];
      const hx = end ? x1 : x0;
      for (let o = -slack; o <= slack; o += 0.8) if (at(hx + c * (r + o), hy + s * (r + o))) { hits++; break; }
      if (at(hx + c * r * 0.75, hy + s * r * 0.75) || at(hx + c * r * 0.6, hy + s * r * 0.6)) inner++;
    }
    const score = hits / 15 - inner / 30;
    if (score > best) { best = score; turn = end + side * 2; }
  }
  return turn < 0 ? undefined : (turn as 0 | 1 | 2 | 3);
};

/** A wall running level, with what was found in it */
interface Run extends Bar { t: number; openings: { x0: number; x1: number; kind: Kind; turn?: Opening["turn"] }[] }

/** Joins the pieces of one wall across junctions, doors and windows. `across` holds the walls running the other way. */
const runsOf = (view: View, pieces: Bar[], across: Bar[], D: number): Run[] => {
  const lines: Bar[][] = [];
  for (const p of [...pieces].sort((a, b) => a.x0 - b.x0)) {
    const fits = lines.filter((l) => { const last = l[l.length - 1]; return p.x0 >= last.x1 - D * 0.6 && Math.abs(mid(last) - mid(p)) <= Math.max(1.5, 0.3 * Math.min(tall(last), tall(p)) + 0.2 * Math.abs(tall(last) - tall(p))); });
    fits.sort((a, b) => Math.abs(mid(a[a.length - 1]) - mid(p)) - Math.abs(mid(b[b.length - 1]) - mid(p)) || b[b.length - 1].x1 - a[a.length - 1].x1);
    if (fits[0]) fits[0].push(p); else lines.push([p]);
  }
  /** Walls of the other direction that cross this height, as [left face, right face] */
  const crossing = (y: number, from: number, to: number) => across.filter((c) => c.x0 - D * 0.9 <= y && c.x1 + D * 0.9 >= y && c.y1 > from && c.y0 < to).map((c) => [c.y0, c.y1]).sort((a, b) => a[0] - b[0]);
  const judge = (x0: number, x1: number, y0: number, y1: number): Run["openings"][number] | null => {
    const g = x1 - x0;
    const t = y1 - y0;
    const turn = g > D * 1.8 && g < D * 13 ? swingIn(view, x0, x1, y0, y1) : undefined;
    if (turn !== undefined) return { x0, x1, kind: "door", turn };
    const within = view.all.filter((l) => tall(l) < t * 0.6 && mid(l) > y0 - t * 0.35 && mid(l) < y1 + t * 0.35 && overlap(l, { x0, x1, y0, y1 }) > g * 0.6);
    if (within.length && g < D * 24) return { x0, x1, kind: "window" };
    return g < D * 6.5 ? { x0, x1, kind: "gap" } : null;
  };
  const runs: Run[] = [];
  for (const line of lines) {
    let now: Run | null = null;
    const start = (b: Bar): Run => ({ ...b, t: tall(b), openings: [] });
    for (const b of line) {
      if (!now) { now = start(b); continue; }
      const [y0, y1] = [now.y0, now.y1];
      const found: Run["openings"] = [];
      // Letters stand in rows too, so two scraps don't make a wall
      let [from, ok] = [now.x1, b.x0 - now.x1 < 3 || Math.max(long(now), long(b)) > D * 3];
      for (const [left, right] of [...crossing((y0 + y1) / 2, now.x1, b.x0), [b.x0, b.x0]]) {
        if (left - from > D * 0.9) { const o = judge(from, left, y0, y1); if (o) found.push(o); else ok = false; }
        from = Math.max(from, right);
      }
      if (!ok) { runs.push(now); now = start(b); continue; }
      const [m, n] = [long(now), long(b)];
      now.openings.push(...found);
      now.t = (now.t * m + tall(b) * n) / (m + n);
      const c = (mid(now) * m + mid(b) * n) / (m + n);
      now.y0 = c - now.t / 2; now.y1 = c + now.t / 2;
      now.x1 = Math.max(now.x1, b.x1);
    }
    if (now) runs.push(now);
  }
  // An end in the open may have a door or window between it and the next wall
  const touches = (r: Run, x: number) => crossing(mid(r), x - D, x + D).some(([l, h]) => x > l - D * 0.9 && x < h + D * 0.9);
  for (const r of runs) for (const end of [0, 1]) {
    const x = end ? r.x1 : r.x0;
    const y = mid(r);
    const reach = D * 24;
    // Words and furniture leave short scraps. A real wall is long, or fixed at its other end.
    const wall = long(r) - r.openings.reduce((s, o) => s + o.x1 - o.x0, 0);
    if (touches(r, x) || (wall < D * 7 && !touches(r, end ? r.x0 : r.x1))) continue;
    const near = crossing(y, end ? x - D : x - reach, end ? x + reach : x + D);
    const [l, h] = (end ? near.filter(([l]) => l >= x)[0] : near.filter(([, h]) => h <= x).pop()) ?? [];
    if (l === undefined || h === undefined) continue;
    const o = end ? judge(x, l, r.y0, r.y1) : judge(h, x, r.y0, r.y1);
    if (!o || (o.kind === "gap" && wall < D * 1.5)) continue;
    r.openings.push(o);
    if (end) r.x1 = l; else r.x0 = h;
  }
  // Two beds in line on either side of a wall look like one wall with gaps. A piece past a gap must touch something.
  return runs.filter((r) => {
    let cut = false;
    for (const end of [0, 1]) for (;;) {
      const o = r.openings.reduce<Run["openings"][number] | null>((m, q) => (!m || (end ? q.x0 > m.x0 : q.x0 < m.x0) ? q : m), null);
      if (!o || o.kind !== "gap") break;
      const [x0, x1] = end ? [o.x1, r.x1] : [r.x0, o.x0];
      if (x1 - x0 > D * 12 || crossing(mid(r), x0 - D * 0.9, x1 + D * 0.9).length) break;
      r.openings = r.openings.filter((q) => q !== o);
      if (end) r.x1 = o.x0; else r.x0 = o.x1;
      cut = true;
    }
    return !cut || long(r) > D * 2.4;
  });
};

/** Windows drawn inside a wall whose two faces carry on: extra lines between the faces */
const windowsIn = (view: View, runs: Run[], D: number) => {
  const found: [Run, Bar][] = [];
  let [covered, all] = [0, 0];
  for (const r of runs) {
    const inside = joined(view.all.filter((l) => tall(l) < r.t * 0.6 && l.y0 > r.y0 + r.t * 0.14 && l.y1 < r.y1 - r.t * 0.14 && overlap(l, r) > D * 0.8).map((l) => ({ ...l, y0: 0, y1: 1 })), D * 0.4, 9);
    all += long(r);
    for (const l of inside) { covered += long(l); if (long(l) > D * 1.4 && long(l) < D * 24) found.push([r, l]); }
  }
  if (covered > all * 0.7) return; // a line down the middle of every wall is a cavity, not a window
  for (const [r, l] of found) if (!r.openings.some((o) => o.x0 < l.x1 && o.x1 > l.x0)) r.openings.push({ x0: Math.max(l.x0, r.x0), x1: Math.min(l.x1, r.x1), kind: "window" });
};

/* ---------- Choosing the building ---------- */

interface Placed { run: Run; up: boolean }
const boxOf = ({ run: r, up }: Placed) => (up ? [r.y0, r.x0, r.y1, r.x1] : [r.x0, r.y0, r.x1, r.y1]);

/** How much a set of walls looks like a building: it closes off floor space, has rooms inside, and its openings look like real ones */
const worth = (walls: PlanWall[], D: number, sheet: number) => {
  if (walls.length < 4) return 0;
  const { inside, solid } = shapeOf(walls, 260, false);
  if (!inside) return 0;
  const openings = walls.flatMap((w) => w.openings);
  if (!openings.length) return 0; // a page border
  const seen = openings.filter((o) => o.kind !== "gap").length;
  const guessed = openings.length - seen;
  const side = Math.sqrt(inside);
  const detail = walls.reduce((s, w) => s + lengthOf(w), 0) / side; // about 4 for an empty box, 6 to 9 for a house
  const crowd = solid / inside; // walls fill 8 to 25% of a real house
  return Math.sqrt(side / Math.sqrt(sheet)) * Math.min(1, 0.26 / crowd) ** 2 * ((seen + 3) / (seen + guessed * 0.5 + 3)) * Math.min(1, side / D / 32) * Math.min(1, detail / 7) * Math.min(1, 0.6 + seen * 0.05);
};

/** Groups walls that touch, and keeps the group that looks most like a building. Page borders and tables have no doors. */
const building = (all: Placed[], D: number, sheet: number) => {
  const boxes = all.map(boxOf);
  const group = all.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  const reach = D * 0.95;
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
    const [a, b] = [boxes[i], boxes[j]];
    if (a[0] - reach <= b[2] && b[0] - reach <= a[2] && a[1] - reach <= b[3] && b[1] - reach <= a[3]) group[root(i)] = root(j);
  }
  const groups = new Map<number, Placed[]>();
  all.forEach((p, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), p]));
  const size = (list: Placed[]) => list.reduce((s, p) => s + long(p.run), 0);
  let [best, kept]: [number, PlanWall[]] = [0, []];
  for (const list of [...groups.values()].filter((l) => l.length > 3).sort((a, b) => size(b) - size(a)).slice(0, 6)) {
    const walls = tidy(list, D);
    const score = worth(walls, D, sheet);
    if (score > best) { best = score; kept = walls; }
  }
  return { walls: kept, score: best };
};

/** Drops scraps, and makes every end meet the middle of the wall it touches */
const tidy = (all: Placed[], D: number): PlanWall[] => {
  const meets = (p: Placed, x: number) => all.filter((q) => q.up !== p.up && q.run.x0 - D <= mid(p.run) && q.run.x1 + D >= mid(p.run) && x > q.run.y0 - D && x < q.run.y1 + D);
  let kept = all;
  // Taking one scrap away can leave another with nothing to hold on to, so go round until all that's left stands
  for (let before = Infinity; kept.length < before;) {
    before = kept.length;
    kept = kept.filter((p) => {
      const ends = [p.run.x0, p.run.x1].filter((x) => meets(p, x).some((q) => kept.includes(q))).length;
      const open = p.run.openings.reduce((s, o) => s + o.x1 - o.x0, 0);
      if (long(p.run) - open < long(p.run) * 0.2) return false;
      return ends === 2 ? long(p.run) > D * 0.5 : ends === 1 ? long(p.run) > D * 2.4 : long(p.run) > D * 8;
    });
    // A bed or a table drawn as a box holds itself up. It goes, because it doesn't touch the house.
    const seen = new Set<Placed>();
    let largest: Placed[] = [];
    for (const first of kept) {
      if (seen.has(first)) continue;
      const list = [first];
      seen.add(first);
      for (const p of list) for (const q of kept) if (!seen.has(q) && ([p.run.x0, p.run.x1].some((x) => meets(p, x).includes(q)) || [q.run.x0, q.run.x1].some((x) => meets(q, x).includes(p)))) { seen.add(q); list.push(q); }
      if (list.reduce((s, p) => s + long(p.run), 0) > largest.reduce((s, p) => s + long(p.run), 0)) largest = list;
    }
    kept = largest;
  }
  return kept.map((p) => {
    const r = p.run;
    const y = mid(r);
    const ends = [r.x0, r.x1].map((x) => { const q = meets(p, x).filter((m) => kept.includes(m)).sort((a, b) => Math.abs(mid(a.run) - x) - Math.abs(mid(b.run) - x))[0]; return q ? mid(q.run) : x; });
    const openings = r.openings.map((o) => ({ at: (o.x0 + o.x1) / 2 - ends[0], w: o.x1 - o.x0, kind: o.kind, ...(o.turn === undefined ? {} : { turn: (p.up ? o.turn ^ 2 : o.turn) as Opening["turn"] }) })).filter((o) => o.at - o.w / 2 > -D && o.at + o.w / 2 < ends[1] - ends[0] + D).sort((a, b) => a.at - b.at);
    return { a: p.up ? [y, ends[0]] : [ends[0], y], b: p.up ? [y, ends[1]] : [ends[1], y], t: r.t, openings } as PlanWall;
  }).filter((q) => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > D);
};

export interface Reading { walls: PlanWall[]; /** What the walls look like in the drawing */ style: "solid" | "double" | "single"; thick: number; /** How much it looks like a building */ score: number; /** Where the picture could be cut, if these are two buildings side by side. The likeliest comes first. */ seams?: Seam[] }

/** A strip between two buildings */
export interface Seam { at: number; level: boolean }

export const readPlan = (picture: Grey): Reading => {
  const level = inkOf(picture);
  const inks = [level, flip(level)];
  const size = Math.max(level.w, level.h);
  const least = Math.max(8, Math.round(size / 110));
  const most = size / 18;
  const bars = inks.map((i) => strokesOf(i, least));
  // The pen is the thinnest line that is used a lot
  const widths = bars.flat().map((b): [number, number] => [tall(b), long(b)]).sort((a, b) => a[0] - b[0]);
  const total = widths.reduce((s, [, n]) => s + n, 0);
  let run = 0;
  const pen = Math.min(6, Math.max(1, widths.find(([, n]) => (run += n) > total * 0.25)?.[0] ?? 1));
  const views = inks.map((ink, i) => viewOf(ink, pen, bars[i], most));

  const pairs = views.map((v) => pairsOf(v, Math.max(4.5, pen * 2.5), most));
  const clean = pairs.flat().filter((p) => p.clean).map((p): [number, number] => [tall(p.bar), long(p.bar)]);
  const solids = commonest(views.flatMap((v) => v.thick.map((b): [number, number] => [tall(b), long(b)])), 4, most, 4);
  const doubles = commonest(clean, 4.5, most, 5);

  let found: Reading = { walls: [], style: "single", thick: 0, score: 0 };
  const attempt = (pieces: Bar[][], D: number, style: Reading["style"], trust = 1) => {
    const runs = [0, 1].map((i) => runsOf(views[i], pieces[i], pieces[1 - i], D));
    if (style !== "single") runs.forEach((r, i) => windowsIn(views[i], r, D));
    const { walls, score } = building([...runs[0].map((run) => ({ run, up: false })), ...runs[1].map((run) => ({ run, up: true }))], D, level.w * level.h);
    if (score * trust > found.score) found = { walls, style, thick: D, score: score * trust };
  };
  for (const { at: D } of solids) attempt(views.map((v) => v.thick.filter((b) => tall(b) > D * 0.3 && tall(b) < D * 1.35)), D, "solid", 1.2);
  for (const { at: D, total } of doubles) {
    // Outside and inside walls usually differ, so take every thickness that is used a lot
    const sizes = doubles.filter((d) => d.at <= D && d.at > D * 0.33 && d.total > total * 0.2).map((d) => d.at);
    const pieces = views.map((v, i) => {
      const list = [...pick(pairs[i].filter(({ bar }) => sizes.some((s) => Math.abs(tall(bar) - s) <= 1.6 + s * 0.06))), ...v.thick.filter((b) => tall(b) > D * 0.3 && tall(b) < D * 1.35)].sort((a, b) => tall(b) - tall(a) || long(b) - long(a));
      const out: Bar[] = [];
      for (const b of list) if (!out.some((o) => overlap(o, b) > long(b) * 0.5 && Math.min(o.y1, b.y1) - Math.max(o.y0, b.y0) > tall(b) * 0.4)) out.push(b);
      return out;
    });
    attempt(pieces, D, "double");
  }
  // Walls drawn as one line have no thickness of their own, so give them one that suits the size of the drawing
  const D = Math.max(6, size / 90);
  attempt(views.map((v) => joined(v.all.filter((b) => tall(b) < D), D * 0.5, 2).filter((b) => long(b) > size * 0.03).map((b) => ({ ...b, y0: mid(b) - D / 2, y1: mid(b) + D / 2 }))), D, "single", 0.55);
  if (!found.score) return found;
  return { ...found, seams: seamsOf(level, found.walls, found.thick) };
};

type Bounds = [x0: number, y0: number, x1: number, y1: number];
const boundsOf = (walls: PlanWall[]): Bounds => {
  const [xs, ys] = [walls.flatMap((q) => [q.a[0], q.b[0]]), walls.flatMap((q) => [q.a[1], q.b[1]])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const sizeOf = ([x0, y0, x1, y1]: Bounds) => Math.max(0, x1 - x0) * Math.max(0, y1 - y0);

/* ---------- Sheets with pictures and several plans ---------- */

/** Covers photos and 3D pictures with plain paper, so their edges aren't taken for walls. A drawing is thin lines on pale paper; a photo is dark or busy all over. */
export const withoutPhotos = (picture: Grey): Grey => {
  const { w, h, d } = picture;
  const B = Math.max(8, Math.round(Math.max(w, h) / 50)); // work in squares of this size
  const [m, n] = [Math.ceil(w / B), Math.ceil(h / B)];
  const r = Math.round(Math.max(w, h) / 78);
  const paper = square(square(picture, r, 1), r, -1).d;
  const [busy, tone] = [new Float32Array(m * n), new Float32Array(m * n)];
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
    let [all, mid, sum] = [0, 0, 0];
    for (let y = j * B; y < Math.min(h, (j + 1) * B); y += 2) for (let x = i * B; x < Math.min(w, (i + 1) * B); x += 2) {
      const [v, p] = [d[y * w + x], paper[y * w + x]];
      all++; sum += p;
      if (v > p * 0.45 && v < p * 0.93) mid++;
    }
    busy[j * m + i] = mid / all; tone[j * m + i] = sum / all;
  }
  const tones = [...tone].sort((a, b) => a - b);
  const pale = tones[Math.floor(tones.length * 0.85)];
  const is = new Uint8Array(m * n);
  for (let i = 0; i < is.length; i++) is[i] = tone[i] < pale * 0.62 || (tone[i] < pale * 0.86 && busy[i] > 0.25) || busy[i] > 0.55 ? 1 : 0;
  // Join squares that are close together, then look at each patch
  const near = grow(is, m, n, 1);
  const seen = new Uint8Array(m * n);
  const out = new Uint8Array(m * n);
  for (let s = 0; s < near.length; s++) {
    if (!near[s] || seen[s]) continue;
    const list = [s];
    seen[s] = 1;
    let [x0, y0, x1, y1, count, stir] = [m, n, 0, 0, 0, 0];
    for (const i of list) {
      const [x, y] = [i % m, Math.floor(i / m)];
      stir += busy[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); count += is[i];
      for (const j of [x > 0 ? i - 1 : -1, x < m - 1 ? i + 1 : -1, i - m, i + m]) if (j >= 0 && j < near.length && near[j] && !seen[j]) { seen[j] = 1; list.push(j); }
    }
    const area = (x1 - x0 + 1) * (y1 - y0 + 1);
    // A car, a rug, a coloured room, or a shadow across the page
    if (area < m * n * 0.08 || count < area * 0.3 || stir < list.length * 0.12) continue;
    // A photo is a block. Where most of a row or column is pale, the drawing has begun.
    const share = (from: number, step: number, long: number) => { let k = 0; for (let i = 0; i < long; i++) k += is[from + i * step]; return k / long; };
    while (y1 > y0 && share(y0 * m + x0, 1, x1 - x0 + 1) < 0.42) y0++;
    while (y1 > y0 && share(y1 * m + x0, 1, x1 - x0 + 1) < 0.42) y1--;
    while (x1 > x0 && share(y0 * m + x0, m, y1 - y0 + 1) < 0.3) x0++;
    while (x1 > x0 && share(y0 * m + x1, m, y1 - y0 + 1) < 0.3) x1--;
    // What is left between a photo and the edge of the sheet is sky or lawn
    if (y0 < n * 0.14) y0 = 0;
    if (x0 < m * 0.14) x0 = 0;
    if (y1 > n * 0.86) y1 = n - 1;
    if (x1 > m * 0.86) x1 = m - 1;
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > m * n * 0.8) return picture; // the drawing itself is dark: a blueprint, or a photo taken in poor light
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out[y * m + x] = 1;
    for (const i of list) if (tone[i] < pale * 0.62) out[i] = 1;
  }
  if (!out.includes(1)) return picture;
  return { w, h, d: d.map((v, i) => (out[Math.floor(Math.floor(i / w) / B) * m + Math.floor((i % w) / B)] ? pale : v)) };
};

/** The separate drawings on a sheet: cuts it along empty strips, over and over, until nothing falls apart */
const islandsOf = ({ w, h, d }: Ink): Bounds[] => {
  const size = Math.max(w, h);
  const [strip, least] = [size * 0.006, size * 0.12];
  const out: Bounds[] = [];
  const cut = ([x0, y0, x1, y1]: Bounds, turns: number) => {
    const across = (y: number) => { let n = 0; for (let x = x0; x < x1; x++) if (d[y * w + x]) n++; return n; };
    const down = (x: number) => { let n = 0; for (let y = y0; y < y1; y++) if (d[y * w + x]) n++; return n; };
    while (y0 < y1 && !across(y0)) y0++;
    while (y0 < y1 && !across(y1 - 1)) y1--;
    while (x0 < x1 && !down(x0)) x0++;
    while (x0 < x1 && !down(x1 - 1)) x1--;
    if (x1 - x0 < least || y1 - y0 < least) return;
    // The border of a page is a thin line all the way round, close to the edge of the sheet. Look inside it.
    if (turns < 8 && x0 < w * 0.08 && y0 < h * 0.08 && x1 > w * 0.92 && y1 > h * 0.92) {
      /** How far in a line runs along the whole of one side, or 0 */
      const line = (count: (i: number) => number, from: number, step: 1 | -1, long: number) => {
        for (let i = 0; i < size * 0.012; i++) if (count(from + i * step) > long * 0.8) { let n = i; while (count(from + n * step) > long * 0.3 && n < size * 0.02) n++; return n - i < size * 0.006 ? n + 2 : 0; }
        return 0;
      };
      const [l, t, r, b] = [line(down, x0, 1, y1 - y0), line(across, y0, 1, x1 - x0), line(down, x1 - 1, -1, y1 - y0), line(across, y1 - 1, -1, x1 - x0)];
      if (l && t && r && b) return cut([x0 + l, y0 + t, x1 - r, y1 - b], turns + 1);
    }
    let [best, at, level] = [strip, 0, false];
    for (const flat of [false, true]) {
      let run = 0;
      for (let i = flat ? y0 : x0; i < (flat ? y1 : x1); i++) {
        run = (flat ? across(i) : down(i)) < 2 ? run + 1 : 0;
        if (run > best) { best = run; at = Math.round(i - run / 2); level = flat; }
      }
    }
    if (!at || turns > 12) { out.push([x0, y0, x1, y1]); return; }
    cut(level ? [x0, y0, x1, at] : [x0, y0, at, y1], turns + 1);
    cut(level ? [x0, at, x1, y1] : [at, y0, x1, y1], turns + 1);
  };
  cut([0, 0, w, h], 0);
  return out.sort((a, b) => sizeOf(b) - sizeOf(a)).slice(0, 10);
};

/** Where one set of walls is really two buildings side by side: a strip that nothing but gaps cross. A strip through a house always meets its outside walls. */
const seamsOf = ({ w, h, d }: Ink, walls: PlanWall[], D: number): Seam[] => {
  const box = boundsOf(walls);
  const strips: (Seam & { worth: number })[] = [];
  // Between two plans there is a corner on both sides. A door has a piece of wall beside it, even where a passage runs right through the house.
  const corner = (q: PlanWall, k: number, at: number) => walls.some((r) => {
    const [low, high] = [Math.min(r.a[1 - k], r.b[1 - k]), Math.max(r.a[1 - k], r.b[1 - k])];
    return r !== q && Math.abs(r.a[k] - r.b[k]) < D && Math.abs((r.a[k] + r.b[k]) / 2 - at) < D * 1.2 && high - low > D * 3 && q.a[1 - k] > low - D * 1.5 && q.a[1 - k] < high + D * 1.5;
  });
  const between = [0, 1].map((k) => new Set(walls.flatMap((q) => q.openings.filter((o) => [-1, 1].every((side) => corner(q, k, q.a[k] + Math.sign(q.b[k] - q.a[k]) * (o.at + (side * o.w) / 2)))))));
  for (const k of [0, 1]) {
    const [from, to, low, high] = [box[k], box[k + 2], Math.max(0, Math.round(box[1 - k] - D)), Math.min(k ? w : h, Math.round(box[3 - k] + D))];
    let [run, clean] = [0, 0];
    for (let v = Math.round(from + (to - from) * 0.25); v < to - (to - from) * 0.25; v++) {
      let ink = 0;
      for (let i = low; i < high; i++) if (d[k ? v * w + i : i * w + v] > 1) ink++;
      // Lines that run on between two plans look like a window, but never at the front and the back at once
      const met = walls.reduce((n, q) => {
        const [a, b] = [Math.min(q.a[k], q.b[k]), Math.max(q.a[k], q.b[k])];
        if (v < a - q.t / 2 || v > b + q.t / 2) return n;
        const there = b - a < D ? undefined : q.openings.find((o) => Math.abs(o.at - Math.abs(v - q.a[k])) < o.w / 2);
        return n + (!there ? 1 : there.kind === "window" ? 0.5 : between[k].has(there) ? 0 : 1);
      }, 0);
      run = met >= 1 || ink > D * 0.75 ? 0 : run + 1;
      // Sizes are often written in the gap between two plans, so a narrow strip will do if there is nothing in it at all
      clean = met >= 1 || ink > D * 0.12 ? 0 : clean + 1;
      const wide = run > D * 0.7 ? run : clean > Math.max(3, D * 0.14) ? clean : 0;
      if (!wide) continue;
      // Floors of one house are about the same size, so the join is wide and near the middle
      const at = v - wide / 2;
      const strip = { at, level: k === 1, worth: Math.min(wide, D * 3) * (1.1 - Math.abs((at - from) / (to - from) - 0.5) * 3) };
      const same = strips.findIndex((s) => s.level === strip.level && Math.abs(s.at - at) < D * 2);
      if (same < 0) strips.push(strip); else if (strips[same].worth < strip.worth) strips[same] = strip;
    }
  }
  return strips.sort((a, b) => b.worth - a.worth).slice(0, 3).map(({ at, level }) => ({ at, level }));
};

/** Half the size, keeping thin lines dark enough to see */
const halved = ({ w, h, d }: Grey): Grey => {
  const [m, n] = [w >> 1, h >> 1];
  const out = new Uint8Array(m * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) {
    const i = y * 2 * w + x * 2;
    const four = [d[i], d[i + 1], d[i + w], d[i + w + 1]];
    out[y * m + x] = (Math.min(...four) * 4 + four[0] + four[1] + four[2] + four[3]) / 8;
  }
  return { w: m, h: n, d: out };
};

/** The separate drawings on a sheet, largest first, without its photos. Any of them could be a floor plan. */
export const drawingsOn = (picture: Grey) => {
  const k = Math.max(picture.w, picture.h) > 1800 ? 2 : 1;
  const before = k > 1 ? halved(picture) : picture;
  const sheet = withoutPhotos(before);
  const room = Math.round(Math.max(sheet.w, sheet.h) * 0.008);
  return islandsOf(inkOf(sheet)).map(([x0, y0, x1, y1]) => {
    let [x, y, r, b] = [Math.max(0, x0 - room), Math.max(0, y0 - room), Math.min(sheet.w, x1 + room), Math.min(sheet.h, y1 + room)];
    // The room around a drawing mustn't reach back into a photo: its edge would look like a long wall
    const photo = (from: number, step: number, long: number) => { let n = 0; for (let i = 0; i < long; i++) if (before.d[from + i * step] < sheet.d[from + i * step] * 0.93) n++; return n > long * 0.15; };
    const under = photo(y * sheet.w + x, 1, r - x); // right below a photo
    while (y < y0 && photo(y * sheet.w + x, 1, r - x)) y++;
    while (b > y1 && photo((b - 1) * sheet.w + x, 1, r - x)) b--;
    while (x < x0 && photo(y * sheet.w + x, sheet.w, b - y)) x++;
    while (r > x1 && photo(y * sheet.w + r - 1, sheet.w, b - y)) r--;
    return { x: x * k, y: y * k, w: (r - x) * k, h: (b - y) * k, under };
  });
};

/** The part of the picture the building takes up, with a little room around it */
export const partOf = ({ walls }: Reading, w: number, h: number) => {
  const xs = walls.flatMap((q) => [q.a[0], q.b[0]]);
  const ys = walls.flatMap((q) => [q.a[1], q.b[1]]);
  const room = Math.max(...xs, 0) && Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.07;
  const [x0, y0] = [Math.max(0, Math.min(...xs) - room), Math.max(0, Math.min(...ys) - room)];
  return { x: x0, y: y0, w: Math.min(w, Math.max(...xs) + room) - x0, h: Math.min(h, Math.max(...ys) + room) - y0 };
};
