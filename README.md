# SellPilot AI

**Run Your Business Smarter.** An AI-powered business management SaaS for Nigerian SMEs, retailers and online
vendors - sales, inventory, customers, expenses, invoices and analytics in one place.

Developed by **Lumivex Digital Solutions Ltd**.

**Stack:** Next.js 15 (App Router) + TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Storage), Paystack, Vercel.

## Build status

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | Architecture, database schema + RLS, authentication, dashboard | Done |
| 2 | Sales, inventory, customers | Next |
| 3 | Expenses, invoices (PDF) | Planned |
| 4 | AI business assistant | Planned |
| 5 | Paystack subscriptions + expiry management | Planned |

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the design and security model.

## Setup

### 1. Create a Supabase project
Create a project at <https://supabase.com>, then copy the **Project URL** and **anon/publishable key** from
*Project Settings -> API*.

### 2. Run the migrations
Apply the files in `supabase/migrations/` **in order**:

1. `20261127000001_core_schema.sql` - tables, constraints, triggers
2. `20261127000002_functions.sql` - helper + RPC functions (`create_business`, `get_dashboard_summary`, ...)
3. `20261127000003_rls_policies.sql` - Row Level Security

Either paste each file into the Supabase **SQL Editor**, or use the CLI:

```bash
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

### 3. Configure Auth
In *Authentication -> URL Configuration* set:
- **Site URL**: `http://localhost:3000` (your Vercel URL in production)
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and your production equivalent)

Email confirmation can stay on (recommended) - the app handles both modes.

### 4. Environment variables
```bash
cp .env.example .env.local
```
Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL`.
Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY`, `ANTHROPIC_API_KEY`) are used from Phase 3
onward and must **never** be prefixed with `NEXT_PUBLIC_`.

### 5. Run
```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck
npm run build
```

### 6. Deploy to Vercel
Import the repo in Vercel, add the same environment variables, and deploy. Update the Supabase Site URL and
Redirect URLs to your production domain.

## Roles

| Role | Access |
|------|--------|
| owner / admin | Everything, including team and subscription |
| manager | Dashboard, products, expenses, invoices, sales, customers |
| cashier | Record sales, customers; read-only products |
