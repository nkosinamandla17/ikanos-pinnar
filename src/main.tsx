import { startTransition } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { loadPage } from "@/lib/pages";
import "./index.css";

// A transition is drawn in short steps, so the page answers to taps and scrolling meanwhile
const start = () => startTransition(() => createRoot(document.getElementById("root")!).render(
  // The router itself has none: the search boxes on Buy are kept in the address, and typing has to show at once
  <App router={(routes) => <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>{routes}</BrowserRouter>} />,
));
// Public pages arrive already filled in (scripts/prerender.mjs). They stay on screen until the code for the page is here.
loadPage(location.pathname).then(start, start);
