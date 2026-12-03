# SellPilot AI - Architecture

## Overview

```
Browser -> Next.js (App Router: Server Components + Server Actions) -> PostgreSQL (RLS)
                    |
                    +--> Resend (password-reset email)
                    +--> Paystack (server-side verify + webhook)      [Phase 5]
                    +--> AI API  (server-side, business-scoped data)  [Phase 4]
```

- **Server-first.** Pages are Server Components; mutations are Server Actions validated with Zod. The browser never holds a
  secret and never talks to the database, Paystack or the AI provider directly.
- **Security lives in the database.** Row Level Security is the source of truth; the app's role checks are a second layer.

## Multi-tenancy

Every business-owned table has a `business_id`. A user belongs to one or more businesses through `employees`
(`role`: owner, admin, manager, cashier; `status`: active, suspended).

1. **RLS policies** on every table, built on `is_member(business_id)` and `has_role(business_id, roles[])`
   (`SECURITY DEFINER` helpers, so they do not recurse through RLS on `employees`).
2. **Composite foreign keys** `(id, business_id)`: a sale item cannot reference another business's product, a sale cannot
   reference another business's customer, and so on - even if application code had a bug.

### How the database knows who is asking
All tenant queries go through `withUser(userId, fn)` (`src/lib/db.ts`): it opens a transaction and runs
`set_config('app.user_id', <uuid>, true)`; policies read it through `current_user_id()`. With no user set the value is
NULL and every policy denies (fail closed). The setting is transaction-local, so pooled connections never leak identity.

### The restricted application role
RLS does not apply to superusers, `BYPASSRLS` roles or table owners. The app therefore connects as `sellpilot_app`
(migration 5), which has only the table/column/function privileges it needs. Notably it **cannot** read
`users.password_hash`, `sessions`, `password_resets` or `business_counters`. In production, `withUser` verifies the role
is not privileged and refuses to run otherwise. Migrations run separately as the owner (`DATABASE_MIGRATION_URL`).

## Authentication (own implementation on PostgreSQL)

- **Passwords:** scrypt (N=2^15, r=8, p=1), per-user salt, parameters stored in the hash, constant-time comparison.
- **Sessions:** a random 256-bit token lives in an `httpOnly`, `sameSite=lax`, `secure` (prod) cookie; only its SHA-256
  hash is stored in `sessions`. 30-day expiry. Every protected page validates the cookie against the database; the
  Edge middleware is only an optimistic redirect.
- **Access to auth tables** is exclusively through `SECURITY DEFINER` functions (`auth_register`, `auth_find_credentials`,
  `auth_create_session`, `auth_resolve_session`, `auth_create_reset`, `auth_consume_reset`, ...).
- **Brute force:** 5 consecutive failures lock the account for 15 minutes; unknown emails run a dummy hash so timing
  does not reveal whether an account exists.
- **Password reset:** single-use token (hash stored, 1-hour expiry) emailed via Resend; consuming it sets the password,
  unlocks the account and signs the user out everywhere. The "forgot password" response is identical whether or not the
  account exists.
- Redirect targets are validated as same-site relative paths. Server Actions carry Next.js' built-in origin (CSRF) check.

Known follow-ups: email verification and per-IP rate limiting on register/forgot-password.

## Schema

`users`, `sessions`, `password_resets`, `businesses`, `employees`, `categories`, `products`, `customers`, `sales`,
`sale_items`, `expenses`, `invoices`, `invoice_items`, `payments`, `subscriptions`, `ai_conversations`, `ai_messages`,
plus `business_counters` (sequential receipt/invoice numbers via `next_number()`).

- **Money** is `numeric(14,2)`, never floats; `CHECK`s enforce non-negative amounts and `amount_paid <= total_amount`.
- **Snapshots:** `sale_items.product_name` / `unit_cost` are copied at sale time so history and profit stay correct.
- **Stock** is decremented by a trigger on `sale_items`; `products.stock_quantity >= 0` is a `CHECK`.
- **Subscriptions / subscription payments** are not writable by the app role directly (Phase 5 adds trusted functions).

## Sales, payments and debts (Phase 2)

- `create_sale()` is one atomic transaction. The client sends only **product ids and quantities**; prices, costs, totals,
  receipt number and stock changes are all computed from database records on the server. Stock rows are locked
  (`FOR UPDATE`) so two cashiers cannot oversell the same item.
- `record_customer_payment()` applies a payment to a customer's oldest unpaid sales first (FIFO) and logs `payments` rows.
- `cancel_sale()` (manager and above) marks a sale cancelled and returns its stock; cancelled sales drop out of revenue and
  debt figures.
- A customer's outstanding balance is always `sum(total_amount - amount_paid)` over their non-cancelled sales.
- Walk-in (no customer) sales must be paid in full - debts need a customer to be owed by.

## Server action pattern

Forms submit through `useServerForm` (`onSubmit` -> server action). Actions validate with Zod and return a small
`FormState` (`error`, `fieldErrors`, `success`, `redirectTo`, `refresh`); they do **not** call `redirect()` or
`revalidatePath()`. The client hook then navigates or refreshes with an ordinary page fetch. In browser testing, actions
whose response carried a re-rendered page tree intermittently failed to update the UI, and this pattern removed that.
It also keeps what the user typed when the server reports a validation error, and disables the button while a request or
navigation is in flight so a double click cannot record a sale twice.

The low-stock bell in the header fetches `/api/low-stock` itself (the header is not re-rendered on page changes).

## Dashboard figures

All figures come from `get_dashboard_summary()` (`SECURITY INVOKER`, so it runs under the caller's RLS).

- Total sales = sum of `total_amount` for **completed** sales in the range
- Estimated profit = sales - cost of goods sold (`quantity * unit_cost`) - expenses
- Outstanding debts = sum of `total_amount - amount_paid` over non-cancelled sales
- Days are bucketed in `Africa/Lagos` time.

## Expenses and invoices (Phase 3)

- **Expenses** are manager-and-above only (RLS also hides them from cashiers). Reports use Africa/Lagos calendar-day ranges
  (`src/lib/dates.ts`, presets plus a custom range of up to 5 years); future-dated expenses are rejected. The CSV export
  (`/api/expenses/export`) is re-authorised on the server and neutralises spreadsheet formula injection.
- **Invoices** are created by `create_invoice()` (SECURITY DEFINER): the browser sends only descriptions, quantities and unit
  prices; subtotal, VAT (0 or 7.5%), total, the sequential `INV-` number and status are computed in the database.
  `record_invoice_payment()` row-locks the invoice and blocks over-payment; `cancel_invoice()` is refused once money has been
  received. "Overdue" is derived at read time (`invoice_status_now`, Lagos date) rather than stored, so it can never go stale.
- **PDF** (`/api/invoices/[id]/pdf`, Node runtime) is rendered server-side with `pdfkit` and the bundled Inter font (SIL OFL,
  in `assets/fonts/`) so the Naira sign prints correctly. `next.config.mjs` keeps `pdfkit` external and traces the fonts into
  the deployment. The route checks the session and RLS before rendering.
- **Dashboard** "Outstanding debts" = customer sale balances + unpaid invoices (`get_invoice_summary`, which excludes invoices
  that came from a sale so nothing is counted twice).

## AI assistant (Phase 4)

- `POST /api/assistant` (Node runtime) is the only place the Anthropic key is used; it never reaches the browser.
- The model answers by calling **read-only tools** (`src/lib/ai/tools.ts`): overview, top/slow products, low stock, expenses,
  receivables, top customers. The business and user ids are bound from the session, never taken from the model, and every query
  runs inside `withUser()` so RLS applies exactly as for the signed-in person. Tool inputs are clamped; results are size-capped.
- Owners, admins and managers only (it can read profit and expenses). Conversations/messages are stored per user in
  `ai_conversations`/`ai_messages` (RLS: a user sees only their own). Limits: 2,000 characters per question, 40 questions per
  user per hour, last 20 messages as context, at most 5 tool rounds per answer.
- Record text (product/customer names, notes) is treated as data; the system prompt tells the model not to follow instructions
  inside it. The assistant cannot change data, and replies are rendered as plain text (no HTML).

## Subscriptions (Phase 5)

- Plans and prices (Starter N5,000, Professional N10,000, Business Plus N20,000 per 30 days) live in `src/lib/plans.ts`; the
  browser only ever sends a plan id. New businesses start on a 14-day trial.
- **Checkout** (`POST /api/subscription/checkout`, owner only, same-origin only): `start_subscription_payment()` writes a
  PENDING payment with a random reference, then the server calls Paystack `transaction/initialize` and returns the hosted URL.
- **Confirmation, two independent paths, same idempotent function:**
  1. `GET /api/subscription/callback` verifies the transaction with Paystack's verify API (secret key, server-side).
  2. `POST /api/paystack/webhook` accepts only a valid `x-paystack-signature` (HMAC-SHA512 of the raw body, timing-safe).
  Both call `complete_subscription_payment()`, which locks the payment, checks the **amount and NGN currency against what we
  stored**, applies it once, and returns "already applied" on replays. A mismatch marks the payment failed and changes nothing.
- The app role has **read-only** access to `subscriptions` and cannot insert subscription payments; only these SECURITY
  DEFINER functions write them. The webhook has no user, so it uses `withSystem()` (no `app.user_id`, RLS shows nothing).
- **Expiry** is derived from `current_period_end` at read time (`ctx.subscription.active`), so nothing needs a cron job to
  lock an expired account. `requireBusiness()` redirects pages to `/dashboard/subscription`, `getActionContext()` refuses
  server actions (`denied()`), and API routes return 402. Each payment adds 30 days from the later of now and the current end,
  so early renewals keep the remaining days. A banner warns from 5 days out.
- Not stored: card data (Paystack hosted checkout) and the full Paystack payload (only id, channel, paid_at, currency).

## Platform admin portal

- `/admin` (Overview, Businesses, Payments, Activity log) is for the platform owner only. It is not linked from the app; anyone
  who is not an admin, signed in or not, gets a plain 404 (anonymous visitors are sent to sign in first).
- Admins live in `platform_admins`, keyed by **user id**. They are added by the deploy script from `PLATFORM_ADMIN_EMAIL`
  (set it, deploy once; the account must already be registered). The app role has no table access to `platform_admins` or `admin_audit`.
- Every admin read/write is a SECURITY DEFINER function that calls `_require_platform_admin()` inside the database, so the page
  guard is only a convenience. The portal returns account and subscription facts only, never sales, stock, customers or invoices.
- Actions: extend by N days, change plan, suspend/restore. Each is written to `admin_audit` (who, what, when). A suspended business
  loses access everywhere (pages, actions, API) and cannot start a payment; paying never lifts a suspension (`subscriptions.suspended`).

## Roadmap

All five planned phases are built. Known follow-ups:

- Plan tiers currently differ only in price; add per-plan limits (users, AI questions) in `src/lib/plans.ts` once decided.
- Team management UI (invite employees, change roles) and email verification.
- Per-IP rate limiting on auth endpoints; cost prices are hidden from cashiers in the UI but not at the database level.
- Optional renewal-reminder emails (the in-app banner already warns 5 days before expiry).
