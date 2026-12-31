import { useCallback, useRef } from "react";

/**
 * Lets a thumb pull a sheet down to close it, on a phone or tablet. Give the result to the sheet as its ref.
 * A sheet with something to fill in only moves by its heading (.grip), so scrolling can't lose what was typed.
 */
export const usePullDown = (onClose: () => void) => {
  const close = useRef(onClose);
  close.current = onClose;
  return useCallback((panel: HTMLElement | null) => {
    if (!panel) return;
    let [from, by, held] = [0, 0, false];
    const slide = (to: string) => { panel.style.transition = "transform 0.18s ease-out"; panel.style.transform = to; };

    panel.addEventListener("touchstart", (e) => {
      const byHeading = !!(e.target as Element).closest(".grip");
      held = e.touches.length === 1 && matchMedia("(max-width: 1023px)").matches && panel.scrollTop <= 0
        && (byHeading || !panel.querySelector("input, select, textarea, .touch-none"));
      [from, by] = [e.touches[0].clientY, 0];
    }, { passive: true });
    panel.addEventListener("touchmove", (e) => {
      if (!held) return;
      const moved = e.touches[0].clientY - from;
      if (moved < 0 && !by) { held = false; return; } // Upwards is scrolling
      by = Math.max(0, moved);
      if (e.cancelable) e.preventDefault();
      panel.style.transition = "none";
      panel.style.transform = `translateY(${by}px)`;
    }, { passive: false });
    panel.addEventListener("touchend", () => {
      if (!held || !by) return;
      held = false;
      if (by < Math.min(120, panel.offsetHeight / 3)) return slide("");
      slide("translateY(100%)");
      setTimeout(() => { close.current(); panel.style.transform = ""; }, 180);
    });
    panel.addEventListener("touchcancel", () => { held = false; slide(""); });
  }, []);
};
