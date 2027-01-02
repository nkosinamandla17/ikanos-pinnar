import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import font from "@/assets/fonts/radio-canada-latin.woff2";
import { STARTER_POSTS } from "@/data/news";
import { loadPage } from "@/lib/pages";
import { PUBLIC_PATHS, headFor, postHead, structuredData } from "@/lib/seo";
import App from "./App";

export { SITE_URL } from "@/lib/seo";
export { font };

const SOURCES: Record<string, string> = { "/buy": "Buy", "/papers": "Papers", "/lawyers": "Lawyers", "/planner": "Index", "/floor-plan": "FloorPlan", "/stand": "Stand", "/plan-your-stand": "StandPlan", "/house-from-picture": "HousePicture", "/build": "Build", "/directory": "Companies", "/service-providers": "Providers", "/news": "News" };

/** Every page that is built in advance, for scripts/prerender.mjs */
export const pages = async () => {
  const posts = STARTER_POSTS.filter((p) => p.kind === "news");
  const list = [
    ...PUBLIC_PATHS.map((path) => ({ path, file: path === "/" ? "index.html" : `${path.slice(1)}/index.html`, head: headFor(path), post: undefined, source: SOURCES[path], changed: undefined as string | undefined })),
    ...posts.map((post) => ({ path: `/news/${post.id}`, file: `news/${post.id}/index.html`, head: postHead(post), post, source: "News", changed: post.date as string | undefined })),
    // Not for search engines, but its link is sent around, so it needs its own title and text in a preview
    { path: "/join", file: "join/index.html", head: headFor("/join"), post: undefined, source: "Join", changed: undefined },
    { path: "/404", file: "404.html", head: headFor("/404"), post: undefined, source: undefined, changed: undefined },
  ];
  await Promise.all(list.map((p) => loadPage(p.path)));
  return list.map(({ post, ...p }) => ({
    ...p,
    data: p.head.index ? structuredData(p.head, post) : [],
    body: renderToString(<App router={(routes) => <StaticRouter location={p.path} future={{ v7_relativeSplatPath: true }}>{routes}</StaticRouter>} />),
  }));
};

/** The empty page for everything else: accounts, tours and single properties */
export const shell = headFor("/buy/x");
