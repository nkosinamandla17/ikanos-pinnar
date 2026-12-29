export type ProviderKind = "builder" | "supplier" | "agent" | "lawyer";

export interface Provider {
  id: string;
  category: ProviderKind;
  name: string;
  type: string;
  location: string;
  specialties: string[];
  /** The checkable fact behind the listing, not an opinion or a rating */
  why: string;
  /** Something a customer should know before buying */
  caution?: string;
  site: string;
  /** Only numbers published on the company's own website */
  phone?: string;
  email?: string;
}

/** When the websites, phone numbers and facts below were last checked */
export const PROVIDERS_CHECKED = "2026-12-25";

/** Real Zimbabwean companies. Being listed isn't a recommendation. Those that have agreed to pay commission are recorded on the Commission page, not here. */
export const PROVIDERS: Provider[] = [
  { id: "masimba", category: "builder", name: "Masimba Holdings", type: "Building and civil contractor", location: "Harare", specialties: ["Large buildings", "Roads", "Water", "Earthworks"], why: "Working since 1934 and listed on the Zimbabwe Stock Exchange.", site: "https://masimbagroup.com" },
  { id: "exodus", category: "builder", name: "Exodus & Company", type: "Housing and civil contractor", location: "Harare", specialties: ["Housing", "Commercial buildings", "Water and sewer", "Roads"], why: "Founded in 2007. One of five contractors on the Beitbridge-Harare-Chirundu highway.", site: "https://exodusandcompany.com" },
  { id: "westprop", category: "builder", name: "WestProp Holdings", type: "Property developer", location: "Harare", specialties: ["New apartments", "Estates", "Pokugara", "Millennium Heights"], why: "Listed on the Victoria Falls Stock Exchange since 2023.", site: "https://westprop.com" },
  { id: "leengate", category: "builder", name: "Leengate", type: "Land developer and civil engineers", location: "Harare", specialties: ["Serviced stands", "Roads", "Water and sewer"], why: "Publishes its completed projects and available stands.", site: "https://www.leengate.co.zw", phone: "+263 242 750 644" },

  { id: "halsteds", category: "supplier", name: "Halsted Builders Express", type: "Building materials and hardware", location: "Harare, Bulawayo, Mutare, Gweru, Masvingo, Victoria Falls and more", specialties: ["Timber", "Steel", "Plumbing", "Electrical", "Doors and windows", "Delivery"], why: "Family business trading since 1949, with online ordering.", site: "https://halsteds.co.zw" },
  { id: "electrosales", category: "supplier", name: "Electrosales Hardware", type: "Hardware and electrical", location: "Branches nationwide", specialties: ["Electrical", "Solar", "Plumbing", "Paint", "Tools", "Roof trusses"], why: "The retail arm of Powerspeed Electrical, with more than 20 branches.", site: "https://www.electrosales.co.zw" },
  { id: "ppc", category: "supplier", name: "PPC Zimbabwe", type: "Cement", location: "Harare and Bulawayo", specialties: ["Cement", "Concrete"], why: "Part of PPC, the southern African cement group.", site: "https://www.ppc.africa" },
  { id: "willdale", category: "supplier", name: "Willdale", type: "Bricks", location: "Mount Hampden, Harare", specialties: ["Common bricks", "Face bricks", "Paving"], why: "Making bricks since 1957 and listed on the Zimbabwe Stock Exchange.", site: "https://willdale.co.zw" },
  { id: "zimtile", category: "supplier", name: "Zimtile", type: "Roof tiles", location: "Zimbabwe", specialties: ["Concrete roof tiles", "Roofing"], why: "States ISO 9001 quality certification. A PG Industries brand.", site: "https://www.zimtile.co.zw", phone: "+263 785 744 281" },
  { id: "turnall", category: "supplier", name: "Turnall Holdings", type: "Roofing and boards", location: "Harare and Bulawayo", specialties: ["Roof sheets", "Concrete roof tiles", "Fascia boards"], why: "Founded in 1943 and listed on the Zimbabwe Stock Exchange.", caution: "Its range includes asbestos roof sheets. Asbestos dust is dangerous, so ask for asbestos-free products.", site: "https://www.turnall.co.zw" },
  { id: "steelmate", category: "supplier", name: "Steelmate", type: "Steel and roof sheets", location: "Zimbabwe", specialties: ["Structural steel", "Roof sheets"], why: "Publishes its product range and quotes on request.", site: "https://steelmate.co.zw" },
  { id: "proplastics", category: "supplier", name: "Proplastics", type: "Pipes and fittings", location: "Harare", specialties: ["PVC pipes", "HDPE pipes", "Borehole casing", "Conduit"], why: "Pipe manufacturer listed on the Zimbabwe Stock Exchange.", site: "https://www.proplastics.co.zw", phone: "0800 4464" },
  { id: "cafca", category: "supplier", name: "CAFCA", type: "Electric cable", location: "Harare and Bulawayo", specialties: ["House wiring", "Power cable"], why: "Founded in 1947, listed on the Zimbabwe Stock Exchange and ISO 9001 certified.", site: "https://www.cafca.co.zw", phone: "+263 242 754 188" },
  { id: "nash", category: "supplier", name: "Nash Paints", type: "Paint", location: "Several branches", specialties: ["Interior paint", "Exterior paint", "Wood finishes"], why: "Zimbabwean paint brand with a paint calculator and quotes online.", site: "https://www.nashpaints.co.zw", phone: "+263 773 750 709" },
  { id: "tvsales", category: "supplier", name: "TV Sales & Home", type: "Furniture and appliances", location: "Delivers in Zimbabwe", specialties: ["Fridges", "Stoves", "TVs", "Beds", "Sofas"], why: "Sells furniture and appliances online with delivery.", site: "https://www.tvsales.co.zw", phone: "+263 786 195 825" },

  { id: "pamgolding", category: "agent", name: "Pam Golding Properties Zimbabwe", type: "Estate agent", location: "Harare and Bulawayo", specialties: ["Sales", "Rentals"], why: "Named on the Estate Agents Council's list of registered agents.", site: "https://www.pamgolding.co.zw" },
  { id: "knightfrank", category: "agent", name: "Knight Frank Zimbabwe", type: "Estate agent and valuer", location: "Harare and Bulawayo", specialties: ["Sales", "Rentals", "Commercial", "Property management"], why: "Named on the Estate Agents Council's list of registered agents.", site: "https://www.knightfrank.co.zw" },
  { id: "seeff", category: "agent", name: "Seeff Zimbabwe", type: "Estate agent", location: "Harare and Bulawayo", specialties: ["Sales", "Rentals", "New developments"], why: "Named on the Estate Agents Council's list of registered agents.", site: "https://www.seeff.co.zw", phone: "+263 242 885 280" },
  { id: "robertroot", category: "agent", name: "Robert Root", type: "Estate agent and valuer", location: "Harare", specialties: ["Sales", "Rentals", "Property management", "Valuations"], why: "In business since 1958 and on the Estate Agents Council's list of registered agents.", site: "https://www.robertroot.co.zw", phone: "+263 786 874 882" },
  { id: "fineandcountry", category: "agent", name: "Fine & Country Zimbabwe", type: "Estate agent", location: "Harare and Bulawayo", specialties: ["Upmarket homes", "Sales", "Rentals"], why: "Named on the Estate Agents Council's list of registered agents.", site: "https://www.fineandcountry.co.zw" },
  { id: "guesttanner", category: "agent", name: "Guest & Tanner", type: "Estate agent", location: "Harare and Bulawayo", specialties: ["Sales", "Rentals"], why: "Named on the Estate Agents Council's list of approved agencies.", site: "https://www.guestandtanner.co.zw", phone: "+263 242 884 697" },
  { id: "stonebridge", category: "agent", name: "Stonebridge Real Estate", type: "Estate agent", location: "Bulawayo", specialties: ["Houses in Bulawayo", "Sales"], why: "Named on the Estate Agents Council's list of registered agents.", site: "https://stonebridge.co.zw", phone: "+263 714 006 986" },
  { id: "rodor", category: "agent", name: "Rodor Properties", type: "Estate agent", location: "Bulawayo", specialties: ["Sales", "Property management"], why: "Founded in 1946. Shown as council-verified on property.co.zw.", site: "https://www.property.co.zw/estate-agents/rodor-properties" },
  { id: "pocock", category: "agent", name: "Pocock for Property", type: "Estate agent", location: "Bulawayo", specialties: ["Sales", "Rentals"], why: "Founded in Bulawayo in 1955.", site: "https://www.property.co.zw/estate-agents/pocock-and-co" },
  { id: "kennan", category: "agent", name: "Kennan Properties", type: "Estate agent", location: "Harare", specialties: ["Sales", "Rentals"], why: "Launched in 2004, with three branches and past Propertybook sales awards.", site: "https://www.kennanproperties.co.zw", phone: "+263 242 885 566" },

  { id: "coghlan", category: "lawyer", name: "Coghlan & Welsh", type: "Law firm", location: "Bulawayo", specialties: ["Property transfers", "Mortgage bonds", "Land"], why: "Established in 1903. Says it has handled the City of Bulawayo's conveyancing for over a century.", site: "https://coghlanandwelsh.com/conveyancing-law/", phone: "+263 29 2888371", email: "admin@coghlanandwelsh.com" },
  { id: "muvingi", category: "lawyer", name: "Muvingi & Mugadza", type: "Law firm", location: "Harare", specialties: ["Property transfers", "Sectional title", "Property checks", "Clients who can't attend in person"], why: "In the Law Society's 2026 directory, with a conveyancing department.", site: "https://www.mmmlawfirm.co.zw/expertise/conveyancing-notarial/", phone: "+263 242 798 214" },
  { id: "kantor", category: "lawyer", name: "Kantor & Immerman", type: "Law firm", location: "Harare", specialties: ["Land transfers", "Subdivisions", "Share blocks", "Mortgage bonds"], why: "Established in 1957 and in the Law Society's 2026 directory.", site: "https://www.kantorimmerman.co.zw" },
  { id: "wintertons", category: "lawyer", name: "Wintertons", type: "Law firm", location: "Belgravia, Harare", specialties: ["Property transfers", "Real estate finance"], why: "Founded in 1926 and in the Law Society's 2026 directory.", site: "https://wintertons.co.zw" },
  { id: "honey", category: "lawyer", name: "Honey & Blanckenberg", type: "Law firm", location: "Harare", specialties: ["Private houses", "Commercial property"], why: "Founded in 1893 and in the Law Society's 2026 directory.", site: "https://www.honeyb.co.zw" },
  { id: "mhishi", category: "lawyer", name: "Mhishi Nkomo Legal Practice", type: "Law firm", location: "Eastlea, Harare", specialties: ["Property contracts", "Property disputes", "Property fraud"], why: "In the Law Society's 2026 directory, with a real estate practice.", site: "https://mhishilaw.com" },
];
