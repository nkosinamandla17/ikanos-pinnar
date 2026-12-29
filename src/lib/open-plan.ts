import { guessKinds, guessScale, inFeet, kindOf, roomsOf, shapeOf, type FloorPlan, type PlanWall, type RoomKind } from "@/lib/floor-plan";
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
const ask = async (task: Job["task"], canvas: HTMLCanvasElement): Promise<Done> => {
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

/** Finds the walls, doors, windows and rooms. Give a part to read only that much of the drawing. */
export const read = async (open: OpenPlan, only?: Part): Promise<FloorPlan> => {
  let part: Part = only ?? { x: 0, y: 0, w: open.w, h: open.h };
  // Small pictures are enlarged, because walls a few points thick are hard to tell from other lines
  const fit = (p: Part) => Math.min(SIDE / Math.max(p.w, p.h), open.onPaper ? 12 : 2.4);
  let scale = fit(part);
  let canvas = await open.paint(part, scale, 0);
  const { lean = 0 } = (await ask("lean", canvas)) as { lean: number };
  const level = Math.abs(lean) > 0.25 ? lean : 0;
  if (level) canvas = await open.paint(part, scale, level);
  let found = (await ask("read", canvas)) as Extract<Done, { part: unknown }>;
  if (found.reading.walls.length) {
    // Look again, closer, at just the building
    const closer: Part = { x: part.x + found.part.x / scale, y: part.y + found.part.y / scale, w: found.part.w / scale, h: found.part.h / scale };
    const next = fit(closer);
    if (next > scale * 1.2) {
      const second = await open.paint(closer, next, level);
      const again = (await ask("read", second)) as typeof found;
      if (again.reading.walls.length >= found.reading.walls.length * 0.6) { found = again; part = closer; scale = next; canvas = second; }
    }
  }
  const { walls } = found.reading;

  // Keep a small copy of the part that was read, to check the walls against
  const around = walls.length ? found.part : { x: 0, y: 0, w: canvas.width, h: canvas.height };
  const small = sheet(around.w, around.h);
  small.c.drawImage(canvas, -around.x, -around.y);
  const picture = small.canvas.toDataURL("image/jpeg", 0.55);
  const moved = walls.map((w): PlanWall => ({ ...w, a: [w.a[0] - around.x, w.a[1] - around.y], b: [w.b[0] - around.x, w.b[1] - around.y] }));

  // Words on a PDF name the rooms, and its scale can confirm the size
  const words = open.words.map((t) => {
    const [cx, cy, a] = [open.w / 2, open.h / 2, (-level * Math.PI) / 180];
    const [x, y] = [cx + (t.x - cx) * Math.cos(a) - (t.y - cy) * Math.sin(a), cy + (t.x - cx) * Math.sin(a) + (t.y - cy) * Math.cos(a)];
    return { text: t.text, x: (x - part.x) * scale - around.x, y: (y - part.y) * scale - around.y };
  });
  let feet = guessScale(moved);
  if (open.onPaper && moved.length) {
    const scales = [...open.words.map((w) => w.text).join(" ").matchAll(/1\s*:\s*(\d{2,3})\b/g)].map((m) => (Number(m[1]) * 0.352778) / 304.8 / scale);
    const near = scales.sort((a, b) => Math.abs(Math.log(a / feet)) - Math.abs(Math.log(b / feet)))[0];
    if (near && Math.abs(Math.log(near / feet)) < 0.16) feet = near;
  }
  return named({ walls: settle(moved, feet), feet, w: small.canvas.width, h: small.canvas.height, picture, names: [], floors: 1 }, words);
};

/** Plain gaps in the outside walls are nearly always doors, and so are window lines inside the house */
const settle = (walls: PlanWall[], feet: number): PlanWall[] => {
  if (!walls.length) return walls;
  const shape = shapeOf(walls);
  const at = (x: number, y: number) => { const [i, j] = [Math.floor((x - shape.x0) / shape.cell), Math.floor((y - shape.y0) / shape.cell)]; return i < 0 || j < 0 || i >= shape.w || j >= shape.h ? 2 : shape.d[j * shape.w + i]; };
  return walls.map((w) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const [ux, uy] = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    return { ...w, openings: w.openings.map((o) => {
      const off = w.t / 2 + shape.cell * 2;
      const outside = [1, -1].some((s) => at(w.a[0] + ux * o.at - uy * off * s, w.a[1] + uy * o.at + ux * off * s) === 2);
      const wide = o.w * feet;
      if (outside && o.kind === "gap" && wide < 4.6) return { ...o, kind: "door" as const };
      if (!outside && o.kind === "window") return { ...o, kind: wide < 3.8 ? ("door" as const) : ("gap" as const) };
      return o;
    }) };
  });
};

/** Gives every room a name: from the words on it, or a guess from its size */
export const named = (plan: FloorPlan, words: { text: string; x: number; y: number }[] = []): FloorPlan => {
  const { walls, x: mx, y: my } = inFeet(plan);
  if (!walls.length) return plan;
  const shape = shapeOf(walls);
  const found = roomsOf(shape);
  const { rooms, ids } = found;
  const guesses = guessKinds(shape, found, walls);
  const id = (x: number, y: number) => ids[Math.floor((y - shape.y0) / shape.cell) * shape.w + Math.floor((x - shape.x0) / shape.cell)];
  const spots = words.map((t) => ({ kind: kindOf(t.text), room: id((t.x - mx) * plan.feet, (t.y - my) * plan.feet) }));
  return { ...plan, names: rooms.map((r, n) => ({ x: mx + r.x / plan.feet, y: my + r.y / plan.feet, kind: (spots.find((s) => s.kind && s.room === r.id)?.kind ?? guesses[n]) as RoomKind })) };
};
