-- =============================================================================
-- SellPilot AI - Migration 1: core schema (plain PostgreSQL)
-- Multi-tenant design: every business-owned row carries business_id.
-- Composite foreign keys (id, business_id) guarantee a row can never reference
-- a record that belongs to a different business.
-- =============================================================================

create extension if not exists "pgcrypto";

-- ---------- Enums ------------------------------------------------------------
create type public.business_role as enum ('owner', 'admin', 'manager', 'cashier');
create type public.employee_status as enum ('active', 'suspended');
create type public.sale_status as enum ('completed', 'pending', 'cancelled');
create type public.payment_method as enum ('cash', 'transfer', 'pos', 'card', 'paystack', 'other');
create type public.invoice_status as enum ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled');
create type public.subscription_plan as enum ('trial', 'starter', 'professional', 'business_plus');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'expired', 'cancelled');
create type public.payment_kind as enum ('subscription', 'sale', 'invoice');
create type public.payment_status as enum ('pending', 'success', 'failed');

-- ---------- Shared trigger: updated_at ---------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- Users + auth tables ----------------------------------------------
-- Plain PostgreSQL: we own authentication. password_hash is a scrypt hash.
-- The app role can NOT read password_hash, sessions or password_resets directly;
-- it only reaches them through the SECURITY DEFINER auth_* functions (migration 4).
create table public.users (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email)),
  password_hash   text not null,
  full_name       text not null default '',
  phone           text,
  email_verified_at timestamptz,
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  token_hash  text not null unique,
  user_agent  text,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index sessions_user_idx on public.sessions (user_id);

create table public.password_resets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------- Businesses -------------------------------------------------------
create table public.businesses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.users (id),
  name        text not null check (char_length(name) between 2 and 120),
  phone       text,
  email       text,
  address     text,
  logo_url    text,
  currency    text not null default 'NGN',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- Employees (business membership + role) ---------------------------
create table public.employees (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  role        public.business_role not null default 'cashier',
  status      public.employee_status not null default 'active',
  created_at  timestamptz not null default now(),
  unique (business_id, user_id)
);

-- ---------- Per-business document counters (receipts, invoices) --------------
create table public.business_counters (
  business_id uuid not null references public.businesses (id) on delete cascade,
  key         text not null,
  value       bigint not null default 0,
  primary key (business_id, key)
);

-- ---------- Categories -------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  created_at  timestamptz not null default now(),
  unique (id, business_id)
);
create unique index categories_business_name_uq on public.categories (business_id, lower(name));

-- ---------- Products ---------------------------------------------------------
create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references public.businesses (id) on delete cascade,
  category_id         uuid,
  name                text not null check (char_length(name) between 1 and 160),
  sku                 text,
  description         text,
  cost_price          numeric(14,2) not null default 0 check (cost_price >= 0),
  selling_price       numeric(14,2) not null check (selling_price >= 0),
  stock_quantity      integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  unit                text not null default 'piece',
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, business_id),
  foreign key (category_id, business_id) references public.categories (id, business_id)
);
create unique index products_business_sku_uq on public.products (business_id, sku) where sku is not null;
create index products_business_idx on public.products (business_id, is_active);

-- ---------- Customers --------------------------------------------------------
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 160),
  phone       text,
  email       text,
  address     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, business_id)
);
create index customers_business_idx on public.customers (business_id, name);

-- ---------- Sales ------------------------------------------------------------
create table public.sales (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  customer_id    uuid,
  receipt_number text not null,
  status         public.sale_status not null default 'completed',
  subtotal       numeric(14,2) not null default 0 check (subtotal >= 0),
  discount       numeric(14,2) not null default 0 check (discount >= 0),
  total_amount   numeric(14,2) not null default 0 check (total_amount >= 0),
  amount_paid    numeric(14,2) not null default 0 check (amount_paid >= 0),
  payment_method public.payment_method not null default 'cash',
  notes          text,
  sold_by        uuid references public.users (id) on delete set null,
  sold_at        timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, receipt_number),
  check (amount_paid <= total_amount),
  foreign key (customer_id, business_id) references public.customers (id, business_id)
);
create index sales_business_date_idx on public.sales (business_id, sold_at desc);
create index sales_customer_idx on public.sales (customer_id);

-- ---------- Sale items -------------------------------------------------------
-- product_name / unit_cost are snapshots so history and profit stay correct
-- even when a product is later renamed or re-priced.
create table public.sale_items (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  sale_id      uuid not null,
  product_id   uuid,
  product_name text not null,
  quantity     integer not null check (quantity > 0),
  unit_price   numeric(14,2) not null check (unit_price >= 0),
  unit_cost    numeric(14,2) not null default 0 check (unit_cost >= 0),
  line_total   numeric(14,2) generated always as (quantity * unit_price) stored,
  foreign key (sale_id, business_id) references public.sales (id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id)
);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_product_idx on public.sale_items (product_id);

-- ---------- Expenses ---------------------------------------------------------
create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  category       text not null default 'General',
  description    text,
  amount         numeric(14,2) not null check (amount > 0),
  expense_date   date not null default current_date,
  payment_method public.payment_method not null default 'cash',
  recorded_by    uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index expenses_business_date_idx on public.expenses (business_id, expense_date desc);

-- ---------- Invoices ---------------------------------------------------------
create table public.invoices (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  customer_id    uuid,
  sale_id        uuid,
  invoice_number text not null,
  status         public.invoice_status not null default 'draft',
  issue_date     date not null default current_date,
  due_date       date,
  subtotal       numeric(14,2) not null default 0 check (subtotal >= 0),
  tax            numeric(14,2) not null default 0 check (tax >= 0),
  total_amount   numeric(14,2) not null default 0 check (total_amount >= 0),
  amount_paid    numeric(14,2) not null default 0 check (amount_paid >= 0),
  notes          text,
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, invoice_number),
  check (amount_paid <= total_amount),
  foreign key (customer_id, business_id) references public.customers (id, business_id),
  foreign key (sale_id, business_id) references public.sales (id, business_id)
);
create index invoices_business_idx on public.invoices (business_id, status);

create table public.invoice_items (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  invoice_id  uuid not null,
  description text not null,
  quantity    integer not null check (quantity > 0),
  unit_price  numeric(14,2) not null check (unit_price >= 0),
  line_total  numeric(14,2) generated always as (quantity * unit_price) stored,
  foreign key (invoice_id, business_id) references public.invoices (id, business_id) on delete cascade
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);

-- ---------- Subscriptions (one per business; written only by the server) ------
create table public.subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  business_id               uuid not null unique references public.businesses (id) on delete cascade,
  plan                      public.subscription_plan not null default 'trial',
  status                    public.subscription_status not null default 'trialing',
  current_period_start      timestamptz not null default now(),
  current_period_end        timestamptz not null default (now() + interval '14 days'),
  paystack_customer_code    text,
  paystack_subscription_code text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- ---------- Payments ---------------------------------------------------------
create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  kind            public.payment_kind not null,
  status          public.payment_status not null default 'pending',
  amount          numeric(14,2) not null check (amount > 0),
  method          public.payment_method not null default 'cash',
  reference       text unique,
  sale_id         uuid,
  invoice_id      uuid,
  customer_id     uuid,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  gateway_payload jsonb,
  paid_at         timestamptz,
  created_by      uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  foreign key (sale_id, business_id) references public.sales (id, business_id),
  foreign key (invoice_id, business_id) references public.invoices (id, business_id),
  foreign key (customer_id, business_id) references public.customers (id, business_id)
);
create index payments_business_idx on public.payments (business_id, created_at desc);

-- ---------- AI conversations -------------------------------------------------
create table public.ai_conversations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  title       text not null default 'New conversation',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index ai_conversations_idx on public.ai_conversations (business_id, user_id, updated_at desc);

create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  business_id     uuid not null references public.businesses (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant')),
  content         text not null,
  created_at      timestamptz not null default now()
);
create index ai_messages_conv_idx on public.ai_messages (conversation_id, created_at);

-- ---------- updated_at triggers ---------------------------------------------
create trigger trg_users_updated         before update on public.users         for each row execute function public.set_updated_at();
create trigger trg_businesses_updated    before update on public.businesses    for each row execute function public.set_updated_at();
create trigger trg_products_updated      before update on public.products      for each row execute function public.set_updated_at();
create trigger trg_customers_updated     before update on public.customers     for each row execute function public.set_updated_at();
create trigger trg_invoices_updated      before update on public.invoices      for each row execute function public.set_updated_at();
create trigger trg_subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();
create trigger trg_ai_conv_updated       before update on public.ai_conversations for each row execute function public.set_updated_at();

-- ---------- Stock decrement when a sale item is recorded ---------------------
-- products.stock_quantity has CHECK (>= 0): overselling fails the whole sale.
create or replace function public.apply_sale_item_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.product_id is not null then
    update public.products
       set stock_quantity = stock_quantity - new.quantity
     where id = new.product_id and business_id = new.business_id;
  end if;
  return new;
end;
$$;

create trigger trg_sale_items_stock
  after insert on public.sale_items
  for each row execute function public.apply_sale_item_stock();
