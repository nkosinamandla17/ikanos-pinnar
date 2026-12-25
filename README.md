# Ikanós Pinnâh

Homes to rent with 3D and AR tours, and property management behind them: units, leases, applications, repairs, rent, messages, a tenant page and a house planner.

Run `npm install`, then `npm run dev`, and open http://localhost:8080.

Without a database connected, the app runs as a **demo**: made-up data, no logins, saved in one browser. Connecting Supabase turns on accounts and shared data.

## Go live for free

### 1. Database and logins (Supabase)

1. Create an account and a new project at https://supabase.com. Pick the region nearest your tenants.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it once.
3. Under **Authentication**, keep **Confirm email** switched on. Tenants are matched to their home by confirmed email, so turning it off would let anyone claim a home.
4. Copy `.env.example` to `.env.local`. Fill in the project URL and the **publishable** (anon) key from the project's API settings. Never use the secret or service_role key.
5. Restart `npm run dev`, create your account, and add your first unit.

### 2. Website (Vercel)

The demo is at https://ikainos-pinnar.vercel.app, in the Vercel project `ikainos-pinnar`.

- To publish changes, run `npx vercel deploy --prod` in this folder. `vercel.json` holds the settings.
- To connect the database, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` in the Vercel project under **Settings, Environment Variables**, then publish again. They are built into the site, so use only the publishable key.
- In Supabase, under **Authentication, URL Configuration**, set the site URL to the address above and add `https://ikainos-pinnar.vercel.app/login` and `https://ikainos-pinnar.vercel.app/login?reset=1` as redirect URLs.
- Vercel's free Hobby plan is for personal, non-commercial use. A business needs its paid plan or another host. The `dist` folder from `npm run build` also works on Cloudflare Pages.

### 3. Before inviting tenants

- Connect your own email sender under **Authentication, SMTP**. Supabase's built-in one is for testing and only reaches your own team.
- Free Supabase projects pause after about a week without use, and don't include backups.
- You will hold people's income and credit details. Publish a privacy notice and check the rules that apply to you, including Zimbabwe's Cyber and Data Protection Act.

## Who can see what

- **Managers** can read and change only what they own.
- **Tenants** see their own home, rent, repairs and messages. They can say they have paid, but only the manager can record it.
- **Visitors** see advertised empty homes and can apply.

The database enforces this, not just the pages. See the top of `supabase/schema.sql`.

## Where things are

- `src/lib/property.ts`: data types and rules (scores, urgency, sensor alerts, the assistant)
- `src/hooks/use-portfolio.tsx`: every read and write, for both demo and live
- `src/lib/rooms.ts`: which rooms a home has, and the furniture each one opens with
- `src/lib/tour.ts` and `src/tour/`: furniture, collisions, share links, the 3D room and AR
- `src/data/seed.ts`: the demo's made-up data
- `src/data/providers.ts`: the real Zimbabwean builders, suppliers and agents. Recheck the details now and then, and update `PROVIDERS_CHECKED`
- `src/lib/plan.ts`: house planner build costs in US dollars per square metre

## Not included yet

Card payments, emailed notices, legally binding e-signatures and real sensors. Scores and the assistant use written rules, not trained models. House planner projects are saved in the browser, not in the account. Tracked AR needs an Android phone with Chrome.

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
