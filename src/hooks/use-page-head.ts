import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { SITE_URL, headFor, type Head } from "@/lib/seo";

const set = (selector: string, attribute: string, value: string) => document.head.querySelector(selector)?.setAttribute(attribute, value);

const apply = (head: Head) => {
  if (!document.head.querySelector('link[rel="canonical"]')) document.head.append(Object.assign(document.createElement("link"), { rel: "canonical" }));
  document.title = head.title;
  set('link[rel="canonical"]', "href", SITE_URL + head.path);
  set('meta[name="robots"]', "content", head.index ? "index, follow, max-image-preview:large" : "noindex");
  set('meta[name="description"]', "content", head.description);
  set('meta[property="og:title"]', "content", head.title);
  set('meta[property="og:description"]', "content", head.description);
  set('meta[property="og:url"]', "content", SITE_URL + head.path);
};

// The server only builds the text of a page, where layout effects do nothing but warn
const useEarly = import.meta.env.SSR ? useEffect : useLayoutEffect;

/** Names the page for the browser tab and search. Early, so a page's own name below comes after it. */
export const useSectionHead = () => {
  const { pathname } = useLocation();
  useEarly(() => apply(headFor(pathname)), [pathname]);
};

/** For pages about one thing, such as a property. Undefined while it loads. */
export const usePageHead = (head: Partial<Head> | undefined) => {
  const { pathname } = useLocation();
  const text = head && JSON.stringify(head);
  useEffect(() => { if (text) apply({ ...headFor(pathname), ...JSON.parse(text) as Partial<Head> }); }, [pathname, text]);
};
