import type { Post } from "@/lib/posts";

const SITE = "Ikanós Pinnâh";
/** The one address search engines should list, whichever address someone opened */
export const SITE_URL = "https://pinnar.ultrajoybooking.com";
/** Without a database the site shows sample property, which must not turn up in search as if it were real */
const LIVE = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_KEY);

export interface Head { path: string; title: string; description: string; index: boolean; type?: "article" }

/** Pages for search engines. Titles stay under about 60 letters and descriptions under about 160, or they get cut off. */
const PUBLIC: Record<string, [title: string, description: string]> = {
  "/": ["Buy, rent or build a home in Zimbabwe", "Buy a house or stand with the checks shown, rent after a 3D tour, see which papers you need, and follow your building project from abroad."],
  "/buy": ["Houses and stands for sale in Zimbabwe", "Look for houses and stands in Zimbabwe by town and price. See which ownership and council checks are done on each one before you make an offer."],
  "/papers": ["Papers to buy or build in Zimbabwe", "Checklists of the papers you need in Zimbabwe to check a stand, buy a house, build, or change ownership, and where to get each one."],
  "/lawyers": ["Property lawyers in Zimbabwe", "Find Zimbabwean law firms that handle property, title deeds and transfers. Prepare your question, then contact the firm directly."],
  "/planner": ["House planner and building costs", "Plan a house for your stand in Zimbabwe. Choose the size and rooms, see it in 3D and get an estimate of what it costs to build."],
  "/floor-plan": ["Floor plan to 3D house, free", "Upload a picture or PDF of your floor plan, with one floor or up to three. See it as a 3D house, choose a modern design, and get a cost in US dollars."],
  "/plan-your-stand": ["What to build on your stand in Zimbabwe", "Type the size and shape of your stand, or upload its drawing. Get houses that fit, with a plan, the building cost in US dollars and the garden that is left."],
  "/house-from-picture": ["House picture to plan and building cost", "Upload a picture of a house you like. Get its size, a plan that could be behind it, and a list of building materials with prices in US dollars."],
  "/stand": ["See your house on your stand, full size", "Stand on your plot in Zimbabwe, point your phone at the ground and see your house there at full size. Send the link to family at the stand. No app needed."],
  "/build": ["Build a house in Zimbabwe from abroad", "Pay for your house stage by stage. Every stage is inspected by someone who isn't the builder, and nothing is paid until you say yes."],
  "/directory": ["Builders and agents in Zimbabwe", "Established builders, building suppliers, estate agents and property lawyers in Zimbabwe, with phone numbers and websites."],
  "/service-providers": ["Electricians, plumbers and builders in Zimbabwe", "See finished work by electricians, plumbers, builders and other trades in Zimbabwe, and what we have checked. Do you do this work? Make your portfolio free."],
  "/news": ["Zimbabwe property news", "News and videos on title deeds, stands, building rules and property in Zimbabwe, in short summaries that link to the original."],
};
export const PUBLIC_PATHS = Object.keys(PUBLIC);

const PRIVATE: Record<string, string> = {
  login: "Sign in", buy: "Property for sale", news: "Property news", tour: "3D tour",
  join: "Your invitation", overview: "Dashboard", units: "Homes and tenants", applications: "Applicants", maintenance: "Repairs", payments: "Rent and costs", messages: "Messages",
  directory: "Builder", "service-providers": "Service provider", portfolio: "My portfolio", "portfolio/requests": "Requests from customers", "portfolio/help": "Help", portfolios: "Service providers", builds: "Building work", builders: "Builders", sales: "Property for sale", funds: "Clients' money", commission: "Commission", account: "My account", tenant: "My home", "tenant/rent": "Rent", "tenant/repairs": "Repairs", "tenant/messages": "Messages",
};
/** Shown when someone sends the link on WhatsApp or by email */
const INVITED = "Your property owner invited you to your home on Ikanós Pinnâh. See your rent, report repairs and write to them.";

const named = (title: string) => `${title} | ${SITE}`;

export const headFor = (pathname: string): Head => {
  const path = pathname.replace(/\/+$/, "") || "/";
  const page = PUBLIC[path];
  if (page) return { path, title: named(page[0]), description: page[1], index: true };
  const section = path.split("/")[1];
  return { path, title: named(PRIVATE[path.slice(1)] ?? PRIVATE[section] ?? "Page not found"), description: section === "join" ? INVITED : PUBLIC["/"][1], index: LIVE && /^\/(buy|tour|service-providers)\/./.test(path) };
};

const short = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/\s+\S*$/, "")}…`);

/** Our own summaries are worth finding. A page that only holds someone else's video isn't. */
export const postHead = (post: Post): Head => ({
  path: `/news/${post.id}`, title: named(post.title), description: short((post.body || post.title).split("\n")[0], 158), index: post.kind === "news", type: "article",
});

/** Facts in the form search engines read */
export const structuredData = (head: Head, post?: Post): object[] => {
  const company = { "@type": "Organization", "@id": `${SITE_URL}/#company`, name: SITE, url: `${SITE_URL}/`, logo: `${SITE_URL}/apple-touch-icon.png`, areaServed: { "@type": "Country", name: "Zimbabwe" } };
  const url = SITE_URL + head.path;
  if (post) {
    return [
      { "@type": "Article", headline: post.title, description: head.description, datePublished: post.date, mainEntityOfPage: url, image: `${SITE_URL}/og-image.jpg`, author: { "@id": company["@id"] }, publisher: company, ...(post.link ? { isBasedOn: post.link } : {}) },
      { "@type": "BreadcrumbList", itemListElement: [["Property news", `${SITE_URL}/news`], [post.title, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
    ];
  }
  if (head.path === "/") return [company, { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE, url: `${SITE_URL}/`, inLanguage: "en-ZW", publisher: { "@id": company["@id"] } }];
  return [{ "@type": "WebPage", name: head.title, description: head.description, url, inLanguage: "en-ZW", isPartOf: { "@id": `${SITE_URL}/#site` } }];
};
