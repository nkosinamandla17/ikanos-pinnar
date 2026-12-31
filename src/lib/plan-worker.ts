import { drawingsOn, greyOf, leanOf, partOf, readPlan } from "@/lib/read-plan";

/** Reads a picture away from the page, so the page keeps answering to taps */
export type Job = { task: "lean" | "read" | "drawings"; w: number; h: number; points: ArrayBuffer };
export const work = ({ task, w, h, points }: Job) => {
  const grey = greyOf(new Uint8Array(points), w, h);
  if (task === "lean") return { lean: leanOf(grey) };
  if (task === "drawings") return { drawings: drawingsOn(grey) };
  const reading = readPlan(grey);
  return { reading, part: partOf(reading, w, h) };
};

if (typeof document === "undefined" && typeof self !== "undefined") self.onmessage = (e: MessageEvent<Job>) => {
  try { self.postMessage({ done: work(e.data) }); } catch (error) { self.postMessage({ failed: String(error) }); }
};
