/*
 * Keeps the website usable with weak internet or none, as on a stand without signal.
 * scripts/prerender.mjs fills in the two lists on every build, which is also how a phone notices a new version.
 *
 *   Pages            from the internet, and from the phone when that fails or takes longer than five seconds
 *   Code             from the phone. Its file names change with every version, so it is never out of date.
 *   Pictures and 3D  from the phone, and renewed for the next time
 *
 * Accounts, payments and everything else in the database never pass through here.
 */
const CORE = /*core*/[];
const CODE_FILES = /*code*/[];
const PAGES = "pages-1", CODE = "code-1", FILES = "files-1";
const isCode = (path) => path.startsWith("/assets/");
const isFile = (path) => /^\/(3d|designs|pdf)\//.test(path) || /\.(png|webp|jpg|svg|ico)$/.test(path);
const pathOf = (url) => new URL(url, location.origin).pathname.replace(/(.)\/$/, "$1");

/** One missing file must not keep the rest from being saved */
const keep = async (paths) => {
  const [pages, code, files] = await Promise.all([PAGES, CODE, FILES].map((n) => caches.open(n)));
  await Promise.allSettled([...new Set(paths)].map(async (path) => {
    const cache = isCode(path) ? code : isFile(path) ? files : pages;
    if (cache !== pages && await cache.match(path)) return;
    const answer = await fetch(path);
    if (answer.ok) await cache.put(path, answer);
  }));
};

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Someone who asked their phone to save data only gets what they open themselves
  event.waitUntil(keep(navigator.connection?.saveData ? ["/app.html"] : CORE));
});

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (![PAGES, CODE, FILES].includes(name)) await caches.delete(name);
  // Old pages ask for old code, so they go together
  if (CODE_FILES.length) {
    const code = await caches.open(CODE);
    for (const r of await code.keys()) if (!CODE_FILES.includes(pathOf(r.url))) await code.delete(r);
    const pages = await caches.open(PAGES);
    for (const r of await pages.keys()) if (!CORE.includes(pathOf(r.url))) await pages.delete(r);
  }
  await self.clients.claim();
})()));

// The page that started this was loaded before it could be saved, so it says what it used
self.addEventListener("message", (event) => {
  const used = Array.isArray(event.data?.keep) ? event.data.keep.filter((u) => new URL(u, location.origin).origin === location.origin).map(pathOf) : [];
  event.waitUntil(keep(used.filter((p, i) => i === 0 || isCode(p) || isFile(p))));
});

const page = async (event) => {
  const cache = await caches.open(PAGES);
  const path = pathOf(event.request.url);
  const saved = await cache.match(path);
  const fresh = fetch(event.request).then((answer) => {
    if (answer.ok && !answer.redirected) event.waitUntil(cache.put(path, answer.clone()));
    return answer;
  });
  try {
    return await (saved ? Promise.race([fresh, new Promise((_, fail) => setTimeout(() => fail(new Error("slow")), 5000))]) : fresh);
  } catch {
    fresh.catch(() => undefined);
    return saved ?? await cache.match("/app.html") ?? Response.error();
  }
};

const code = async (request) => {
  const cache = await caches.open(CODE);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const answer = await fetch(request);
  if (answer.ok) await cache.put(request, answer.clone());
  return answer;
};

const file = async (event) => {
  const cache = await caches.open(FILES);
  const saved = await cache.match(event.request, { ignoreVary: true });
  const fresh = fetch(event.request).then(async (answer) => { if (answer.ok) await cache.put(event.request, answer.clone()); return answer; });
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return saved;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin || request.headers.has("range")) return;
  if (request.mode === "navigate") event.respondWith(page(event));
  else if (isCode(pathname)) event.respondWith(code(request));
  else if (isFile(pathname)) event.respondWith(file(event));
});
