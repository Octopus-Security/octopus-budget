# Octopus Budget Tracker

A simple budget tracking application with subscription, account, income, and debt management.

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
