import { answer, type Question } from "@/lib/stand-plan";

/** Looks for houses away from the page, so the page keeps answering to taps */
if (typeof document === "undefined" && typeof self !== "undefined") self.onmessage = (e: MessageEvent<Question>) => {
  try { self.postMessage({ done: answer(e.data) }); } catch (error) { self.postMessage({ failed: String(error) }); }
};
