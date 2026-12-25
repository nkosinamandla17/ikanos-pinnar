import type { Post } from "@/lib/posts";

const video = (youtube: string, date: string, source: string, title: string, body: string): Post =>
  ({ id: `yt-${youtube}`, kind: "video", title, body, source, date, link: `https://www.youtube.com/watch?v=${youtube}`, published: true });
const news = (id: string, date: string, source: string, link: string, title: string, body: string): Post =>
  ({ id, kind: "news", title, body, source, date, link, published: true });

/**
 * Real stories and videos, last checked on 25 December 2026. Staff add newer ones on the News page.
 * The summaries are ours. Take one out here if it goes out of date.
 */
export const STARTER_POSTS: Post[] = [
  news("better-buildings", "2026-12-09", "The Financial Gazette", "https://fingaz.co.zw/2026/12/09/zimbabwe-needs-better-buildings/", "Opinion: Zimbabwe needs better buildings, not just more of them",
    "A Financial Gazette column argues that developers should be judged on whether people can live well in a new suburb, not on how many stands they sell. It points to a national backlog of more than 1.25 million homes, and to buyers whose stands still lack good roads, water or power.\n\nFor buyers: visit the area and ask what is already working, not what is promised."),
  news("deeds-july-2027", "2026-09-11", "Open Parly ZW", "https://openparly.com/unvalidated-title-deeds-to-lose-formal-recognition-in-11-months/", "Paper title deeds must be validated by July 2027",
    "Justice Minister Ziyambi Ziyambi told Parliament that the digital land register becomes the only official record when the 24-month validation period ends in July 2027. After that, a paper deed that hasn't been validated can't be used to sell or transfer land.\n\nThe owner still owns the property. If you're buying, ask whether the seller's deed has been validated."),
  news("estates-deadline", "2026-07-22", "AllAfrica", "https://allafrica.com/stories/202607230128.html", "Residents ask for more time to finish deceased estates",
    "The Master of the High Court told families and executors to conclude registered deceased estates by 31 July 2026. The residents' association ZURRA asked for an extension, saying many families can't afford the fees.\n\nIf you're waiting to inherit a property, ask the Master's office where the estate stands."),
  news("unserviced-stands", "2026-07-10", "Propertyzone", "https://www.propzone.co.zw/en/knowledge-base/buyer-protection/zimbabwe-parallel-development-ban-2026-buyers-developers-guide/", "Stands can't be sold before roads, water and sewer are finished",
    "Local Government Minister Daniel Garwe announced in late June that developers must complete and certify services before they sell stands. The proof is a Certificate of Compliance from the council.\n\nAsk the council, not the seller, whether the development has one."),
  news("no-forfeiture", "2026-06-03", "CITE", "https://cite.org.zw/homeowners-will-not-lose-properties-under-title-deeds-validation-programme/", "Homes won't be taken over unvalidated deeds, says registrar",
    "Deputy Chief Registrar Thulani Sibanda said no property will go to the State because its deed wasn't validated. But the owner won't be able to sell it or get a mortgage with the old paper deed once the period ends."),
  news("building-reforms", "2026-05-12", "Property.co.zw", "https://www.property.co.zw/blog/harare-building-plan-approval-a-2026-property-owner-s-guide", "Building fees capped, but you still need approved plans",
    "The government announced changes to make building cheaper and faster, including a cap on what councils charge to approve plans. Some headlines said permits were gone. Harare still requires approval before new buildings and extensions.\n\nGet it in writing before you start."),
  video("8pbb4sKKMzo", "2026-06-02", "Parliament In Focus", "Title deeds for land in Zimbabwe", "From Parliament In Focus, on title deeds for land."),
  video("NJJo-fcX3aA", "2026-05-20", "Digital Land Administration Platform", "Title deeds validation explained, in Ndebele", "The deeds platform's own two-minute explainer on the 2025 title deed rules."),
  video("oVqrUF2sc-w", "2026-05-15", "MM Law Group", "Demystifying the digitisation of title deeds in Zimbabwe", "A law firm on the move from paper to digital title deeds."),
  video("7x9bjWdRgDw", "2026-05-11", "Digital Land Administration Platform", "Title deeds validation explained, in English", "The deeds platform's own two-minute explainer on the 2025 title deed rules."),
  video("zXvXD8HWkOk", "2025-02-28", "GlobalJusticeTalk", "What to check before buying property with a title deed", "On the checks to make when buying titled property in Zimbabwe."),
];
