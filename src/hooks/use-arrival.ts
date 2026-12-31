import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** What another page can send along: open the form for a new one, look for these words, or invite the tenant with this lease */
interface Sent { add?: boolean; find?: string; invite?: string }

/** Runs each time someone is sent here with something to do, also when this page is already open. Not on Back or reload. */
export const useArrival = (act: (sent: Sent) => void) => {
  const { key, state } = useLocation();
  const way = useNavigationType();
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => { if (state && way !== "POP") latest.current(state as Sent); }, [key, state, way]);
};

const spot = (words: string) => {
  const walk = document.createTreeWalker(document.getElementById("main")!, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement!;
    if (!walk.currentNode.textContent!.includes(words)) continue;
    const fold = el.closest("details");
    if (fold && !el.closest("summary")) fold.open = true;
    if (el.getClientRects().length) return el.closest<HTMLElement>("li, tr, article") ?? el;
  }
};

/** Scrolls to the words someone came for and marks them for a moment, once the page that has them is there */
export const useFind = () => {
  const { key, state } = useLocation();
  const way = useNavigationType();
  useEffect(() => {
    const words = (state as Sent | null)?.find;
    if (!words || way === "POP") return;
    document.querySelectorAll(".found").forEach((el) => el.classList.remove("found"));
    let tries = 0;
    const timer = setInterval(() => {
      const el = spot(words);
      if (el || ++tries > 40) clearInterval(timer);
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      el.classList.add("found");
      el.addEventListener("animationend", () => el.classList.remove("found"), { once: true });
    }, 100);
    return () => clearInterval(timer);
  }, [key, state, way]);
};
