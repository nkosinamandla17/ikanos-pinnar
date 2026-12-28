# Ikanós Pinnâh

Homes to rent with 3D and AR tours, houses and checked stands for sale, guides to the papers needed to buy, build and change ownership, property lawyers, property news and videos, and accounts for clients abroad whose builds and properties the company manages. Behind them: units, leases, applications, repairs, rent, messages, sales, client funds, a tenant page and a house planner.

Run `npm install`, then `npm run dev`, and open http://localhost:8080.

Without a database connected, the app runs as a **demo**: made-up data, no logins, saved in one browser. Connecting Supabase turns on accounts and shared data.

## Go live for free

### 1. Database and logins (Supabase)

1. Create an account and a new project at https://supabase.com. Pick the region nearest your tenants.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it once. Then do the same with `supabase/sales-and-accounts.sql`, and last `supabase/realtime.sql`. The app needs the first two. The third makes changes show at once, instead of within 20 seconds.
3. Under **Authentication**, keep **Confirm email** switched on. Tenants are matched to their home by confirmed email, so turning it off would let anyone claim a home.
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

### 3. Before inviting tenants

- Connect your own email sender under **Authentication, SMTP**. Supabase's built-in one is for testing and only reaches your own team.
- Free Supabase projects pause after about a week without use, and don't include backups.
- You will hold people's income and credit details. Publish a privacy notice and check the rules that apply to you, including Zimbabwe's Cyber and Data Protection Act.

### 4. Before holding client money

- The app records money. It doesn't receive, store or send any. The money has to sit in a real bank account.
- Holding other people's money is regulated. Ask a Zimbabwean lawyer and the Estate Agents Council about registration, a separate trust account and audits before you accept any.
- Compare the "held for clients" total on the Client funds page with the trust account's bank statement regularly.

## Who can see what

- **Managers** can read and change only what they own.
- **Tenants** see their own home, rent, repairs and messages. They can say they have paid, but only the manager can record it.
- **Staff** share property for sale, offers and client accounts. They can ask to spend a client's money, but not approve it.
- **Clients** see their own accounts and offers. Only they can approve spending. Payments can't be more than the money held, and lines can't be edited or deleted.
- **Visitors** see advertised homes and property for sale, and can apply or make an offer.

The database enforces this, not just the pages. See the top of `supabase/schema.sql` and `supabase/sales-and-accounts.sql`.

## Where things are

- `src/lib/property.ts`: data types and rules (scores, urgency, sensor alerts, the assistant)
- `src/hooks/use-portfolio.tsx`: every read and write, for both demo and live
- `src/lib/rooms.ts`: which rooms a home has, and the furniture each one opens with
- `src/lib/tour.ts` and `src/tour/`: furniture, collisions, share links, the 3D room and AR
- `src/data/seed.ts`: the demo's made-up data
- `src/data/providers.ts`: the real Zimbabwean builders, suppliers, agents and lawyers. Recheck the details now and then, and update `PROVIDERS_CHECKED`
- `src/data/papers.ts`: the checklists for buying and building. Laws are changing, so recheck them often and update `PAPERS_CHECKED`
- `src/data/news.ts`: the news and videos the site starts with. Staff add more on the News page by pasting a link from YouTube or X
- `src/lib/sales.ts`: property checks, buying steps and client balances
- `src/lib/plan.ts`: house planner build costs in US dollars per square metre

## Not included yet

Card payments, bank transfers, emailed notices, photos of property for sale, legally binding e-signatures and real sensors. Scores and the assistant use written rules, not trained models. House planner projects are saved in the browser, not in the account. Tracked AR needs an Android phone with Chrome.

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
