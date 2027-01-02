import { useEffect, useRef, useState } from "react";
import type { Answer, Question } from "@/lib/stand-plan";

const WAIT = 250;

/** Looks for the houses that fit, away from the page. It starts again when the question changes, and keeps the old answer until the new one is there. */
export const useStandAnswer = (question: Question | null) => {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null);

  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => {
    if (!question) { setAnswer(null); setBusy(false); return; }
    let over = false;
    setBusy(true);
    const done = (next: Answer) => { if (!over) { setAnswer(next); setBusy(false); } };
    const here = async () => { const { answer: work } = await import("@/lib/stand-plan"); if (!over) done(work(question)); };
    const timer = setTimeout(() => {
      // What it was still working on is no longer needed
      worker.current?.terminate();
      try {
        const helper = new Worker(new URL("../lib/stand-worker.ts", import.meta.url), { type: "module" });
        worker.current = helper;
        helper.onmessage = ({ data }: MessageEvent<{ done?: Answer }>) => { if (data.done) done(data.done); else void here(); };
        helper.onerror = () => void here();
        helper.postMessage(question);
      } catch {
        void here();
      }
    }, WAIT);
    return () => { over = true; clearTimeout(timer); };
  }, [question]);

  return { answer, busy };
};
