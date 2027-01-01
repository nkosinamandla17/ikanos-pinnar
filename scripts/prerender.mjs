// Runs after `vite build`. Writes each public page as finished HTML, so it shows before any code runs
// and search engines and link previews can read it. Also writes 404.html, app.html and the sitemap.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const out = process.argv[2] ?? "dist";
const { SITE_URL, font, pages, shell } = await import(pathToFileURL(join(process.cwd(), "node_modules/.tmp/server/entry-server.js")).href);
const template = await readFile(join(out, "index.html"), "utf8");
const manifest = JSON.parse(await readFile(join(out, ".vite/manifest.json"), "utf8"));

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** The page's own code and what it needs, so the browser fetches it all at once */
const chunks = (key, seen = new Set()) => {
  if (!key || seen.has(key) || manifest[key].isEntry) return seen;
  seen.add(key);
  (manifest[key].imports ?? []).forEach((k) => chunks(k, seen));
  return seen;
};

/** A page that shares code with a part loaded later is listed by name, not by its file */
const pageKey = (source) => {
  const key = Object.keys(manifest).find((k) => k === `src/pages/${source}.tsx` || (manifest[k].isDynamicEntry && manifest[k].name === source));
  if (!key) throw new Error(`${source} has no code in the build`);
  return key;
};

const headTags = (h, data = []) => `
    <title>${esc(h.title)}</title>
    <meta name="description" content="${esc(h.description)}" />
    <meta name="robots" content="${h.index ? "index, follow, max-image-preview:large" : "noindex"}" />${h.path ? `
    <link rel="canonical" href="${SITE_URL}${h.path}" />
    <meta property="og:url" content="${SITE_URL}${h.path}" />` : ""}
    <meta property="og:type" content="${h.type ?? "website"}" />
    <meta property="og:title" content="${esc(h.title)}" />
    <meta property="og:description" content="${esc(h.description)}" />${data.length ? `
    <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": data }).replace(/</g, "\\u003c")}</script>` : ""}
    <link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin />
    `;

const swap = (text, pattern, value) => {
  if (!pattern.test(text)) throw new Error(`index.html has no ${pattern}`);
  return text.replace(pattern, () => value);
};
const write = async (file, head, data, body, source) => {
  const preload = source ? [...chunks(pageKey(source))].map((k) => `<link rel="modulepreload" crossorigin href="/${manifest[k].file}">`).join("\n    ") : "";
  let html = swap(template, /<!--head-->[\s\S]*?<!--\/head-->/, headTags(head, data) + preload);
  html = swap(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  await mkdir(dirname(join(out, file)), { recursive: true });
  await writeFile(join(out, file), html);
};

const list = await pages();
for (const p of list) {
  if (!p.body.includes("<h1")) throw new Error(`${p.path} was built without its content`);
  await write(p.file, p.head, p.data, p.body, p.source);
}
await write("app.html", { ...shell, path: "" }, [], ""); // one file for many addresses, so it names none; the app fills it in

const urls = list.filter((p) => p.head.index).map((p) => `  <url><loc>${SITE_URL}${p.path}</loc>${p.changed ? `<lastmod>${p.changed}</lastmod>` : ""}</url>`);
await writeFile(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
// What a phone keeps for use without internet: these pages with the code they start with, and nothing heavy.
// A page's 3D parts and pictures are kept once someone has used them.
const OFFLINE = ["/", "/planner", "/papers", "/floor-plan", "/stand", "/build"];
const entry = Object.values(manifest).find((m) => m.isEntry);
const code = new Set([entry.file, ...(entry.css ?? []), font.slice(1)]);
for (const p of list) if (OFFLINE.includes(p.path) && p.source) for (const k of chunks(pageKey(p.source))) { code.add(manifest[k].file); (manifest[k].css ?? []).forEach((f) => code.add(f)); }
const worker = await readFile(join(out, "sw.js"), "utf8");
const lists = { core: ["/app.html", ...OFFLINE, ...[...code].map((f) => `/${f}`)], code: (await readdir(join(out, "assets"))).map((f) => `/assets/${f}`) };
await writeFile(join(out, "sw.js"), Object.entries(lists).reduce((text, [name, files]) => {
  if (!text.includes(`/*${name}*/[]`)) throw new Error(`sw.js has no list for ${name}`);
  return text.replace(`/*${name}*/[]`, () => JSON.stringify(files));
}, worker));

await rm(join(out, ".vite/manifest.json"));
console.log(`Built ${list.length} pages and a sitemap with ${urls.length} addresses.`);
