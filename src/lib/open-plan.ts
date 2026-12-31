import { guessKinds, guessScale, inFeet, isOutside, kindOf, roomsOf, shapeOf, spanOf, standOn, type FloorPlan, type HousePlan, type PlanWall, type RoomKind } from "@/lib/floor-plan";
import type { Job, work } from "@/lib/plan-worker";

/** Opens a picture or PDF of a floor plan and reads it. Everything happens in this browser. */

export interface Part { x: number; y: number; w: number; h: number }
interface Drawing {
  w: number;
  h: number;
  /** Draws a part of it into a canvas, `scale` times its own size, turned so the lines are level */
  paint: (part: Part, scale: number, lean: number) => Promise<HTMLCanvasElement>;
  /** Words written on it, if the file has them */
  words: { text: string; x: number; y: number }[];
  /** A PDF point is a fixed size on paper, so a written scale such as 1:100 gives real sizes */
  onPaper: boolean;
}
export interface OpenPlan extends Drawing { pages: number; page: number; turnTo: (page: number) => Promise<OpenPlan> }

/** Problems people can do something about. The message is shown as it is. */
export class PlanProblem extends Error {}

const sheet = (w: number, h: number) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, c };
};

const fromPicture = async (file: Blob): Promise<OpenPlan> => {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // A drawing saved as SVG may have no size of its own
    const [nw, nh] = [image.naturalWidth || 1400, image.naturalHeight || 1000];
    const k = Math.min(1, 5000 / Math.max(nw, nh));
    const whole = sheet(nw * k, nh * k);
    whole.c.imageSmoothingQuality = "high";
    whole.c.drawImage(image, 0, 0, whole.canvas.width, whole.canvas.height);
    const { width: w, height: h } = whole.canvas;
    const paint = async (part: Part, scale: number, lean: number) => {
      const { canvas, c } = sheet(part.w * scale, part.h * scale);
      // Shrinking a lot in one step drops thin lines, so go down by halves first
      let [from, down] = [whole.canvas, 1];
      while (scale / down < 0.5) {
        const half = sheet(from.width / 2, from.height / 2);
        half.c.imageSmoothingQuality = "high";
        half.c.drawImage(from, 0, 0, half.canvas.width, half.canvas.height);
        from = half.canvas; down /= 2;
      }
      c.imageSmoothingQuality = "high";
      c.scale(scale, scale);
      c.translate(w / 2 - part.x, h / 2 - part.y);
      c.rotate((-lean * Math.PI) / 180);
      c.drawImage(from, -w / 2, -h / 2, w, h);
      return canvas;
    };
    const open: OpenPlan = { w, h, paint, words: [], onPaper: false, pages: 1, page: 1, turnTo: async () => open };
    return open;
  } catch {
    throw new PlanProblem("We couldn't open that picture. Save it as a JPG or PNG, or take a screenshot of it, and try again.");
  } finally {
    URL.revokeObjectURL(url);
  }
};

const fromPdf = async (file: Blob): Promise<OpenPlan> => {
  const [{ default: code }, { default: worker }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.min.mjs?url"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")]);
  const pdf = (await import(/* @vite-ignore */ code)) as typeof import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = worker;
  const base = new URL(`${import.meta.env.BASE_URL}pdf/`, location.href).href;
  const doc = await pdf.getDocument({ data: await file.arrayBuffer(), wasmUrl: base }).promise.catch((e: Error) => {
    throw new PlanProblem(e.name === "PasswordException" ? "That PDF is locked with a password. Save a copy without one and try again." : "We couldn't open that PDF. Take a screenshot of the plan and upload that instead.");
  });
  const turnTo = async (n: number): Promise<OpenPlan> => {
    const page = await doc.getPage(n);
    const { width: w, height: h } = page.getViewport({ scale: 1 });
    const paint = async (part: Part, scale: number, lean: number) => {
      const { canvas, c } = sheet(part.w * scale, part.h * scale);
      const view = page.getViewport({ scale, offsetX: -part.x * scale, offsetY: -part.y * scale });
      const [cx, cy] = [(w / 2 - part.x) * scale, (h / 2 - part.y) * scale];
      const a = (-lean * Math.PI) / 180;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      await page.render({ canvas, canvasContext: c, viewport: view, transform: lean ? [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy] : undefined }).promise;
      return canvas;
    };
    const view = page.getViewport({ scale: 1 });
    const text = await page.getTextContent().catch(() => ({ items: [] }));
    const words = text.items.flatMap((i) => {
      if (!("str" in i) || !i.str.trim()) return [];
      const [x, y] = view.convertToViewportPoint(i.transform[4] + i.width / 2, i.transform[5] + i.height / 2);
      return [{ text: i.str, x, y }];
    });
    return { w, h, paint, words, onPaper: true, pages: doc.numPages, page: n, turnTo };
  };
  return turnTo(1);
};

export const openPlan = async (file: File): Promise<OpenPlan> => {
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (/\.(dwg|dxf|rvt|pln|skp)$/i.test(file.name)) throw new PlanProblem("That is a design program's own file. Ask your architect to save the plan as a PDF, then upload the PDF.");
  if (!pdf && !file.type.startsWith("image/")) throw new PlanProblem("Choose a picture or a PDF of your floor plan.");
  if (file.size > 60e6) throw new PlanProblem("That file is larger than 60 MB. Save a smaller copy, or take a screenshot of the plan.");
  return pdf ? fromPdf(file) : fromPicture(file);
};

/* ---------- Reading ---------- */

type Done = ReturnType<typeof work>;
interface Answers { lean: { lean: number }; read: Extract<Done, { part: unknown }>; drawings: { drawings: (Part & { under: boolean })[] } }
const ask = async <T extends Job["task"]>(task: T, canvas: HTMLCanvasElement) => (await hand(task, canvas)) as Answers[T];
const hand = async (task: Job["task"], canvas: HTMLCanvasElement): Promise<Done> => {
  const { data } = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  const job: Job = { task, w: canvas.width, h: canvas.height, points: data.buffer as ArrayBuffer };
  const alone = async () => (await import("@/lib/plan-worker")).work(job);
  if (typeof Worker === "undefined") return alone();
  return new Promise<Done>((done, fail) => {
    const helper = new Worker(new URL("./plan-worker.ts", import.meta.url), { type: "module" });
    helper.onmessage = ({ data }: MessageEvent<{ done?: Done; failed?: string }>) => { helper.terminate(); if (data.done) done(data.done); else fail(new Error(data.failed)); };
    // Some browsers can't start one. The page then pauses for a moment, but it still works.
    helper.onerror = () => { helper.terminate(); alone().then(done, fail); };
    helper.postMessage(job);
  });
};

/** Size at which plans are read, for the longer side */
const SIDE = 1400;

/** A floor plan found on a sheet */
export interface Found {
  plan: FloorPlan;
  /** Where it is on the sheet */
  part: Part;
  /** Points of its picture for each point of the sheet */
  scale: number;
  /** The drawing says its scale, so the size is known */
  sure: boolean;
  /** How much it looks like a building */
  score: number;
  /** Which floor the words beside it say it is: 0 for the ground */
  level?: number;
  /** What is written on it, for naming the rooms */
  words: Words;
}

/** Small pictures are enlarged, because walls a few points thick are hard to tell from other lines */
const fit = (open: OpenPlan, p: Part) => Math.min(SIDE / Math.max(p.w, p.h), open.onPaper ? 12 : 2.4);

/** Cutting between the points of a picture blurs its thin lines, so parts begin and end on whole ones */
const whole = ({ x, y, w, h }: Part): Part => { const [a, b] = [Math.floor(x), Math.floor(y)]; return { x: a, y: b, w: Math.ceil(x + w) - a, h: Math.ceil(y + h) - b }; };

/** Finds the walls, doors, windows and rooms in one part of a drawing. If two plans turn out to be in it, they come back apart. */
export const read = async (open: OpenPlan, only?: Part, turns = 0): Promise<Found[]> => {
  let part: Part = whole(only ?? { x: 0, y: 0, w: open.w, h: open.h });
  let scale = fit(open, part);
  let canvas = await open.paint(part, scale, 0);
  const { lean } = await ask("lean", canvas);
  let level = Math.abs(lean) > 0.25 ? lean : 0;
  if (level) canvas = await open.paint(part, scale, level);
  let found = await ask("read", canvas);
  // A small or faint plan may read better a little smaller, or without turning it. Keep whichever finds the most of a building.
  // One that is much longer one way may be two plans side by side, so look for the join between them as well.
  const joins = (seen: typeof found, k: number) => (seen.reading.seams ?? []).map((s) => ({ ...s, at: s.at / k }));
  let seams = joins(found, scale);
  const shape = found.part.w / (found.part.h || 1);
  if (found.reading.score < 0.6 || (!seams.length && (shape > 1.5 || shape < 0.6))) {
    const worth = ({ reading, part: p }: typeof found, k: number) => reading.score * Math.sqrt((p.w * p.h) / (k * k));
    const other = await Promise.all([...(level ? [[scale, 0]] : []), [scale * 0.83, 0], [scale * 0.68, 0]].map(async ([k, turned]) => { const c = await open.paint(part, k, turned); return { k, turned, c, seen: await ask("read", c) }; }));
    const best = other.sort((a, b) => worth(b.seen, b.k) - worth(a.seen, a.k))[0];
    // Joins that show at any size, each once
    for (const s of other.flatMap((o) => joins(o.seen, o.k))) if (!seams.some((q) => q.level === s.level && Math.abs(q.at - s.at) < (s.level ? part.h : part.w) * 0.04)) seams = [...seams, s];
    if (found.reading.score < 0.6 && worth(best.seen, best.k) > worth(found, scale) * 1.1) { found = best.seen; canvas = best.c; scale = best.k; level = best.turned; }
  }
  const { score } = found.reading;
  // The two floors of a house are about the same size, so begin in the middle
  const middle = ({ at, level: flat }: (typeof seams)[number]) => Math.abs(at / (flat ? part.h : part.w) - 0.5);
  for (const seam of turns < 3 ? seams.sort((a, b) => middle(a) - middle(b)).slice(0, 2) : []) {
    const { at } = seam;
    const halves = seam.level ? [{ ...part, h: at }, { ...part, y: part.y + at, h: part.h - at }] : [{ ...part, w: at }, { ...part, x: part.x + at, w: part.w - at }];
    const two = await Promise.all(halves.map((p) => read(open, p, turns + 1)));
    // On a wide sheet a join in the very middle is nearly sure, even if one of the two is hard to read
    if (two.every((l) => l[0]?.score > score * (!seam.level && part.w > part.h * 1.4 && middle(seam) < 0.05 ? 0.35 : 0.55))) return two.flat();
  }
  if (!found.reading.walls.length) return [];
  const closer = whole({ x: part.x + found.part.x / scale, y: part.y + found.part.y / scale, w: found.part.w / scale, h: found.part.h / scale });
  // Room for another floor beside this one?
  const beside = [{ ...part, w: closer.x - part.x }, { ...part, x: closer.x + closer.w, w: part.x + part.w - closer.x - closer.w }].filter((p) => p.w > closer.w * 0.55)
    .concat([{ ...part, h: closer.y - part.y }, { ...part, y: closer.y + closer.h, h: part.y + part.h - closer.y - closer.h }].filter((p) => p.h > closer.h * 0.55));
  const others = turns < 2 && only ? (await Promise.all(beside.map((p) => read(open, p, turns + 1)))).flat() : [];
  // Look again, closer, at just the building
  const next = fit(open, closer);
  if (next > scale * 1.2) {
    const second = await open.paint(closer, next, level);
    const again = await ask("read", second);
    if (again.reading.walls.length >= found.reading.walls.length * 0.6 && again.reading.score > found.reading.score * 0.75) { found = again; part = closer; scale = next; canvas = second; }
  }

  // Keep a small copy of the part that was read, to check the walls against
  const around = found.part;
  const small = sheet(around.w, around.h);
  small.c.drawImage(canvas, -around.x, -around.y);
  const picture = small.canvas.toDataURL("image/jpeg", 0.55);
  const walls = found.reading.walls.map((w): PlanWall => ({ ...w, a: [w.a[0] - around.x, w.a[1] - around.y], b: [w.b[0] - around.x, w.b[1] - around.y] }));
  const place: Part = { x: part.x + around.x / scale, y: part.y + around.y / scale, w: around.w / scale, h: around.h / scale };

  // Words on a PDF name the rooms, and its scale can confirm the size
  const words = open.words.map((t) => {
    const [cx, cy, a] = [open.w / 2, open.h / 2, (-level * Math.PI) / 180];
    const [x, y] = [cx + (t.x - cx) * Math.cos(a) - (t.y - cy) * Math.sin(a), cy + (t.x - cx) * Math.sin(a) + (t.y - cy) * Math.cos(a)];
    return { text: t.text, x: (x - place.x) * scale, y: (y - place.y) * scale };
  });
  walls.push(...garageDoors(walls, guessScale(walls), small.c.getImageData(0, 0, small.canvas.width, small.canvas.height)));
  let feet = guessScale(walls);
  let sure = false;
  if (open.onPaper) {
    const scales = [...open.words.map((w) => w.text).join(" ").matchAll(/1\s*:\s*(\d{2,3})\b/g)].map((m) => (Number(m[1]) * 0.352778) / 304.8 / scale);
    const near = scales.sort((a, b) => Math.abs(Math.log(a / feet)) - Math.abs(Math.log(b / feet)))[0];
    if (near && Math.abs(Math.log(near / feet)) < 0.16) { feet = near; sure = true; }
  }
  const title = words.map((t) => ({ level: levelIn(t.text), far: Math.hypot(Math.max(0, -t.x, t.x - around.w), Math.max(0, -t.y, t.y - around.h)) })).filter((t) => t.level !== undefined && t.far < around.h * 0.35).sort((a, b) => a.far - b.far)[0];
  const plan: FloorPlan = { walls: settle(walls, feet), feet, at: [0, 0], w: small.canvas.width, h: small.canvas.height, picture, names: [] };
  return [{ plan, part: place, scale, sure, score: found.reading.score, level: title?.level, words: words.filter((t) => t.x > 0 && t.y > 0 && t.x < around.w && t.y < around.h) }, ...others];
};

/**
 * Garage doors are often drawn as thin lines from one side of the garage to the other, which look like nothing at all beside the walls.
 * Looks for two long walls that stop level with each other, with an unbroken line between their ends.
 */
const garageDoors = (walls: PlanWall[], feet: number, { data, width, height }: ImageData): PlanWall[] => {
  const dark = (x: number, y: number) => {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i < 0 || j < 0 || i >= width || j >= height) return false;
    const n = (j * width + i) * 4;
    return data[n] * 0.3 + data[n + 1] * 0.59 + data[n + 2] * 0.11 < 150;
  };
  const apart = (p: [number, number], w: PlanWall) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const at = Math.min(len, Math.max(0, (p[0] - w.a[0]) * ux + (p[1] - w.a[1]) * uy));
    return Math.hypot(w.a[0] + ux * at - p[0], w.a[1] + uy * at - p[1]);
  };
  /** Ends of long walls that no other wall meets, and which way each wall runs back from there */
  const ends = walls.flatMap((w) => ([[w.a, w.b], [w.b, w.a]] as const).flatMap(([p, q]) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return len * feet > 13 && walls.every((o) => o === w || apart(p, o) > w.t * 1.3) ? [{ p, w, back: [(q[0] - p[0]) / len, (q[1] - p[1]) / len] as const }] : [];
  }));
  const out: PlanWall[] = [];
  ends.forEach((one, i) => ends.slice(i + 1).forEach((two) => {
    const wide = Math.hypot(two.p[0] - one.p[0], two.p[1] - one.p[1]);
    const [ux, uy] = [(two.p[0] - one.p[0]) / wide, (two.p[1] - one.p[1]) / wide];
    if (wide * feet < 8 || wide * feet > 24 || one.back[0] * two.back[0] + one.back[1] * two.back[1] < 0.98 || Math.abs(ux * one.back[0] + uy * one.back[1]) > 0.08) return;
    const t = Math.max(one.w.t, two.w.t);
    const spot = (s: number, off: number): [number, number] => [one.p[0] + ux * s + one.back[0] * off, one.p[1] + uy * s + one.back[1] * off];
    if (walls.some((o) => o !== one.w && o !== two.w && [0.25, 0.5, 0.75].some((k) => apart(spot(wide * k, t / 2), o) < t * 1.5))) return;
    // A line counts when at least nine tenths of its length is there, so a row of dashes doesn't
    const lines: number[] = [];
    for (let off = -t; off <= t * 2; off += 1) {
      let [n, k] = [0, 0];
      for (let s = wide * 0.15; s < wide * 0.85; s++) { n++; if (dark(...spot(s, off)) || dark(...spot(s, off + 1))) k++; }
      if (k > n * 0.9) lines.push(off);
    }
    if (!lines.length || lines[lines.length - 1] - lines[0] > t * 1.6) return;
    const middle = (lines[0] + lines[lines.length - 1] + 1) / 2;
    // Short pieces of real wall may stand at both sides of the door
    const thick = (s: number) => { let k = 0; for (let i = -2; i <= 2; i++) if (dark(...spot(s, middle + i * t * 0.18))) k++; return k > 3; };
    const reach = (from: number, step: number) => { let s = from; while (s > 0 && s < wide && thick(s)) s += step; return s; };
    const [s0, s1] = [reach(t * 0.6, 1), reach(wide - t * 0.6, -1)];
    if ((s1 - s0) * feet < 7.2) return;
    out.push({ a: spot(0, middle), b: spot(wide, middle), t, openings: [{ at: (s0 + s1) / 2, w: s1 - s0, kind: "door" }] });
  }));
  return out;
};

/** Which floor a title is about: 0 for the ground. "First floor" is 1 here; see `readSheet` for drawings that count from one. */
const levelIn = (words: string) => {
  const t = words.toLowerCase();
  if (!/floor|storey|level/.test(t)) return undefined;
  return /ground/.test(t) ? 0 : /first|1st|upper/.test(t) ? 1 : /second|2nd/.test(t) ? 2 : /third|3rd/.test(t) ? 3 : undefined;
};

const lapOf = (a: Part, b: Part) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const sizeOf = (p: Part) => p.w * p.h;

/** How far a plan's paper goes on above it, where it was laid over a photo */
const overPhoto = async (open: OpenPlan, { x, y, w, h }: Part): Promise<Part | undefined> => {
  const [up, k] = [Math.min(y, h * 0.4), Math.min(1, 300 / w)];
  const { width, height, data } = await (async () => { const c = await open.paint({ x, y: y - up, w, h: up + h }, k, 0); return c.getContext("2d")!.getImageData(0, 0, c.width, c.height); })();
  const light = (row: number) => Array.from({ length: width }, (_, i) => { const n = (row * width + i) * 4; return data[n] * 0.3 + data[n + 1] * 0.59 + data[n + 2] * 0.11; });
  const from = Math.round(up * k);
  const paper = Array.from({ length: 24 }, (_, i) => light(Math.min(height - 1, from + Math.floor((i * (height - from)) / 24)))).flat().sort((a, b) => a - b);
  const pale = paper[Math.floor(paper.length * 0.6)] * 0.88;
  let top = from;
  // Walls and beds make some rows dark, so look a little further before stopping
  for (let row = from - 1; row >= 0 && top - row < h * k * 0.03 + 3; row--) if (light(row).filter((v) => v > pale).length > width * 0.45) top = row;
  const more = (from - top) / k;
  return more > h * 0.04 ? { x: Math.max(0, x - w * 0.03), y: y - more - h * 0.01, w: w * 1.06, h: h + more + h * 0.02 } : undefined;
};

/** Every floor plan on a sheet, leaving out photos, titles and tables. The one most likely to be the ground floor comes first. */
export const readSheet = async (open: OpenPlan): Promise<Found[]> => {
  const long = Math.max(open.w, open.h);
  const scale = open.onPaper || long > SIDE ? Math.min(open.onPaper ? 4 : 1, (SIDE * 2) / long) : Math.min(2.4, SIDE / long);
  const { drawings } = await ask("drawings", await open.paint({ x: 0, y: 0, w: open.w, h: open.h }, scale, 0));
  const parts = drawings.map((p) => ({ x: p.x / scale, y: p.y / scale, w: p.w / scale, h: p.h / scale }));
  const under = drawings.filter((p) => p.under).map((p) => p.y / scale);
  let all: Found[] = [];
  // A few at a time, so an older laptop isn't swamped
  for (let i = 0; i < parts.length; i += 3) all.push(...(await Promise.all(parts.slice(i, i + 3).map((p) => read(open, p)))).flat());
  if (!all.length) all = await read(open);
  const large = Math.max(...all.map((f) => sizeOf(f.part)));
  const worth = (f: Found) => f.score * (sizeOf(f.part) / large) ** 0.25;
  all.sort((a, b) => worth(b) - worth(a));
  const kept: Found[] = [];
  for (const f of all) if (worth(f) > worth(all[0]) * 0.15 && sizeOf(f.part) > large * 0.3 && kept.every((k) => lapOf(k.part, f.part) < 0.4 * Math.min(sizeOf(k.part), sizeOf(f.part)))) kept.push(f);
  // A plan laid partly over the photo has lost its top with it
  await Promise.all(kept.map(async (f, i) => {
    if (!under.some((y) => Math.abs(y - f.part.y) < f.part.h * 0.03)) return;
    const taller = await overPhoto(open, f.part);
    const [again] = taller ? await read(open, taller, 3) : [];
    if (again && again.score * Math.sqrt(sizeOf(again.part)) > f.score * Math.sqrt(sizeOf(f.part)) * 1.02) kept[i] = again;
  }));
  // Some drawings call the ground floor "first floor"
  if (!kept.some((f) => f.level === 0) && kept.some((f) => f.level === 1)) for (const f of kept) if (f.level) f.level--;
  const row = Math.min(...kept.map((f) => f.part.h)) * 0.5;
  return kept.slice(0, 6).sort((a, b) => (a.level ?? 9) - (b.level ?? 9) || (Math.abs(a.part.y - b.part.y) > row ? a.part.y - b.part.y : a.part.x - b.part.x));
};

/** Makes a house of floors from the same file, from the ground up. They share one scale, so every door helps to judge it. */
export const stack = (floors: Found[]): HousePlan => {
  const onSheet = floors.flatMap(({ plan, scale }) => plan.walls.map((w) => ({ ...w, t: w.t / scale, openings: w.openings.map((o) => ({ ...o, w: o.w / scale })) })));
  const wide = Math.max(...floors.flatMap(({ plan, scale }) => spanOf(plan.walls).map((n) => n / scale)));
  const known = floors.find((f) => f.sure);
  const feet = known ? known.plan.feet * known.scale : guessScale(onSheet, wide);
  const out: FloorPlan[] = [];
  for (const [i, { plan, scale, words }] of floors.entries()) {
    const sized = named({ ...plan, feet: feet / scale }, words, i > 0);
    out.push(i ? standOn(out[i - 1], sized) : sized);
  }
  return { floors: out, sheet: feet };
};

/** Plain gaps in the outside walls are nearly always doors, and so are window lines inside the house */
const settle = (walls: PlanWall[], feet: number): PlanWall[] => {
  if (!walls.length) return walls;
  const shape = shapeOf(walls);
  return walls.map((w) => ({ ...w, openings: w.openings.map((o) => {
    const outside = isOutside(shape, w, o.at);
    const wide = o.w * feet;
    if (outside && o.kind === "gap" && wide < 4.6) return { ...o, kind: "door" as const };
    if (!outside && o.kind === "window") return { ...o, kind: wide < 3.8 ? ("door" as const) : ("gap" as const) };
    return o;
  }) }));
};

type Words = { text: string; x: number; y: number }[];
/** Gives every room a name: from the words on it, or a guess from its size */
export const named = (plan: FloorPlan, words: Words = [], upstairs = false): FloorPlan => {
  const { feet, at } = plan;
  const walls = inFeet(plan);
  if (!walls.length) return plan;
  const shape = shapeOf(walls);
  const found = roomsOf(shape);
  const { rooms, ids } = found;
  const guesses = guessKinds(shape, found, walls, upstairs);
  const id = (x: number, y: number) => ids[Math.floor((y - shape.y0) / shape.cell) * shape.w + Math.floor((x - shape.x0) / shape.cell)];
  const spots = words.map((t) => ({ kind: kindOf(t.text), room: id(t.x * feet + at[0], t.y * feet + at[1]) }));
  return { ...plan, names: rooms.map((r, n) => ({ x: (r.x - at[0]) / feet, y: (r.y - at[1]) / feet, kind: (spots.find((s) => s.kind && s.room === r.id)?.kind ?? guesses[n]) as RoomKind })) };
};
