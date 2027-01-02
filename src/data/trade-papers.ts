import type { TradeKind } from "@/lib/trades";

/** When the pages behind these were last read. Prices and dates change with every round of tests, so check them again now and then. */
export const TRADE_PAPERS_CHECKED = "2027-01-02";

export interface TradePaper {
  title: string;
  text: string;
  /** What to take along */
  bring?: string[];
  source?: { name: string; url: string };
  /** We found no rule we could confirm, so this is a question to ask and not a fact */
  ask?: true;
  /** Empty: for every trade */
  trades?: TradeKind[];
}

export const TRADE_PAPERS: TradePaper[] = [
  {
    title: "Trade test certificate",
    text: "The Industrial Training and Trade Testing Department of the Ministry of Higher Education tests you on the work you already do. You can take the test without a college certificate. Class 1 is the highest and asks for five years of work. Class 2 asks for four, Class 3 for three and Class 4 for two. In November 2025 the theory test cost $18 (Class 4) to $43 (Class 1), and the practical test $40 to $95. Ask for the next dates and today's prices before you travel.",
    bring: ["Certified copies of your birth certificate and national ID", "Three small colour photos", "A reference letter on a letterhead, or your National Certificate results"],
    source: { name: "Ziyah News, 27 October 2025", url: "https://ziyahnews.co.zw/gvt-opens-registration-for-november-trade-tests/" },
  },
  {
    title: "A reference letter",
    text: "Ask someone you worked for to write what you did, when, and how to reach them. An employer can put it on their letterhead, which the trade test asks for too.",
  },
  {
    title: "Membership of a builders' association",
    text: "The Zimbabwe Building Contractors Association has represented new and growing building firms since 1985, also in electrical work. Ask what it costs and what you have to show.",
    source: { name: "Its yearbook for 2025", url: "https://issuu.com/structuredesign/docs/zbca_yearbook_2025" },
    trades: ["builder", "contractor", "roofer", "electrician"],
  },
  {
    title: "A registered business",
    text: "You can start under your own name. Some customers only hire a registered business. A private business corporation is a simple kind, and registering one starts with a search for a free name at the Companies and Intellectual Property Office.",
    source: { name: "Cliffe Dekker Hofmeyr, a law firm", url: "https://www.cliffedekkerhofmeyr.com/en/guides/africa-corporate/zimbabwe/incorporation-process/what-is-the-process-of-setting-up-a-company.html" },
  },
  { title: "Ask the electricity company", text: "Ask ZETDC who may sign for the wiring of a new house, and what they want to see before they connect it.", ask: true, trades: ["electrician"] },
  { title: "Ask your council", text: "Ask whether a plumber has to register with the council before connecting to its water pipes or sewers.", ask: true, trades: ["plumber"] },
  { title: "Ask about solar", text: "The Herald has reported that the Zimbabwe Energy Regulatory Authority will license people who install solar. Ask the authority what you need before you take on solar work.", source: { name: "The Herald", url: "https://www.heraldonline.co.zw/zera-to-license-solar-installers-enforce-quality-checks-under-new-regulations/" }, ask: true, trades: ["solar", "electrician"] },
];

/** For "Take a good photo" */
export const PHOTO_TIPS = ["Take it in daylight, and wipe the lens first.", "Stand back, so that the whole job is in the picture. Then take one from close by.", "Clear away tools and rubbish.", "A photo from before the work shows how much you did.", "Ask the customer first. Leave out people, house numbers and car number plates."];
