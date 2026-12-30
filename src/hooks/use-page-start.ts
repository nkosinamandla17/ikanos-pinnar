import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { toast } from "sonner";
import { samplePortfolio } from "@/data/seed";
import { useSectionHead } from "@/hooks/use-page-head";
import { usePortfolio } from "@/hooks/use-portfolio";

/** Names the page and starts it at the top */
export const usePageStart = () => {
  const { pathname, hash, key } = useLocation();
  const way = useNavigationType();
  const last = useRef(pathname);
  useSectionHead();

  useEffect(() => {
    const samePage = last.current === pathname;
    last.current = pathname;
    if (way === "POP" && !hash) return; // Back and Forward: the browser returns to where you were
    if (way === "REPLACE" && samePage) return; // A filter changed, so stay put
    if (hash && pathname === "/") document.getElementById(hash.slice(1))?.scrollIntoView();
    else if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash, key, way]); // the key too, so tapping the tab you're on goes back to its start
};

export const useRestore = () => {
  const { data, replace } = usePortfolio();
  return () => {
    replace(samplePortfolio());
    toast("Sample data restored.", { action: { label: "Undo", onClick: () => replace(data) } });
  };
};
