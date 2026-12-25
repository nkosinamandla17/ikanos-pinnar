/** When the rules and links below were last checked */
export const PAPERS_CHECKED = "2026-12-25";

export interface Paper {
  id: string;
  name: string;
  /** What it proves, or why it's needed */
  why: string;
  where: string;
  warning?: string;
  /** Only for these cases. Left out when it always applies. */
  when?: CaseId[];
}
export type CaseId = "sale" | "inherit" | "gift" | "divorce" | "cession";
export interface Guide {
  id: GuideId;
  label: string;
  title: string;
  intro: string;
  papers: Paper[];
  /** When the list depends on what happened */
  cases?: { id: CaseId; label: string; note: string }[];
}
export type GuideId = "stand" | "build" | "house" | "change" | "abroad";

export const GUIDES: Guide[] = [
  {
    id: "stand", label: "Check a stand", title: "Before you pay for a stand",
    intro: "Do all of these before any deposit. Go to the council and the Deeds Registry yourself, or send your own lawyer. Don't rely on copies from the seller.",
    papers: [
      { id: "stand-owner", name: "Title deed, or the council's cession record", why: "Shows who really owns the stand. A cession is a contract with the council, not registered ownership, so it is weaker than a title deed.", where: "Search the Deeds Registry in Harare or Bulawayo for a title deed. For a cession, ask the council office that keeps the record.", warning: "A cooperative's offer letter or receipt is neither of these." },
      { id: "stand-seller", name: "Seller's ID", why: "The name has to match the owner on record. If someone else is selling, they need a power of attorney that your lawyer has checked.", where: "Ask the seller for the original.", warning: "Someone who can't show a council or registry record in their name can't sell you the stand. That includes village heads and cooperatives." },
      { id: "stand-compliance", name: "Certificate of Compliance", why: "The council issues it once roads, water, sewer and drains are finished. In June 2026 the government said stands may not be sold without it.", where: "Ask the council directly whether this development has one." },
      { id: "stand-council", name: "Written confirmation from the council", why: "Confirms that the stand exists, who holds it, what may be built there, and that no demolition or eviction order is pending.", where: "Council district office. Ask for it in writing." },
      { id: "stand-diagram", name: "Survey diagram and approved layout plan", why: "Shows the stand's exact size and position. Compare it with the pegs on the ground, and check it isn't on a wetland, road or school site.", where: "Surveyor-General's office for the diagram, council for the layout plan." },
      { id: "stand-rates", name: "Rates statement", why: "Shows unpaid council bills, which have to be cleared before ownership can change.", where: "Council accounts office." },
      { id: "stand-agreement", name: "Written agreement of sale", why: "Sets the price, the dates, who pays which costs, and what happens if a check fails.", where: "Have your own lawyer write or read it, not the seller's." },
    ],
  },
  {
    id: "build", label: "Build a house", title: "Papers you need to build",
    intro: "Get written approval before any work starts. The list follows Harare's requirements. Other councils are similar, but ask yours for its own list.",
    papers: [
      { id: "build-deed", name: "Certified copy of the title deed, with the survey diagram", why: "The council checks that you may build on this stand and where its boundaries are.", where: "Your conveyancer or the Deeds Registry. If you hold a cession, ask your council what it accepts." },
      { id: "build-rates", name: "Rates account in good standing", why: "Councils can hold back plans when rates are owed.", where: "Council accounts office." },
      { id: "build-plans", name: "Three sets of drawings by a registered professional", why: "Floor plans, elevations, sections and a site plan. Plans from someone who isn't registered are rejected.", where: "An architect, technologist or draughtsperson registered with the Architects Council of Zimbabwe. Ask for the registration number and check it." },
      { id: "build-engineer", name: "Structural engineer's drawings and calculations", why: "Needed for upper floors, suspended slabs and other heavy structure. A simple single-storey house may not need them.", where: "A registered structural engineer." },
      { id: "build-fee", name: "Application form and proof of the plan fee", why: "Your plans aren't looked at until the fee is paid. Fees were capped nationwide in 2026, so ask for the current figure.", where: "Council works department. In Harare, the Building Inspectors' office at Town House." },
      { id: "build-approval", name: "Stamped, approved plans", why: "This is your permission to start. Keep the originals, because a buyer or bank will ask for them.", where: "Issued by the council.", warning: "Headlines in 2026 said building permits were abolished. Harare still requires approval before new buildings and extensions. Don't start without it in writing." },
      { id: "build-inspections", name: "Signed inspection records", why: "The council inspects the work at set stages. Ask for the list of stages when your plans are approved, and book each visit before the work is covered up.", where: "Council building inspector." },
      { id: "build-occupation", name: "Certificate of occupation", why: "Shows the finished house matches its approved plans.", where: "Council, after the final inspection." },
    ],
  },
  {
    id: "house", label: "Buy a house", title: "Papers for buying a house",
    intro: "A registered conveyancer has to handle the transfer. Choose your own as early as you can.",
    papers: [
      { id: "house-deed", name: "Title deed, and its validation status", why: "Search the registry for the owner, any mortgage and any restrictions. Paper deeds are being replaced under Statutory Instrument 76 of 2025, so ask if this one has been validated.", where: "Deeds Registry, through your conveyancer.", warning: "The government says a paper deed that hasn't been validated by July 2027 can't be used to sell or transfer property." },
      { id: "house-seller", name: "Seller's ID, and their spouse's consent if it applies", why: "Shows that the person selling has the right to sell. An estate or company needs its own papers.", where: "From the seller, checked by your conveyancer." },
      { id: "house-plans", name: "Approved plans and certificate of occupation", why: "Every building on the stand should be on the plans, cottages and garages included. An enforcement order can pass to the new owner.", where: "Ask the seller, then confirm with the council." },
      { id: "house-agreement", name: "Agreement of sale", why: "Sets the price, deposit, dates and conditions. Don't sign until your lawyer has read it.", where: "Your conveyancer." },
      { id: "house-id", name: "Your ID or passport, and proof of where the money came from", why: "Lawyers and banks have to know who is paying.", where: "Have certified copies ready." },
      { id: "house-rates", name: "Rates clearance certificate", why: "The council confirms that the seller's bills are paid.", where: "Council, requested by the conveyancer." },
      { id: "house-tax", name: "ZIMRA clearance and stamp duty", why: "The seller settles capital gains tax and the buyer pays stamp duty before the transfer is registered.", where: "ZIMRA, through the conveyancer. Published rates disagree, so ask for a written quote." },
      { id: "house-registered", name: "New deed in your name", why: "The house is yours when the Deeds Registry registers the transfer, not when you pay or get the keys.", where: "Deeds Registry. Ask your conveyancer for the original or its reference." },
    ],
  },
  {
    id: "change", label: "Change ownership", title: "Changing who owns a property",
    intro: "Living in a house, paying its rates or holding its keys doesn't make you the owner. The record itself has to change: at the Deeds Registry for a title deed, or at the council for a cession.",
    cases: [
      { id: "sale", label: "Sale", note: "The property is sold to a new owner." },
      { id: "inherit", label: "Inheritance", note: "The owner has died. Nobody can sell or transfer the property until the estate is registered and an executor is appointed." },
      { id: "gift", label: "Gift", note: "The owner gives the property away while alive, to a child or spouse for example." },
      { id: "divorce", label: "Divorce", note: "A court order says who gets the property. The order alone doesn't change the record, so the transfer still has to be registered." },
      { id: "cession", label: "Council cession", note: "There is no title deed yet. Rights under an agreement with the council pass to someone else, and the council updates its record." },
    ],
    papers: [
      { id: "change-will", name: "Death certificate, and the will if there is one", why: "Used to register the estate. Without a valid will, the law decides who inherits.", where: "Civil Registry for the certificate. Take both to the Master of the High Court.", when: ["inherit"] },
      { id: "change-letters", name: "Letters of administration", why: "Name the executor, the only person who can sign for the estate.", where: "Master of the High Court.", when: ["inherit"], warning: "The Master asked for registered estates to be concluded by 31 July 2026. If yours is still open, ask the Master's office or a lawyer now what applies to you." },
      { id: "change-distribution", name: "Distribution approved by the Master", why: "Shows who receives the property. Courts have undone transfers that left out someone entitled to a share.", where: "The executor lodges an account with the Master.", when: ["inherit"] },
      { id: "change-consent", name: "Master's consent to the transfer", why: "Estate property usually can't be transferred or sold without it.", where: "Master of the High Court, requested by the executor or lawyer.", when: ["inherit"] },
      { id: "change-agreement", name: "Signed agreement of sale", why: "Sets the price, the dates and who pays which costs.", where: "Your conveyancer.", when: ["sale"] },
      { id: "change-donation", name: "Deed of donation", why: "Takes the place of a sale agreement when no money changes hands.", where: "A lawyer writes it, and the giver and receiver sign.", when: ["gift"] },
      { id: "change-order", name: "Divorce order that names the property", why: "Shows which former spouse gets the house, or what share.", where: "The court that granted the divorce. Ask for a certified copy.", when: ["divorce"] },
      { id: "change-deed", name: "Original title deed", why: "The conveyancer uses it to prepare the new one. Ask if it has been validated under the 2025 rules.", where: "The owner, their bank if there is a mortgage, or the Deeds Registry if it is lost.", when: ["sale", "inherit", "gift", "divorce"] },
      { id: "change-council", name: "The holder's agreement with the council", why: "Shows that the person passing on the rights really holds them. Confirm it against the council's own record.", where: "Council housing office.", when: ["cession"], warning: "A cession signed only between two people isn't enough. Until the council updates its record, the old holder is still the holder." },
      { id: "change-cession", name: "Cession agreement approved by the council", why: "Passes the rights to the new holder.", where: "Ask the council housing office what both people need to bring, and if they must attend together.", when: ["cession"] },
      { id: "change-ids", name: "IDs of everyone signing", why: "Names have to match the record. If a name changed on marriage, bring the marriage certificate.", where: "Have certified copies ready. Anyone abroad may need a power of attorney." },
      { id: "change-rates", name: "Rates clearance", why: "The council confirms that nothing is owed on the property.", where: "Council accounts office, usually through the conveyancer." },
      { id: "change-tax-sale", name: "ZIMRA capital gains tax clearance", why: "The seller settles this tax. The buyer pays stamp duty.", where: "ZIMRA, through the conveyancer.", when: ["sale"] },
      { id: "change-tax-inherit", name: "ZIMRA clearance for the estate", why: "Tax on an inheritance is treated differently from tax on a sale. Get the amount in writing before you agree to any fees.", where: "ZIMRA, through the executor or lawyer.", when: ["inherit"] },
      { id: "change-tax-gift", name: "ZIMRA clearance for a gift", why: "A gift isn't always tax free. Between spouses, capital gains tax can be put off if you ask for that in the tax return. A gift to a child may be taxed.", where: "ZIMRA, through the conveyancer.", when: ["gift"] },
      { id: "change-tax-divorce", name: "ZIMRA clearance after divorce", why: "Capital gains tax can be put off when a main home goes to a former spouse under a court order. You have to ask for this in the tax return.", where: "ZIMRA, through the conveyancer.", when: ["divorce"] },
      { id: "change-tax-cession", name: "ZIMRA capital gains tax clearance", why: "ZIMRA treats passing on a stand as a sale, even without a title deed. The person giving up the rights accounts for the tax.", where: "ZIMRA.", when: ["cession"] },
      { id: "change-registered", name: "New title deed in the new owner's name", why: "Ownership changes on the day this is registered, not before.", where: "Deeds Registry in Harare or Bulawayo, through a registered conveyancer.", when: ["sale", "inherit", "gift", "divorce"] },
      { id: "change-record", name: "Council letter or agreement in the new holder's name", why: "Proves that the council has updated its record. Ask at the same time when a title deed can follow.", where: "Council housing office.", when: ["cession"] },
      { id: "change-account", name: "Rates and utility accounts moved to the new name", why: "Bills and legal notices then reach the right person.", where: "Council and utility offices, with proof of the change." },
    ],
  },
  {
    id: "abroad", label: "From abroad", title: "Buying or building from abroad",
    intro: "You can do nearly all of this without flying home, as long as people you can check act for you.",
    papers: [
      { id: "abroad-lawyer", name: "Your own lawyer in Zimbabwe, engaged in writing", why: "They act for you alone: not the seller, the agent or a relative.", where: "Pick from the Law Society's directory, then phone the firm on a number you found yourself." },
      { id: "abroad-power", name: "Special power of attorney", why: "Lets a named person sign for you. Limit it to one property and give it an end date.", where: "Your Zimbabwean lawyer writes it. You usually sign before a notary public.", warning: "A document signed abroad can be refused if it isn't authenticated properly. Before you sign, ask your lawyer exactly what the Deeds Registry will accept from your country." },
      { id: "abroad-id", name: "Certified copies of your passport", why: "The conveyancer needs to confirm who you are.", where: "A notary public or a Zimbabwean embassy." },
      { id: "abroad-transfer", name: "Bank records of every transfer", why: "Prove what you paid and where the money came from.", where: "Your bank. Send money to a firm's trust account, never to a person's own account.", warning: "If new bank details arrive by email or WhatsApp, phone the firm on a number you already had before you pay." },
      { id: "abroad-updates", name: "Dated photos and receipts for each stage", why: "Pay for a stage once you've seen the one before it finished.", where: "Your project manager. An independent quantity surveyor or engineer can confirm the work." },
    ],
  },
];

export const SOURCES: [string, string][] = [
  ["City of Harare, building approvals", "https://hararecity.co.zw/services/about/building-permits"],
  ["Law Society of Zimbabwe, 2026 directory", "https://lawsociety.org.zw/directory/"],
  ["Property.co.zw, plan approval in 2026", "https://www.property.co.zw/blog/harare-building-plan-approval-a-2026-property-owner-s-guide"],
  ["Propertyzone, plan approval process", "https://www.propzone.co.zw/en/knowledge-base/legal-finance/building-plan-approval-harare-city-council-process/"],
  ["Propertyzone, ban on selling unserviced stands", "https://www.propzone.co.zw/en/knowledge-base/buyer-protection/zimbabwe-parallel-development-ban-2026-buyers-developers-guide/"],
  ["Propertybook, checking a stand in Harare", "https://www.propertybook.co.zw/blog/will-your-stand-stand-a-buyer-s-guide-to-harare-s-demolition-era-in-2026"],
  ["Property.co.zw, new title deed rules", "https://www.property.co.zw/blog/understanding-si-76-of-2025--zimbabwes-deeds-registries-regulations"],
  ["ZIMRA, transfers between spouses", "https://www.zimra.co.zw/news/2245:transfer-of-specified-assets-between-spouses"],
  ["ZIMRA, tax on cession agreements", "https://www.zimra.co.zw/news/2210:capital-gains-tax-on-cession-agreements"],
  ["AllAfrica, 2026 deceased estates deadline", "https://allafrica.com/stories/202607230128.html"],
  ["Property.co.zw, transfer costs in 2026", "https://www.property.co.zw/blog/property-transfer-costs-in-zimbabwe-2026-the-complete-buyer-s-seller-s-guide"],
];
