# Ikanós Pinnâh

Homes to rent with 3D and AR tours, houses and checked stands for sale, guides to the papers needed to buy, build and change ownership, property lawyers, property news and videos, and accounts for clients abroad whose builds and properties the company manages. Behind them: a side for property owners (homes, leases, applications, repairs, rent, messages), a separate side for tenants, sales, client funds, a house planner, and a page that turns an uploaded floor plan, with up to three floors, into a 3D house in one of ten modern designs. Both houses can have any of 16 roof shapes, such as a hip, a butterfly or a planted flat roof. Each comes with a list of materials priced in US dollars, and can be seen full size on the stand through a phone.

Two more pages help people who have no plan yet. `/plan-your-stand` takes the size and shape of a stand, typed or marked on its drawing, and shows houses that fit, what each costs and which one the site would choose. The 3D picture stands the house on that same ground, in its real shape and size, with the road in front. `/house-from-picture` takes a picture of a house, measures it with the corners and the door that someone marks, and shows a likely plan with the list of materials.

Electricians, plumbers, builders and other trades make a free portfolio of their work, each in an account for their own trade (`/portfolio`). Staff help them by message, read it, record checks and put it online (`/portfolios`). Visitors find it on `/service-providers` and ask for someone there. The photos of the made-up sample people are free stock photos, tagged "Sample photo" on the page; `public/samples/README.txt` lists who took them.

Clients who build from abroad agree to each stage first, follow the work in a site diary, see every inspection, and approve each payment (`/build` explains it to visitors).

Property owners and tenants have separate sides, each with its own menu and pages (`src/lib/role.ts`). A tenant gets in through an invitation link from the owner. Every property has its own code, such as `MSA-4K7P`, which is shown beside its name, found by every search box, and used by tenants as their payment reference.

The pages of both sides share a layout with a menu and a search box, and for owners a panel of coming dates (`src/components/AppLayout.tsx`). The list of things to do on the dashboard is worked out in `src/lib/todo.ts`, and the roof shapes in `src/lib/roof-shape.ts`.

Run `npm install`, then `npm run dev`, and open http://localhost:8080.

Without a database connected, the app runs as a **demo**: made-up data, no logins, saved in one browser. Connecting Supabase turns on accounts and shared data.

## Go live for free

### 1. Database and logins (Supabase)

1. Create an account and a new project at https://supabase.com. Pick the region nearest your tenants.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it once. Then do the same with `supabase/sales-and-accounts.sql`, `supabase/commission.sql`, `supabase/invitations.sql`, `supabase/building.sql`, `supabase/service-providers.sql` and last `supabase/realtime.sql`, in that order. The app needs the first six. The last makes changes show at once, instead of within 20 seconds. If you ran the others before `invitations.sql`, `building.sql` or `service-providers.sql` existed, run the missing ones now and then `realtime.sql` again. Homes you already have get a code, and tenants who already had access keep it.
3. Under **Authentication**, keep **Confirm email** switched on. Clients are matched to their account by confirmed email, so turning it off would let anyone claim one. Joining a home needs a confirmed email too.
4. Copy `.env.example` to `.env.local`. Fill in the project URL and the **publishable** (anon) key from the project's API settings. Never use the secret or service_role key.
5. Restart `npm run dev`, create your account, and add your first unit.
6. Add yourself as staff, so you can sell property and keep client accounts. In the SQL Editor, run this with your own email:

   ```sql
   insert into private.staff select id from auth.users where email = 'you@example.com';
   ```

   Add only people you trust with client money. Nobody can make themselves staff by signing up.

### 2. Website (Vercel)

The site is at https://pinnar.ultrajoybooking.com, in the Vercel project `ikainos-pinnar`. https://ikainos-pinnar.vercel.app shows the same site, and tells search engines that the first address is the main one.

- To publish changes, run `npx vercel deploy --prod` in this folder. `vercel.json` holds the settings.
- To connect the database, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` in the Vercel project under **Settings, Environment Variables**, then publish again. They are built into the site, so use only the publishable key.
- In Supabase, under **Authentication, URL Configuration**, set the site URL to `https://pinnar.ultrajoybooking.com` and add these redirect URLs. Without them, the links in confirmation and password emails may not work:
  - `https://pinnar.ultrajoybooking.com/login`
  - `https://pinnar.ultrajoybooking.com/login?reset=1`
  - `https://ikainos-pinnar.vercel.app/login`
  - `https://ikainos-pinnar.vercel.app/login?reset=1`
- Vercel's free Hobby plan is for personal, non-commercial use. A business needs its paid plan or another host. Another host has to follow the `rewrites` in `vercel.json`.

#### Search engines

- `npm run build` also writes the public pages as finished HTML, with a sitemap. Titles, descriptions and the main address are in `src/lib/seo.ts`.
- A new page needs a route in `src/App.tsx`. Then list it in `src/lib/seo.ts` and `src/entry-server.tsx` if it is public, or in the `rewrites` of `vercel.json` if it isn't. Any other address answers "not found".
- Sample properties are kept out of search until a database is connected.
- Add the site in [Google Search Console](https://search.google.com/search-console) and send it `https://pinnar.ultrajoybooking.com/sitemap.xml`.

### 3. Inviting tenants

1. On **Homes**, add the home. It gets its code by itself, and the code never changes.
2. Press **Add tenant**, fill in the lease, and press **Add and get the link**. For a tenant who is already there, press **Invite**.
3. Send the link yourself, by WhatsApp, email or any other message. The site never sends it for you.
4. The tenant opens it, makes an account and lands on their own home. The Homes page then says **Has joined**.

A link works once and runs out after 14 days (`INVITE_DAYS` in `src/lib/invites.ts`, and the same number in `supabase/invitations.sql`). A new link cancels the old one. Whoever opens a link first gets in, so if it went to the wrong person, press **Access** and then **Remove access**. A property code on its own never lets anyone in.

Before you invite real tenants:

- Connect your own email sender under **Authentication, SMTP**. Supabase's built-in one is for testing and only reaches your own team.
- Free Supabase projects pause after about a week without use, and don't include backups.
- You will hold people's income and credit details. Publish a privacy notice and check the rules that apply to you, including Zimbabwe's Cyber and Data Protection Act.

### 4. Before holding client money

- The app records money. It doesn't receive, store or send any. The money has to sit in a real bank account.
- Holding other people's money is regulated. Ask a Zimbabwean lawyer and the Estate Agents Council about registration, a separate trust account and audits before you accept any.
- Compare the "held for clients" total on the Client funds page with the trust account's bank statement regularly.
- Until you fill in `src/data/money.ts`, the site says that no bank or payment company is named yet. Once an agreement is signed, put the name, the account and the licence there. Choose `escrow` only for a company licensed to hold money for others.

### 5. Before taking on a build

1. On **Builders**, add the builder and record each check with its date: the owner's ID, the company's registration, calls to past clients, a visit to finished work, and membership of a builders' association. Visitors see "Not checked by us" until the first one, then how many of the five are done. A check runs out after a year (`BUILDER_DAYS` in `src/lib/works.ts`).
2. On **Building work**, choose the client and the builder, and add the stages. **Add the usual stages** makes six to start from. Every stage needs what will be finished, a date, a budget and what has to be shown before it is paid.
3. The client agrees to each stage in their own account. If you change a stage, they are asked again.
4. When the builder says a stage is finished, book an inspector who doesn't work for the builder, and record the result with photos and measurements.
5. Ask for the money under **Clients' money**, and choose the stage it pays for.

Money can only be asked for a stage that was agreed to and passed its inspection, and never more than its budget. Anything else, such as a deposit for roof trusses, is marked for the client as money that nobody has inspected.

Settle these first, because `/build` promises them to clients:

- You choose the inspector and you pay them, not the builder. Agree a fee with one or more registered engineers, architects or inspectors, and give clients their registration number.
- A client has 7 days to object (`OBJECT_DAYS` in `src/lib/works.ts`, and the same number in `supabase/building.sql`). You then send a different inspector, and after that the client and the builder choose a mediator. Have a lawyer put this in the contract.
- Photos are kept in the database, each up to about half a megabyte. Watch the size limit of your Supabase plan.
- Plans and prices from the site are preliminary. An architect registered in Zimbabwe has to sign the plan, and the council has to approve it.

### 6. Before charging commission

The Commission page (staff only) works out what the company is owed. The database adds each line itself, at the rate of that day, when:

- every step of a **sale** is done: from the seller. Set a different rate on the property if you agreed one.
- a **rent** payment is recorded as paid: from the landlord, or from the property owner who recorded it if it isn't one of the company's own homes.
- a **builder, supplier or agent** is hired after a request through the site: from the company, once its agreement is recorded.
- a **client's payment** is made: a fee on top, which the client approves together with the payment.

Rates start at 5% for sales, 10% for rent, 5% for companies and 5% for client payments. Change them on the page. It doesn't take payments, and it only knows about money people record.

Settle these before you charge anyone:

- **Lawyers can't pay you.** They may not share fees with anyone who isn't a lawyer (Statutory Instrument 37 of 2018, section 3(12) and (13)). The database refuses an agreement with a law firm.
- **Selling or letting property for a commission is estate agents' work.** Ask the Estate Agents Council whether the company must be registered first, and whether an agent may share commission with it.
- **Get each agreement in writing**: sellers, landlords, property owners, companies and clients.
- **Say who pays you.** The site marks companies that pay commission, and clients see your fee before they approve it. Keep it that way.
- Ask an accountant whether to add VAT.

### 7. Before helping service providers

1. Someone in a trade signs up on `/login` as **Service provider** and chooses the trade. They fill in their work, skills and photos, and can ask you for help on the way.
2. When they send the portfolio, they agree to the commission of that day on work they get through the site. Making the portfolio itself is free.
3. On **Service providers**, read it, record the checks you did, and press **Put it online**. If something is missing, send it back with a message. Changes they make later wait there until you have read them.
4. A request from a customer reaches you first. Once you pass it on, the provider sees it on their own page.

Settle these first:

- Who in the team answers help messages, reads portfolios and does the checks. Visitors see which checks were done and which weren't.
- We found no reliable source for who must register or license plumbers and electricians in Zimbabwe, so the site asks for papers and doesn't state a rule. Ask the council and ZERA, then put what you learn in `src/data/trade-papers.ts`.

### 8. Before people rely on a stand plan

- **Distances to the sides** of a stand are only a start (`usualGaps` in `src/lib/stand-plan.ts`). Every council sets its own, and we found no list that covers Zimbabwe. The page asks people to type theirs. If you have the numbers of a council, put them there.
- A size from a picture is an estimate. On a picture of a house we know, 13.5 m wide, it gave 13.0 m. Nobody can see the rooms in a picture, so the plan is a suggestion, and the page says so.

## Who can see what

- **Property owners** can read and change only what they own, and see the commission they owe. They can't open the tenants' side.
- **Tenants** see only the home they joined with an invitation: its rent, repairs and messages. They can say they have paid, but only the owner can record it. They can't open the owners' side.
- Someone who both owns and rents uses one account, and moves between the two sides from the account menu.
- **Anyone with an unused invitation link** sees the home's name and code, the tenant's name and the last day it works. After that, nothing.
- **Staff** share property for sale, offers and client accounts. They can ask to spend a client's money, but not approve it. They also see all commission, including the unit, month and amount of rent other owners record.
- **Clients** see their own accounts and offers, with the stages, inspections, diary and photos of their own build. Only they can agree to a stage, close an objection and approve spending. Payments can't be more than the money held, and lines can't be edited or deleted.
- **Service providers** can change only their own portfolio. They see requests that staff passed on, and the messages between them and staff. Their phone number, email address and the people to call never reach visitors.
- **Visitors** see advertised homes and property for sale, and portfolios that staff put online, and can apply, make an offer or ask for a company. They see which companies pay commission, but not how much, and which checks you did on a builder. They never see a client's build.

The database enforces this, not just the pages. See the top of `supabase/schema.sql`, `supabase/sales-and-accounts.sql`, `supabase/commission.sql`, `supabase/invitations.sql`, `supabase/building.sql` and `supabase/service-providers.sql`.

## Where things are

- `src/lib/property.ts`: data types and rules (scores, urgency, sensor alerts, the assistant)
- `src/hooks/use-portfolio.tsx`: every read and write, for both demo and live
- `src/lib/role.ts`: which side someone belongs to, and which side each page is on
- `src/lib/codes.ts` and `src/lib/invites.ts`: property codes and invitations. `supabase/invitations.sql` does the same for the real database, so change both
- `src/lib/rooms.ts`: which rooms a home has, and the furniture each one opens with
- `src/lib/tour.ts` and `src/tour/`: furniture, collisions, share links, the 3D room and AR
- `src/data/seed.ts`: the demo's made-up data
- `src/data/providers.ts`: the real Zimbabwean builders, suppliers, agents and lawyers. Recheck the details now and then, and update `PROVIDERS_CHECKED`
- `src/data/papers.ts`: the checklists for buying and building. Laws are changing, so recheck them often and update `PAPERS_CHECKED`
- `src/data/news.ts`: the news and videos the site starts with. Staff add more on the News page by pasting a link from YouTube or X
- `src/lib/sales.ts`: property checks, buying steps and client balances
- `src/lib/commission.ts`: what earns commission. `supabase/commission.sql` does the same for the real database, so change both
- `src/pages/FloorPlan.tsx`: turns an uploaded floor plan into a 3D house. `src/lib/read-plan.ts` finds the walls, doors and windows, `src/lib/open-plan.ts` opens pictures and PDFs and finds every floor on a sheet, `src/components/PlanSheet.tsx` lets people say which floor is which, and `src/tour/plan-house.ts` builds the house. The designs are listed in `src/lib/design.ts` and drawn by `src/tour/facade.ts`; their pictures are in `public/designs/`. Everything happens in the visitor's browser. The files in `public/pdf/` come from pdf.js, so copy them again when it is updated
- `src/lib/layout.ts`: draws a plan for a house of any size: which rooms, where they go, and their walls, doors and windows. The next two pages use it, and `src/components/HouseStudy.tsx` shows the result in 3D, as a plan and as a list of materials
- `src/pages/StandPlan.tsx`: what fits on a stand. `src/lib/stand-plan.ts` has the shapes, the distances and the choice between houses, and `src/lib/stand-worker.ts` runs it away from the page
- `src/pages/HousePicture.tsx`: a house from a picture. `src/lib/house-photo.ts` measures it. The picture never leaves the device
- `src/lib/trades.ts`: the trades with their skills, and the rules for a portfolio. `supabase/service-providers.sql` does the same for the real database, so change both
- `src/data/trade-papers.ts`: papers and training for people in a trade, with where each fact comes from
- `src/lib/prices.ts`: the price of every material in US dollars, with the shop or website and the day it was seen. Check them every month or two: change the price and its day together. `src/lib/bill.ts` works out how much of each a house needs, and how far the real cost may be off
- `src/lib/works.ts`: the rules for stages, inspections, objections and builder checks. `supabase/building.sql` does the same for the real database, so change both
- `src/data/money.ts`: who holds clients' money. Every page that speaks about it reads this file
- `src/pages/Stand.tsx`, `src/tour/stand-ar.ts` and `src/tour/quick-look.ts`: the house full size on the stand, for Android and for iPhone. `src/lib/share-house.ts` puts the whole house in the link, so nothing is stored
- `public/sw.js`: keeps the site usable without internet. `scripts/prerender.mjs` tells it which files to keep. It never touches accounts or payments
- `src/lib/early.ts`: on a slow phone, a button pressed before the page's code has arrived is pressed again once it works

### Taking the offline part away

Deleting `public/sw.js` isn't enough, because phones keep the old one. Publish a `public/sw.js` with only these lines, and remove the part about `serviceWorker` from `src/main.tsx`:

```js
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
})()));
```

## Not included yet

Card payments, bank transfers, emailed notices (people send invitation links and weekly summaries themselves), uploaded videos (the site diary takes links), photos of property for sale, legally binding e-signatures and real sensors. Scores and the assistant use written rules, not trained models. House planner projects, stand plans and pictures of houses are saved in the browser, not in the account. Nothing reads a picture of a house by itself: people mark its corners. Tracked AR needs an Android phone with Chrome. An iPhone shows the house on the stand in its own viewer, where the house is placed by hand.

---

# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/178c8077-29b4-4960-afca-23cbe2869804

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/178c8077-29b4-4960-afca-23cbe2869804) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/178c8077-29b4-4960-afca-23cbe2869804) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/tips-tricks/custom-domain#step-by-step-guide)
