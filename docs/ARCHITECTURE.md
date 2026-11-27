# SellPilot AI - Architecture

## Overview

```
Browser  ->  Next.js (App Router, Server Components + Server Actions)  ->  Supabase (Auth + Postgres + RLS)
                         |                                                   ^
                         +--> Paystack (server-side verify + webhook) -------+ (service role, server only)
                         +--> AI API   (server-side, business-scoped context)
```

- **Server-first.** Pages are Server Components; mutations are Server Actions validated with Zod. The browser never
  holds a secret and never talks to Paystack or the AI provider directly.
- **Security lives in the database.** Row Level Security is the source of truth; the app's role checks are a second layer
  that improves UX but is never relied on alone.

## Multi-tenancy

Every business-owned table has a `business_id`. A user belongs to one or more businesses through `employees`
(`role`: owner, admin, manager, cashier; `status`: active, suspended).

Two mechanisms keep tenants apart:

1. **RLS policies** on every table, built on `is_member(business_id)` and `has_role(business_id, roles[])`
   (`SECURITY DEFINER`, so they do not recurse through RLS on `employees`).
2. **Composite foreign keys** `(id, business_id)`. A sale item cannot point at another business's product, a sale cannot
   point at another business's customer, and so on - even if application code had a bug.

`businesses` has no INSERT policy; the only way to create one is the `create_business()` RPC, which also creates the owner
membership and a 14-day trial subscription atomically.

## Schema

`profiles` (users), `businesses`, `employees`, `categories`, `products`, `customers`, `sales`, `sale_items`,
`expenses`, `invoices`, `invoice_items`, `payments`, `subscriptions`, `ai_conversations`, `ai_messages`,
plus `business_counters` (sequential receipt/invoice numbers via `next_number()`).

Design decisions:

- **Money** is `numeric(14,2)`, never floats. `CHECK` constraints enforce non-negative amounts and
  `amount_paid <= total_amount`.
- **Snapshots.** `sale_items.product_name` and `unit_cost` are copied at sale time, so history and profit stay correct if a
  product is renamed or re-priced.
- **Stock** is decremented by a trigger on `sale_items`; `products.stock_quantity >= 0` is a `CHECK`, so overselling fails
  the whole transaction.
- **Subscriptions and subscription payments** are not writable by clients. Only the server (service role), after verifying
  with Paystack, may write them.

## Dashboard figures

All figures come from `get_dashboard_summary()`, a `SECURITY INVOKER` function - it runs under the caller's RLS, so it can
only ever see that user's business.

- Total sales = sum of `total_amount` for **completed** sales in the range
- Estimated profit = sales - cost of goods sold (`quantity * unit_cost`) - expenses
- Outstanding debts = sum of `total_amount - amount_paid` over non-cancelled sales
- Days are bucketed in `Africa/Lagos` time.

## Authentication & authorization

- Supabase Auth (email + password), cookie sessions via `@supabase/ssr`.
- `middleware.ts` refreshes the session and blocks unauthenticated access to `/dashboard` and `/onboarding`. It uses
  `getUser()` (validated against Supabase Auth), not `getSession()`.
- Password recovery: `/forgot-password` -> emailed link -> `/auth/callback` -> `/reset-password`. The forgot-password
  response is identical whether or not the account exists.
- Redirect targets are validated as same-site relative paths (no open redirects).
- Roles gate both navigation and page access (e.g. cashiers are redirected away from the profit dashboard), and RLS
  independently hides expenses, invoices and payments from cashiers.

## Roadmap

- **Phase 2:** sales (atomic `create_sale` RPC computing totals server-side, receipts), inventory CRUD + low-stock
  alerts, customers with purchase history and balances.
- **Phase 3:** expenses + reports, invoices + PDF download.
- **Phase 4:** AI assistant - server route builds context only from the caller's own business via RLS-bound queries.
- **Phase 5:** Paystack (Starter N5,000, Professional N10,000, Business Plus N20,000 per month): initialize on the server,
  verify the transaction server-side with the secret key, verify webhook signatures, update `subscriptions`,
  and gate features by status/expiry.
