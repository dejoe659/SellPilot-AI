# SellPilot AI

**Run Your Business Smarter.** An AI-powered business management SaaS for Nigerian SMEs, retailers and online
vendors - sales, inventory, customers, expenses, invoices and analytics in one place.

Developed by **Lumivex Digital Solutions Ltd**.

**Stack:** Next.js 15 (App Router) + TypeScript, Tailwind CSS, plain **PostgreSQL** (`pg`), Paystack, Vercel.

## Build status

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | Architecture, database schema + RLS, authentication, dashboard | Done |
| 2 | Sales + receipts, inventory, customers | Done |
| 3 | Expenses + reports (CSV export), invoices with PDF download | Done |
| 4 | AI business assistant | Done |
| 5 | Paystack subscriptions + expiry management | Done |

The AI assistant needs `ANTHROPIC_API_KEY` in the server environment (optional `ANTHROPIC_MODEL`, default `claude-sonnet-5-5`). Without it the page loads and explains that the assistant isn't configured.

**Paystack:** set `PAYSTACK_SECRET_KEY` and `NEXT_PUBLIC_SITE_URL` in your hosting environment (never commit them), then in the Paystack dashboard set the webhook URL to `<your site>/api/paystack/webhook`. Use a `sk_test_...` key until you are ready to take real payments.

**Admin portal:** register your own account first, then set `PLATFORM_ADMIN_EMAIL` to that email (with `DATABASE_MIGRATION_URL` for one deploy). The deploy script makes that account a platform admin; open `/admin`.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the design and security model.

## Setup

### 1. Create a PostgreSQL database
Any PostgreSQL 14+ works (local, Neon, Railway, Render, RDS, ...).

```bash
createdb sellpilot
```

### 2. Run the migrations (as the database OWNER)
```bash
npm install
DATABASE_MIGRATION_URL=postgres://postgres:postgres@localhost:5432/sellpilot npm run db:migrate
```
This applies `db/migrations/*.sql` in order and records them in `schema_migrations`; re-running is safe.

### 3. Give the app its restricted login
Migration 5 creates a `sellpilot_app` role with least-privilege grants. Give it a login:

```sql
alter role sellpilot_app login password 'a-long-random-password';
```

> **Important:** the running app must connect as `sellpilot_app`. Superusers, `BYPASSRLS` roles and table owners
> skip Row Level Security, which would remove tenant isolation. In production the app refuses to start queries
> if it detects such a role.

### 4. Environment variables
```bash
cp .env.example .env.local
```
Set `DATABASE_URL` (the `sellpilot_app` login) and `NEXT_PUBLIC_SITE_URL`. Optionally set `RESEND_API_KEY` +
`EMAIL_FROM` so password-reset emails are really sent; without a key the reset link is printed to the server
console (development only). Server secrets must **never** be prefixed with `NEXT_PUBLIC_`.

### 5. Run
```bash
npm run dev        # http://localhost:3000
npm run typecheck
npm run build
```

### 6. Deploy to Vercel
Use a hosted PostgreSQL with pooling (e.g. Neon's pooled connection string), run `db:migrate` against it with the owner
role, set `DATABASE_URL` (restricted role), `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY` and `EMAIL_FROM` in the Vercel
project, and deploy.

## Roles

| Role | Access |
|------|--------|
| owner / admin | Everything, including team and subscription |
| manager | Dashboard, products, expenses, invoices, sales, customers, cancel sales |
| cashier | Record sales and customers; read-only products |
