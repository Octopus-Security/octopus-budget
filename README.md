# Octopus Budget Tracker

A simple budget tracking application with subscription, account, income, and debt management.

## Using it

Open the app from the hub. You start on the **Dashboard**.

1. **Log something you spent**
   1. Tap **Dashboard**.
   2. Scroll to **Transactions**, then to **Log Transaction**.
   3. Type what it was in **Description**.
   4. Type the money in **Amount**. A normal number means you spent it. **Warning:** put a minus sign in front only for a refund.
   5. Type a **Category** if you want one, for example Groceries.
   6. Check the **Date**.
   7. Tap **Log Transaction**. It worked when the line shows under **Transactions**.

2. **Fix or remove a transaction**
   1. Tap **Dashboard**.
   2. Find the line under **Transactions**.
   3. Tap **Edit** on that line.
   4. Change what is wrong.
   5. Tap **Update Transaction**.
   6. To remove the line, tap **Delete** on it.
   7. Tap **Delete** again when the app asks.

3. **See how this month is going**
   1. Tap **Dashboard**.
   2. Read **This Month's Spend** at the top. It shows the total and how many transactions there are.
   3. Read **Monthly Income**, **Total in Accounts**, **Total Debt** and **Subscription Total** beside it.
   4. Look at **Upcoming Payments** for what is due in the next 60 days. It shows only when something is due.
   5. Tap **Trends** to see the charts over time, such as **Net Worth** and **Monthly Spending**.

4. **Add a subscription**
   1. Tap **Dashboard**.
   2. Find **Add Subscription**.
   3. Type the **Name**.
   4. Type the **Amount**.
   5. Pick the **Frequency**: **Daily**, **Weekly**, **Monthly** or **Yearly**.
   6. Tap **Add Subscription**. It worked when it shows under **Subscriptions**.

5. **Set your income and account balances**
   1. Tap **Dashboard**.
   2. Under **Add/Update Income**, type the **Amount**.
   3. Pick the **Frequency**.
   4. Tap **Add/Update**. **Warning:** there is one income figure here, so this replaces the old one.
   5. Under **Add/Update Account**, type the account **Name**.
   6. Type its **Balance**.
   7. Tap **Add/Update**. Using the same name again changes that account's balance.

6. **Add or update a debt**
   1. Tap **Dashboard**.
   2. Under **Add/Update Debt**, type the **Debt Name**. Use exactly the same name to update a debt you already have.
   3. Type the **Current Balance**.
   4. If you know them, type the **Credit Limit**, **Min Payment** and **Due Day**.
   5. Tap **Add/Update**. It worked when the debt shows under **Debts**.

7. **Track a pay-later plan**
   1. Tap **Dashboard**.
   2. Find **Installment Plans**, then **Add Plan**.
   3. Type a **Name** and pick the **Provider**.
   4. Type the **Total Amount** and the **Payment Amount**.
   5. Type the number of **Payments Remaining**.
   6. Pick the **Frequency** and the **Next Due Date**.
   7. Tap **Add Plan**.
   8. Each time you make a payment, tap **Paid** on that plan.
   9. Tap **Mark paid** when the app asks. The due date moves to the next one.

8. **Add a credit card**
   1. Tap **Cards**.
   2. Under **Add a card**, type the **Card name**.
   3. Type the **Balance**, **Credit limit** and **Purchase APR**.
   4. Type the **Payment due day**. **Warning:** only ever type the last 4 digits of the card, never the full number.
   5. Tap **Add card**. It worked when the card appears on the page.

9. **Add your paychecks**
   1. Tap **Cards**.
   2. Tap **Paychecks** at the top.
   3. Find **Add an income source**.
   4. Type the **Name** and the **Estimated amount per check**.
   5. Pick the **Schedule**.
   6. Fill in the payday date or day of the month that goes with that schedule.
   7. Tap **Add**.
   8. When a **Payday check-in** box appears, type what you were really paid.
   9. Tap **Confirm**.

10. **See your check-to-check plan**
    1. Tap **Cards**.
    2. Tap **Paycheck Plan** at the top. If it says there are no paydays yet, add an income source on the **Paychecks** page first.
    3. Read **Check to check** to see what each paycheck has to cover.
    4. Under **Debt planner**, pick a **Strategy**: **Avalanche** pays the highest interest first, **Snowball** pays the smallest balance first.
    5. Type the **Cushion per check** you want to keep back.
    6. Tap **Save**.

## Features

- 📊 Track subscriptions (daily, weekly, monthly, yearly)
- 💰 Manage multiple accounts with balances
- 💵 Track income sources
- 📉 Monitor debts and payments
- 🔐 Single sign-on (octopus-auth), multi-user
- 💾 SQLite database (per-user)

## Quick Start

### Using Docker Compose (Recommended)

1. Clone the repository:
```bash
git clone https://github.com/Octopus-Security/octopus-budget.git
cd octopus-budget
```

2. Provide the environment (see **Configuration**). `docker-compose.yml` reads
   its values from the shell or a `.env` file beside it. The compose joins the
   external `octopus_network` Docker network (create it first) and expects an
   octopus-auth reachable at `AUTH_SERVICE_URL`.

3. Run with Docker Compose:
```bash
docker-compose up -d
```

4. The container listens on 3000 and compose publishes it on the loopback
   interface only: `http://127.0.0.1:3001`. Signing in needs octopus-auth
   (see **Signing in**), so a standalone copy cannot log anyone in.

### Manual Setup

1. Install dependencies (`@octopus-security/auth-client` is a private package
   and needs a registry token):
```bash
npm install
```

2. Point it at an octopus-auth (optional if you use the defaults):
```bash
export AUTH_SERVICE_URL=http://localhost:3002   # where this app verifies sessions
export AUTH_PUBLIC_URL=https://your-auth-host   # where the browser is sent to sign in
```

3. Run the application:
```bash
node index.js     # listens on PORT, default 3000
```

## Signing in

There is no password or session store in this app. Sign-in is single sign-on
through octopus-auth: `/login`, `/register` and `/logout` redirect to octopus-auth,
which sets the `octopus_sso` cookie for the whole domain. On each request this
app verifies that cookie against octopus-auth (`AUTH_SERVICE_URL`, cached) and
sets `req.user`; an unauthenticated page request is redirected to octopus-auth's
sign-in page (`AUTH_PUBLIC_URL`). Bearer-token API callers use
`@octopus-security/auth-client`'s `createAuthMiddleware()`, which verifies RS256
tokens with `AUTH_PUBLIC_KEY` (read by the client library, not by this repo's
code) and, with `AUTH_REMOTE_VERIFY=1`, also asks octopus-auth so revoked
sessions stop working. After sign-in, a per-user app-access check
(`appAccess.js`, slug `budget`) can still refuse an account. Account creation
exists only on octopus-auth; `POST /api/auth/register` here answers 410.
There is no dev-mode login or bypass.

## Map

- `index.js` (~1,070 lines, all routes): setup and security middleware, `/health`, `/api/build`, SSO and
  `requireLogin` (`ensureUserDb` creates a user's tables), login/logout, the dashboard `GET /`, then form
  routes for subscriptions, accounts, income, debts, credit scores, graphs, providers, installments and
  transactions, `/api/internal/transactions` (service-to-service), settings, the JSON `/api/*` routes behind
  `authenticateJWT`, and finally `require('./planner/routes').register(...)`.
- `database.js`: `getDatabase(username)` returns that account's own SQLite models (one file per user, no owner
  column), with a bounded handle cache, pragmas, and `INDEXES`. Models: Subscription, Account, Income, Debt,
  Installment, Provider, Transaction, CreditScore, Snapshot.
- `planner/`: the paycheck plan and debt planner (`routes.js` registers the pages; `models.js` its tables;
  `schedule.js`, `payday.js`, `bills.js`, `debt.js`, `plan.js`, `dates.js` are pure logic).
- `views/*.ejs`: server-rendered pages (`index.ejs` is the dashboard, ~840 lines of cards); `views/partials/`.
- `public/`: `theme.css` (the only stylesheet; colours are `--o-*` kit tokens, linked after `views/partials/kit-head.ejs`, which boots the theme and loads the kit's tokens and the `data-app="budget"` accent from `/kit`), `confirm-actions.js`, `favicon.svg`. Brand green is `--o-accent`; money in, saved and ok are `--o-success`.
- `lib/cards.js` (pure card maths and the full-number guard, `test/cards-lib.test.js`), `lib/cards-routes.js`
  (`/cards` and `/api/cards`; `views/cards.ejs`; styles `.cc-*` in `theme.css`). A credit card is a `Debt` row with
  `kind='card'`, so it still feeds net worth and the debt planner. `database.js` `ensureCardColumns()` adds its
  nullable columns to existing databases (PRAGMA-checked `ADD COLUMN`, safe to rerun).
- `lib/safeguards.js`, `lib/same-site-guard.js`, `appAccess.js`, `kitDialog.js`, `build.js`: security headers,
  cross-site POST refusal, the app access gate, themed dialogs, build stamp and versioned asset URLs.
- `api/`: legacy mobile REST scaffold, not mounted by `index.js`; the live `/api/*` routes are in `index.js`.
- `test/*.test.js`: `node:test` suites. `CLAUDE.md` and `ROADMAP.md` hold working notes and the backlog.

## Routes

`index.js` holds them all except the paycheck planner (`planner/routes.js`) and the cards (`lib/cards-routes.js`). Pages are behind `requireLogin` (signed in plus the app gate; `ensureUserDb` opens your own database), the JSON API behind `authenticateJWT`. A delete or mark-paid link followed from another site is refused (`lib/same-site-guard.js`). `api/` is not mounted.

| Path | Method | Auth | Purpose |
|---|---|---|---|
| `/health`, `/api/build` | GET | none | liveness and build stamp |
| `/kit/*`, `/_kit/:file` | GET | none | the suite kit's files and dialog |
| `/api/user-data` | POST | one-time ticket from auth | export or delete one person's data |
| `/login`, `/register`, `/logout` | GET | none | redirect to the central sign-in, sign-up or sign-out |
| `/api/auth/login` | POST | none | passes a login to octopus-auth (503 if it can't be reached) |
| `/api/auth/register` | POST | none | 410: sign-up moved to octopus-auth |
| `/` | GET | signed in | the dashboard |
| `/subscriptions`, `/subscriptions/edit/:id`, `/subscriptions/delete/:id` | POST, GET | signed in | add, edit or delete a subscription |
| `/accounts`, `/accounts/delete/:id` | POST, GET | signed in | add or delete an account balance |
| `/income` | POST | signed in | set income |
| `/debts`, `/debts/delete/:id` | POST, GET | signed in | add, update or delete a debt |
| `/credit-scores` | POST | signed in | record a credit score |
| `/graphs` | GET | signed in | the graphs |
| `/providers`, `/providers/delete/:id` | POST, GET | signed in | pay-later providers |
| `/installments`, `/installments/paid/:id`, `/installments/delete/:id` | POST, GET | signed in | a pay-later plan, mark a payment paid, delete it |
| `/transactions`, `/transactions/edit/:id`, `/transactions/delete/:id` | POST, GET | signed in | log, edit or delete spending |
| `/settings`, `/settings/change-password` | GET, POST | signed in | settings |
| `/cards`, `/cards/:id/delete` | GET, POST | signed in | credit cards (refuses a full card number; `last4` must be 4 digits) |
| `/plan`, `/plan.json`, `/plan/settings` | GET, POST | signed in | the check-to-check plan |
| `/plan/bills`, `/plan/bills/subscription/:id`, `/plan/bills/debt/:id` | GET, POST | signed in | bills in the plan |
| `/paychecks`, `/paychecks/sources`, `/sources/:id`, `/sources/:id/delete`, `/sources/:id/apply-average`, `/paychecks/checkin` | GET, POST | signed in | paychecks and the payday check-in |
| `/api/internal/transactions` | POST | `x-internal-secret` (fails closed when unset) | another service records a purchase |
| `/api/subscriptions`, `/api/accounts`, `/api/income`, `/api/debts` (and `/:id`) | GET, POST, PUT, DELETE | `authenticateJWT` | the same data as JSON |
| `/api/cards` | GET | `authenticateJWT` | cards and their summary |

Keep this table in the same commit as a route change.
## Adding things

`npm test` runs `node --test test/*.test.js`. With no local `node_modules`, borrow a sibling's with
`node ../octopus-vault/scripts/lenders.mjs octopus-budget`.

- **A tracked thing (model, routes, card).** Define the model in `database.js`; load it in `GET /` and pass it to
  `res.render('index', ...)`; add `app.post('/thing', requireLogin, ...)` and a delete route in `index.js`
  (copy the Debt routes); add a `.card` to `views/index.ejs`. If it should be graphed, add a column to Snapshot
  and set it in the upsert in `GET /`. `CLAUDE.md` has the step-by-step recipe. Test: `test/isolation.test.js`
  (accounts never share data) and a route test in the style of `test/planner-routes.test.js`.
- **A planner feature.** Pure logic in `planner/` with a test in `test/planner.test.js`; pages in
  `planner/routes.js`, rendered by `views/plan*.ejs` or `views/paychecks.ejs` (tested in `test/planner-routes.test.js`).
  New planner tables go in `planner/models.js`.
- **A column or table.** Each user's tables are created and altered by `sync({ alter: true })` in `ensureUserDb`
  (once per user per process). On SQLite that rebuilds a table, so back up the data volume before shipping a
  column, keep new columns nullable or defaulted, never drop one, and never use `sync({ force: true })`. An
  index goes in `INDEXES` in `database.js` (`CREATE INDEX IF NOT EXISTS`).
- **A card field.** Add the column to the Debt model and to `CARD_COLUMNS` in `database.js` (so existing databases
  get it), parse it in `parseCard` in `lib/cards-routes.js`, show it in `views/cards.ejs`. Tests:
  `test/cards-migration.test.js` and `test/cards-routes.test.js`. Never add a field for a full number, CVV, expiry or PIN.
- **A page.** Add `views/x.ejs` (with `<html lang="en" data-app="budget">` and `include('partials/kit-head')` before the stylesheet) and a `requireLogin` route; link `/theme.css` through the `asset()` helper so
  a style change is not hidden by caching (`test/asset-stamps.test.js`). No native `alert/confirm/prompt`
  (`test/no-native-dialogs.test.js`).
- **An env var.** Read it in code, then pass it in `docker-compose.yml`; `test/env-wiring.test.js` fails if code
  reads a name the compose does not pass. Never commit a value.
- **Isolation.** Data is one database per account, so an unfiltered query inside it is correct; the boundary is
  how the username becomes a filename (`resolveStorage`). A record another account's id would address is simply absent.

## Configuration

Environment variables the code reads (`grep process.env`):
- `PORT` - Application port (default: 3000; compose sets 3000 and publishes it as `127.0.0.1:3001`)
- `AUTH_SERVICE_URL` - Where this app verifies sessions (default `http://octopus-auth:3002`)
- `AUTH_PUBLIC_URL` - Where the browser is sent to sign in (default: the estate's auth host)
- `AUTH_REMOTE_VERIFY` - `1` makes Bearer routes verify with octopus-auth (set in compose)
- `APP_ACCESS_SLUG` - This app's slug for per-user access (default `budget`); `UPGRADE_URL` - link shown on the refusal page
- `INTERNAL_SECRET` - Shared secret for `/api/internal/transactions` (machine-to-machine); empty means that route refuses every call
- `BUDGET_OWNER` - Whose budget receives internal writes that name nobody (default set in code)

`APP_PASSWORD` and `SESSION_SECRET` are not read by any code. `SESSION_SECRET`
is still listed in `docker-compose.yml` and `.env.example` but nothing uses it,
and `JWT_SECRET` is deliberately empty there (retired). `NODE_ENV=production`
is set by compose; this repo's code does not read it.

## Docker Deployment

The application is designed to work with Portainer auto-deployment:

1. In Portainer, create a new stack
2. Use the GitHub deployment option
3. Point to: `https://github.com/Octopus-Security/octopus-budget`
4. Set environment variables in Portainer
5. Deploy!

## Data Persistence

Data is stored in SQLite databases in the `/data` directory. Each user gets their own database file (`username_database.sqlite`). In Docker, this is persisted via the `budget_data` volume.

## Tech Stack

- Node.js + Express
- SQLite + Sequelize ORM
- EJS templating
- Single sign-on via octopus-auth (`@octopus-security/auth-client`)

## License

MIT

## Paycheck plan and debt planner
`/paychecks` (income sources with weekly / biweekly / semi-monthly / monthly / custom
schedules, payday check-in, estimated-vs-actual history), `/plan` (check-to-check
plan and debt planner, `/plan.json` for the raw data), `/plan/bills` (real due
dates for subscriptions, due days for debts). Code is in `planner/`; the plan is
computed on every read and never stored. Dashboard widgets can render
`partials/payday_prompt.ejs` and `computePlan()` from `planner/routes.js`.
