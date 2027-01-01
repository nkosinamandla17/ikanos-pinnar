import { startTransition } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { pressEarly } from "@/lib/early";
import { loadPage } from "@/lib/pages";
import "./index.css";

// A transition is drawn in short steps, so the page answers to taps and scrolling meanwhile
const root = document.getElementById("root")!;
const start = () => startTransition(() => createRoot(root).render(
  // The router itself has none: the search boxes on Buy are kept in the address, and typing has to show at once
  <App router={(routes) => <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>{routes}</BrowserRouter>} />,
));
// Public pages arrive already filled in (scripts/prerender.mjs). They stay on screen until the code for the page is here.
pressEarly(root);
loadPage(location.pathname).then(start, start);

// Keeps opened pages on the phone, for places without signal (public/sw.js). After loading, so it never slows the first visit.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const begin = async () => {
    await navigator.serviceWorker.register("/sw.js");
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ keep: [location.pathname, ...performance.getEntriesByType("resource").map((r) => r.name)] });
  };
  addEventListener("load", () => { begin().catch(() => undefined); }); // The website works without it
}
