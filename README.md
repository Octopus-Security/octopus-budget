# Octopus Budget Tracker

A simple budget tracking application with subscription, account, income, and debt management.

## Features

- 📊 Track subscriptions (daily, weekly, monthly, yearly)
- 💰 Manage multiple accounts with balances
- 💵 Track income sources
- 📉 Monitor debts and payments
- 🔐 Password-protected multi-user support
- 💾 SQLite database (per-user)

## Quick Start

### Using Docker Compose (Recommended)

1. Clone the repository:
```bash
git clone https://github.com/anonymous14386/octopus-budget.git
cd octopus-budget
```

2. Create a `.env` file:
```bash
cp .env.example .env
# Edit .env and set your SESSION_SECRET and APP_PASSWORD
```

3. Run with Docker Compose:
```bash
docker-compose up -d
```

4. Access the app at `http://localhost:3001`

### Manual Setup

1. Install dependencies:
```bash
npm install
```

2. Set environment variables:
```bash
export APP_PASSWORD=your-secure-password
export SESSION_SECRET=your-random-secret-key
```

3. Run the application:
```bash
node index.js
```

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
- `public/`: `theme.css` (the only stylesheet), `confirm-actions.js`, `favicon.svg`.
- `lib/safeguards.js`, `lib/same-site-guard.js`, `appAccess.js`, `kitDialog.js`, `build.js`: security headers,
  cross-site POST refusal, the app access gate, themed dialogs, build stamp and versioned asset URLs.
- `api/`: legacy mobile REST scaffold, not mounted by `index.js`; the live `/api/*` routes are in `index.js`.
- `test/*.test.js`: `node:test` suites. `CLAUDE.md` and `ROADMAP.md` hold working notes and the backlog.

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
- **A page.** Add `views/x.ejs` and a `requireLogin` route; link `/theme.css` through the `asset()` helper so
  a style change is not hidden by caching (`test/asset-stamps.test.js`). No native `alert/confirm/prompt`
  (`test/no-native-dialogs.test.js`).
- **An env var.** Read it in code, then pass it in `docker-compose.yml`; `test/env-wiring.test.js` fails if code
  reads a name the compose does not pass. Never commit a value.
- **Isolation.** Data is one database per account, so an unfiltered query inside it is correct; the boundary is
  how the username becomes a filename (`resolveStorage`). A record another account's id would address is simply absent.

## Configuration

Environment variables:
- `APP_PASSWORD` - Password for login (default: "password")
- `SESSION_SECRET` - Secret key for session encryption
- `PORT` - Application port (default: 3000)
- `NODE_ENV` - Environment (development/production)

## Docker Deployment

The application is designed to work with Portainer auto-deployment:

1. In Portainer, create a new stack
2. Use the GitHub deployment option
3. Point to: `https://github.com/anonymous14386/octopus-budget`
4. Set environment variables in Portainer
5. Deploy!

## Data Persistence

Data is stored in SQLite databases in the `/data` directory. Each user gets their own database file (`username_database.sqlite`). In Docker, this is persisted via the `budget_data` volume.

## Tech Stack

- Node.js + Express
- SQLite + Sequelize ORM
- EJS templating
- Express Session for auth

## License

MIT

## Paycheck plan and debt planner
`/paychecks` (income sources with weekly / biweekly / semi-monthly / monthly / custom
schedules, payday check-in, estimated-vs-actual history), `/plan` (check-to-check
plan and debt planner, `/plan.json` for the raw data), `/plan/bills` (real due
dates for subscriptions, due days for debts). Code is in `planner/`; the plan is
computed on every read and never stored. Dashboard widgets can render
`partials/payday_prompt.ejs` and `computePlan()` from `planner/routes.js`.
