import { addDays, addMonths, monthOf, today } from "@/lib/dates";
import { withHistory } from "@/lib/commission";
import { withRent, type Lease, type Portfolio, type RoomKind, type Ticket, type Unit } from "@/lib/property";
import { BUY_STEPS, type CheckId, type Checks, type Entry, type Sale } from "@/lib/sales";
import { toFeet, toSquareFeet } from "@/lib/units";

const unit = (id: string, code: string, name: string, address: string, beds: number, baths: number, area: number, rent: number, w: number, d: number, more: [RoomKind, number, number][]): Unit =>
  ({ id, code, name, address, beds, baths, sqft: toSquareFeet(area), rent, room: { w: toFeet(w), d: toFeet(d), h: toFeet(2.75), more: more.map(([kind, x, y]) => ({ kind, w: toFeet(x), d: toFeet(y) })) }, listed: true });

/** Example portfolio, dated around the day it is created. Every person and address is made up. */
export const samplePortfolio = (day = today()): Portfolio => {
  const first = `${monthOf(day)}-01`;
  const lease = (id: string, unitId: string, tenant: string, startedMonths: number, endsMonths: number, rent: number, joined = true): Lease => ({
    id, unitId, tenant, email: `${tenant.split(" ")[0].toLowerCase()}@example.com`, offer: null, joined: joined ? addDays(addMonths(first, -startedMonths), 1) : null,
    terms: [{ start: addMonths(first, -startedMonths), end: addDays(addMonths(first, endsMonths), -1), rent }],
  });
  const ticket = (id: string, unitId: string, title: string, daysAgo: number, rest: Partial<Ticket>): Ticket => ({
    id, unitId, title, category: "general", priority: "normal", status: "new", source: "tenant", created: addDays(day, -daysAgo),
    vendor: "", visit: null, closed: null, cost: 0, photo: null, ...rest,
  });
  const checked = (daysAgo: number, ...ids: CheckId[]): Checks => Object.fromEntries(ids.map((id) => [id, { on: addDays(day, -daysAgo) }]));
  const house = (id: string, name: string, address: string, price: number, beds: number, baths: number, area: number, land: number, tenure: Sale["tenure"], about: string, checks: Checks): Sale =>
    ({ id, kind: "house", name, address, price, beds, baths, area, land, tenure, about, checks, status: "available", listed: true });
  const stand = (id: string, name: string, address: string, price: number, land: number, tenure: Sale["tenure"], about: string, checks: Checks): Sale =>
    ({ ...house(id, name, address, price, 0, 0, 0, land, tenure, about, checks), kind: "stand" });
  const entry = (id: string, accountId: string, kind: Entry["kind"], daysAgo: number, amount: number, label: string, detail: string, status: Entry["status"], fee = 0): Entry =>
    ({ id, accountId, kind, label, detail, amount, fee, date: addDays(day, -daysAgo), status, settled: status === "confirmed" || status === "paid" ? addDays(day, 1 - daysAgo) : null, photo: null });
  const base: Portfolio = {
    units: [
      unit("u1", "MSA-4K7P", "Msasa 101", "12 Msasa Avenue, Avondale, Harare", 1, 1, 60, 480, 4.9, 4.3, [["bedroom", 3.9, 3.5], ["bathroom", 2.4, 2.4]]),
      unit("u2", "MSA-9T2H", "Msasa 102", "12 Msasa Avenue, Avondale, Harare", 2, 1, 80, 680, 5.5, 4.6, [["bedroom", 4, 3.6], ["bedroom", 3.3, 3.1], ["bathroom", 2.4, 2.6]]),
      unit("u3", "MSA-R6W3", "Msasa 201", "12 Msasa Avenue, Avondale, Harare", 1, 1, 60, 490, 4.9, 4.3, [["bedroom", 3.9, 3.5], ["bathroom", 2.4, 2.4]]),
      unit("u4", "MSA-7XQ5", "Msasa 202", "12 Msasa Avenue, Avondale, Harare", 2, 2, 85, 750, 5.8, 4.9, [["bedroom", 4.2, 3.8], ["bedroom", 3.4, 3.2], ["bathroom", 2.6, 2.6], ["bathroom", 2, 2.4]]),
      unit("u5", "JAC-3M8D", "Jacaranda 3A", "80 Jacaranda Road, Borrowdale, Harare", 2, 2, 91, 850, 6.1, 4.9, [["bedroom", 4.4, 3.9], ["bedroom", 3.5, 3.4], ["bathroom", 2.7, 2.7], ["bathroom", 2.1, 2.4]]),
      unit("u6", "JAC-W5N9", "Jacaranda 3B", "80 Jacaranda Road, Borrowdale, Harare", 3, 2, 115, 1100, 6.7, 5.5, [["kitchen", 4.2, 3.8], ["bedroom", 4.6, 4], ["bedroom", 3.6, 3.4], ["bedroom", 3.3, 3.2], ["bathroom", 2.8, 2.8], ["bathroom", 2.1, 2.4]]),
      unit("u7", "JAC-6P4T", "Jacaranda 4A", "80 Jacaranda Road, Borrowdale, Harare", 1, 1, 65, 600, 5.2, 4.6, [["bedroom", 4, 3.6], ["bathroom", 2.4, 2.5]]),
      unit("u8", "MUK-2H7V", "Mukwa House", "5 Mukwa Lane, Hillside, Bulawayo", 3, 2, 136, 900, 7.3, 5.5, [["kitchen", 4.6, 4], ["bedroom", 5, 4.4], ["bedroom", 4, 3.6], ["bedroom", 3.6, 3.5], ["bathroom", 3.2, 3], ["bathroom", 2.4, 2.6]]),
    ],
    leases: [
      lease("l1", "u1", "Rudo Chikafu", 31, 2, 450),
      lease("l2", "u2", "Tendai Mhaka", 10, 2, 700),
      lease("l3", "u3", "Nomsa Dube", 7, 5, 490, false),
      lease("l5", "u5", "Farai Gumbo", 21, 3, 810),
      lease("l6", "u6", "Thandiwe Ncube", 4, 8, 1100),
      lease("l8", "u8", "Blessing Marufu", 28, 8, 870, false),
    ],
    // Nomsa has a link but hasn't opened it. Blessing was never sent one.
    invites: [{ id: "i1", leaseId: "l3", token: "sample-invitation-for-nomsa", created: addDays(day, -4), expires: addDays(day, 10), status: "sent" }],
    payments: [],
    tickets: [
      ticket("t1", "u2", "Kitchen tap is leaking under the sink", 2, { category: "plumbing", priority: "high" }),
      ticket("t2", "u2", "Bathroom drain is slow", 48, { category: "plumbing", status: "done", vendor: "Brightwater Plumbing", closed: addDays(day, -44), cost: 45 }),
      ticket("t3", "u2", "Shower pipe leaking into hall", 130, { category: "plumbing", priority: "high", status: "done", vendor: "Brightwater Plumbing", closed: addDays(day, -128), cost: 120 }),
      ticket("t4", "u6", "Hall light flickers", 6, { category: "electrical", status: "scheduled", vendor: "Northside Electric", visit: addDays(day, 3) }),
      ticket("t5", "u5", "Dishwasher won't drain", 75, { category: "appliance", status: "done", vendor: "Fixwell Appliances", closed: addDays(day, -70), cost: 70 }),
      ticket("t6", "u8", "Repaint front door", 20, { status: "done", source: "manager", vendor: "In-house", closed: addDays(day, -15), cost: 40 }),
    ],
    applications: [
      { id: "a1", unitId: "u4", name: "Tatenda Sibanda", email: "tatenda@example.com", income: 2500, credit: 742, late: 0, created: addDays(day, -3), status: "new", done: [], signature: null },
      { id: "a2", unitId: "u4", name: "Chipo Nyathi", email: "chipo@example.com", income: 1720, credit: 668, late: 1, created: addDays(day, -1), status: "new", done: [], signature: null },
      { id: "a3", unitId: "u7", name: "Kudzai Banda", email: "kudzai@example.com", income: 1930, credit: 715, late: 0, created: addDays(day, -8), status: "approved", done: ["background", "insurance"], signature: null },
    ],
    sensors: [
      { id: "s1", unitId: "u5", device: "Geyser", metric: "Power draw", suffix: "kWh a day", category: "heating", readings: [11.2, 11.6, 10.9, 11.4, 11.1, 11.8, 11.3, 11.5, 11.0, 11.4, 11.7, 14.9, 16.2, 17.4] },
      { id: "s2", unitId: "u8", device: "Water meter", metric: "Overnight flow", suffix: "litres", category: "plumbing", readings: [7.2, 7.9, 7.6, 8.3, 6.8, 7.6, 7.9, 7.2, 7.6, 8.3, 7.9, 7.6, 7.2, 7.9] },
      { id: "s3", unitId: "u6", device: "Refrigerator", metric: "Temperature", suffix: "°C", category: "appliance", readings: [2.8, 3.0, 2.7, 2.9, 2.8, 3.1, 2.8, 2.9, 2.8, 2.9, 3.0, 2.8, 2.9, 2.9] },
    ],
    messages: [
      { id: "m1", leaseId: "l6", sender: "manager", body: "Hi Thandiwe, an electrician is booked for the hall light. Will someone be home?", sent: `${addDays(day, -4)}T10:00:00` },
      { id: "m2", leaseId: "l6", sender: "tenant", body: "Yes, I work from home that day. Could they call when they are close?", sent: `${addDays(day, -3)}T18:20:00` },
    ],
    sales: [
      house("h1", "Musasa family house", "Mount Pleasant, Harare", 185000, 4, 3, 260, 2000, "title", "Single-storey brick house with a borehole, a double garage and a mature garden. The kitchen was refitted two years ago.", checked(12, "owner", "seller", "council", "plans", "rates", "visit")),
      house("h2", "Flame Lily cottage", "Hillside, Bulawayo", 78000, 3, 2, 140, 1100, "title", "Three-bedroom house on a corner stand, close to schools. The back room was added later and its plans are still being traced.", checked(20, "owner", "seller", "council", "rates", "visit")),
      house("h3", "Baobab Court 6", "Avondale, Harare", 92000, 2, 2, 96, 0, "sectional", "First-floor flat with parking, solar backup and shared borehole water.", checked(30, "owner", "seller", "council", "plans", "rates", "visit")),
      stand("s1", "Mopane Ridge, 800 m² stand", "Ruwa", 24000, 800, "title", "Fully serviced corner stand with tarred roads, water and sewer at the boundary.", checked(9, "owner", "seller", "council", "services", "rates", "visit")),
      stand("s2", "Aloe Park, 300 m² stand", "Mkoba, Gweru", 9500, 300, "cession", "Medium-density stand with water and sewer. Held by council cession, so there is no title deed yet.", checked(25, "owner", "seller", "council", "services", "rates", "visit")),
      stand("s3", "Kopje View, 2000 m² stand", "Chikanga, Mutare", 21000, 2000, "title", "Sloping stand with a view over the valley.", checked(5, "owner", "seller")),
      { ...stand("s4", "Muonde Heights, 500 m² stand", "Norton", 14000, 500, "title", "Serviced stand near the main road.", checked(70, "owner", "seller", "council", "services", "rates", "visit")), status: "sold", listed: false },
    ],
    purchases: [
      { id: "p1", saleId: "s1", name: "Tariro Moyo", email: "tariro@example.com", phone: "+44 0000 000000", amount: 23000, funding: "cash", message: "I live in Leeds. Can my sister visit the stand on Saturday?", created: addDays(day, -2), status: "new", done: [] },
      { id: "p2", saleId: "s4", name: "Tawanda Shumba", email: "tawanda@example.com", phone: "+263 00 000 0000", amount: 13500, funding: "cash", message: "", created: addDays(day, -62), status: "accepted", done: BUY_STEPS.map(([s]) => s) },
    ],
    accounts: [
      { id: "c1", client: "Tariro Moyo", email: "tariro@example.com", country: "United Kingdom", purpose: "build", title: "Three-bedroom house", place: "Ruwa", budget: 48000, stage: 2, status: "open", created: addDays(day, -150) },
      { id: "c2", client: "Sipho Khumalo", email: "sipho@example.com", country: "South Africa", purpose: "manage", title: "Mukwa House", place: "Hillside, Bulawayo", budget: 0, stage: 0, status: "open", created: addDays(day, -300) },
      { id: "c3", client: "Ruvimbo Chari", email: "ruvimbo@example.com", country: "Australia", purpose: "build", title: "Two-bedroom cottage", place: "Marondera", budget: 25000, stage: 0, status: "requested", created: addDays(day, -1) },
      { id: "c4", client: "Nyasha Mapfumo", email: "nyasha@example.com", country: "Canada", purpose: "transfer", title: "Family home (inheritance)", place: "Mabelreign, Harare", budget: 0, stage: 2, status: "open", created: addDays(day, -70) },
    ],
    entries: [
      entry("n1", "c1", "in", 140, 12000, "Deposit", "Bank transfer", "confirmed"),
      entry("n2", "c1", "out", 128, 1450, "Plans and council fees", "Architect and council", "paid"),
      entry("n3", "c1", "out", 95, 6800, "Foundation and slab", "Building contractor", "paid", 340),
      entry("n4", "c1", "in", 60, 10000, "Deposit", "Bank transfer", "confirmed"),
      entry("n5", "c1", "out", 41, 4275.5, "Bricks and cement", "Building supplier", "paid", 213.78),
      entry("n6", "c1", "out", 6, 3900, "Bricklayers, to window height", "Building contractor", "approved", 195),
      entry("n7", "c1", "out", 2, 2350, "Roof trusses, deposit", "Truss supplier", "requested", 117.5),
      entry("n8", "c1", "in", 1, 5000, "Deposit", "Bank transfer", "reported"),
      entry("n9", "c2", "in", 24, 870, "Rent collected", "This month's rent", "confirmed"),
      entry("n10", "c2", "out", 18, 87, "Management fee", "10% of rent", "paid"),
      entry("n11", "c2", "out", 3, 140, "Service the borehole pump", "Pump technician", "requested", 7),
      entry("n12", "c4", "in", 60, 1800, "Deposit for fees", "Bank transfer", "confirmed"),
      entry("n13", "c4", "out", 4, 320, "Rates owed to the council", "City council", "requested"),
    ],
    posts: [],
    rates: [{ id: "sale", percent: 5 }, { id: "rent", percent: 10 }, { id: "service", percent: 5 }, { id: "account", percent: 5 }],
    // Made-up companies: no real one in data/providers.ts has agreed to pay anything
    partners: [
      { id: "sample-builder", name: "Sample Builders", category: "builder", percent: 5, since: addDays(day, -120), active: true },
      { id: "sample-tiles", name: "Sample Roofing Supplies", category: "supplier", percent: 3, since: addDays(day, -90), active: true },
    ],
    jobs: [
      { id: "j1", providerId: "sample-builder", name: "Tafadzwa Gora", email: "tafadzwa@example.com", phone: "+27 00 000 0000", place: "Ruwa", need: "A boundary wall around an 800 m² stand, with a sliding gate.", created: addDays(day, -1), status: "new", price: null },
      { id: "j2", providerId: "sample-tiles", name: "Memory Zulu", email: "memory@example.com", phone: "+263 00 000 0000", place: "Hillside, Bulawayo", need: "Roof tiles for a three-bedroom house, delivered.", created: addDays(day, -9), status: "passed", price: null },
      { id: "j3", providerId: "sample-builder", name: "Simba Mutasa", email: "simba@example.com", phone: "+44 0000 000000", place: "Marondera", need: "Foundation and slab for a two-bedroom cottage.", created: addDays(day, -25), status: "hired", price: 6200 },
    ],
    commissions: [],
    expenses: Array.from({ length: 6 }, (_, i) => addMonths(first, -i)).flatMap((date, i) => [
      { id: `e-ins-${i}`, date, label: "Insurance", amount: 180 },
      { id: `e-tax-${i}`, date, label: "Council rates and water", amount: 520 },
      { id: `e-util-${i}`, date, label: "Security and borehole", amount: [240, 225, 215, 230, 220, 235][i] },
    ]),
  };
  // Pay past rent. Tendai is often late and still owes this month.
  const filled = withRent(base, day);
  return withHistory({
    ...filled,
    payments: filled.payments.map((x) => {
      const thisMonth = monthOf(x.due) === monthOf(day);
      if (x.leaseId === "l2" && thisMonth) return x;
      const paid = addDays(x.due, x.leaseId === "l2" && Number(x.due.slice(5, 7)) % 2 ? 9 : 1);
      return paid > day ? x : { ...x, paidOn: paid };
    }),
  }, day);
};
