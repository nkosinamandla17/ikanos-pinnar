declare global {
  interface Window {
    /** Set in index.html, before any other code: the last button pressed while nothing worked yet */
    early?: { press: (e: MouseEvent) => void; button?: HTMLButtonElement; place?: number };
  }
}

const nameOf = (b: HTMLButtonElement) => b.getAttribute("aria-label") ?? b.textContent;

/** On a slow phone people press a button before the page's code has arrived. Nobody should have to press twice, so it is done for them. */
export const pressEarly = (root: HTMLElement) => {
  const { early } = window;
  if (!early) return;
  // The finished page replaces the ready-made one in a single step
  new MutationObserver((_, watcher) => {
    watcher.disconnect();
    removeEventListener("click", early.press, true);
    if (!early.button) return;
    const name = nameOf(early.button);
    const buttons = [...root.querySelectorAll("button")];
    // Usually it is in the same place. If not, one with the same words will do; any other button must not be pressed.
    const again = [buttons[early.place ?? 0], ...buttons].find((b) => b && nameOf(b) === name);
    setTimeout(() => again?.click());
  }).observe(root, { childList: true });
};
