# RentFlow

**Rent, agreements, repairs and move-out inspections for US landlords: a fully working demo.**

One owner runs a portfolio of 10 houses, 5 plazas (with floors of shops and offices) and 3 shops. The owner works in a web app; tenants and contractors get everything on their phone by SMS, WhatsApp and email. In the demo every message lands on a **simulated phone**, so you can watch both sides of each flow at once.

![Owner dashboard](docs/screenshots/2-dashboard.png)

## What it does

| Module | Owner (web app) | Tenant / contractor (phone) |
|---|---|---|
| **Portfolio** | Add houses, plazas (floors and units generated in one step) and shops; per-property state rules for late fees, grace periods and deposit deadlines | — |
| **Agreements** | Pick a vacant unit, fill in the tenant and terms, send | Agreement link by WhatsApp / SMS / email → read every clause → type and draw a signature → unit turns **Rented** |
| **Rent** | Who has paid, who owes, partial and overdue; send reminders; log cash or check | Reminders 3 days before and on the due date, pay with a test card or ACH, instant receipts |
| **Late fees** | Applied automatically after each property's grace period (flat or % of rent) | Late notice with the fee and a pay link |
| **Repairs** | Board from New → Assigned → Scheduled → Completed, contractor matching by trade, costs per unit | Tenant reports with photos; **emergencies alert the owner by SMS**; contractor gets the job in a **Jobs** app, schedules the visit, uploads after photos; tenant confirms the fix or it reopens |
| **Renewals** | 90 / 60-day reminders, renewal offer with the new rent, revised offers | Renew and e-sign, give notice with a move-out date, or "Let's talk" |
| **AI inspections** | Move-out photos compared with move-in photos by **Claude (vision)**; owner marks each finding as damage or wear and tear and sets the cost | Guided 6-photo checklist at move-in and move-out; itemized deposit statement with before / after photo proof |
| **Deposits** | Refund calculation, state return deadline countdown (e.g. TX 30 days, AZ 14), "Mark refund sent" | Statement by email and SMS; damage beyond the deposit becomes a payable charge |
| **Reports** | Monthly income and expenses per property, cash basis, **CSV export for taxes** | — |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/3-phone.png" alt="Tenant phone simulator"><br><sub>The tenant phone: Renter app, Messages, WhatsApp and Mail</sub></td>
<td width="50%"><img src="docs/screenshots/5-inspection.png" alt="AI move-out inspection review"><br><sub>AI move-out review: before / after photos and findings</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/4-maintenance.png" alt="Maintenance board"><br><sub>Maintenance board with contractors</sub></td>
<td><img src="docs/screenshots/6-reports.png" alt="Income and expense report"><br><sub>Income and expenses with CSV export</sub></td>
</tr>
</table>

## Try the demo

Open the app and pick one of the buttons on the landing page:

- **Log in as the owner**: the web app as Sarah Mitchell.
- **Open the tenant phone**: switch between tenants, contractors and the owner's own phone.
- **Split screen**: the dashboard and a phone side by side. Act on one, watch the other update within seconds.

The **demo clock** in the top bar moves "today" forward (+1 day / +1 week). Each day it runs the real automation: rent charges 10 days ahead, reminders, late fees, renewal reminders, lease endings, visit reminders, and payments from background tenants. The story tenants (John, Maria, Aisha, Kevin, Carlos, Emily, Rachel, Ryan) only act when you act for them.

Things to try:

1. Press **+1 day**: Maria passes her grace period and gets a late notice on her phone.
2. On **John's** phone, open the late notice and pay with the test card; the dashboard updates by itself.
3. On **Carlos's** phone, open WhatsApp and sign his agreement; then take his move-in photos.
4. Assign a contractor to **John's fridge**, finish the job on **Mike's** phone, confirm it on John's.
5. Accept **John's renewal offer**, or ask to talk about it.
6. Review **Ryan Foster's move-out** (Inspections tab), decide each AI finding and send the deposit statement.
7. Export the **CSV** from Reports.

All people, addresses, phone numbers and companies are fictional. No real SMS, WhatsApp, email or payment is ever sent.

## Tech

- **Next.js 16** (App Router, Server Actions, `after()` for background AI work), **TypeScript**, **Tailwind CSS 4**
- **Postgres**: **Neon** in production; **PGlite** (Postgres compiled to WebAssembly) locally, so `npm run dev` needs no database setup
- **Drizzle ORM** with SQL migrations embedded in the app and applied on startup; demo data seeded automatically
- **Claude API** (`@anthropic-ai/sdk`, model `claude-opus-5-5`): vision comparison of photo pairs with **structured outputs** (zod schema), adaptive thinking at high effort, and server-side fallbacks if a request is declined. SVG demo photos are rasterized with `sharp`
- Live updates by polling a version number (works on any host, including serverless)
- Brand: "Terracotta & Sand", see [`../design/brand-guidelines.html`](../design/brand-guidelines.html)

```
src/
  app/                  routes: landing, /dashboard/*, /phone, /demo, API routes
  components/           UI kit, dashboard widgets, phone simulator apps
  db/                   schema, connection (Neon or PGlite), embedded migrations
  lib/server/           business logic: rent, agreements, repairs, renewals, inspections, AI, reports
  lib/seed*.ts          the demo story
public/demo/            illustrated demo photos for repairs and inspections
```

## Run locally

```bash
npm install
npm run dev -- --port 3500
```

Open http://localhost:3500. The local database lives in `./.data` and is created on first request.

**AI comparison** is optional. Without a key, the seeded inspection shows pre-computed findings and new move-outs fall back to manual review. To turn it on, add to `.env.local`:

```
ANTHROPIC_API_KEY=your-key
```

and restart the server. Each comparison sends 12 photos to Claude and is billed to that API key.

## Deploy to Vercel with Neon

1. Create a Neon project and copy its connection string.
2. Import the repository in Vercel and set the **root directory** to `rentflow`.
3. Add environment variables (see `.env.example`): `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, and optionally `ANTHROPIC_API_KEY`.
4. Deploy. The first request creates the tables and loads the demo; `vercel.json` resets the demo every night so each visitor gets the same story.

## Changing the schema

Edit `src/db/schema.ts`, then run `npm run db:generate`. This writes SQL to `drizzle/` and embeds it in `src/db/migrations.generated.ts`. Bump `SEED_VERSION` in `src/lib/seed.ts` when the demo story changes; databases on an older version are reseeded automatically.
