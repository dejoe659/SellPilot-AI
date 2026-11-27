-- =============================================================================
-- SellPilot AI - Migration 3: Row Level Security
-- Rule of thumb: a user may only touch rows whose business_id they are an
-- ACTIVE member of, and writes are further limited by role.
--   owner/admin : everything
--   manager     : products, categories, expenses, invoices, customers, sales
--   cashier     : record sales + customers, read products
-- Subscriptions are written ONLY by the server (service role / Paystack webhook).
-- =============================================================================

alter table public.profiles          enable row level security;
alter table public.businesses        enable row level security;
alter table public.employees         enable row level security;
alter table public.business_counters enable row level security;  -- no policies: RPC only
alter table public.categories        enable row level security;
alter table public.products          enable row level security;
alter table public.customers         enable row level security;
alter table public.sales             enable row level security;
alter table public.sale_items        enable row level security;
alter table public.expenses          enable row level security;
alter table public.invoices          enable row level security;
alter table public.invoice_items     enable row level security;
alter table public.subscriptions     enable row level security;
alter table public.payments          enable row level security;
alter table public.ai_conversations  enable row level security;
alter table public.ai_messages       enable row level security;

-- ---------- profiles ---------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_business_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- businesses (INSERT only via create_business RPC) -----------------
create policy businesses_select on public.businesses for select to authenticated
  using (public.is_member(id));
create policy businesses_update on public.businesses for update to authenticated
  using (public.has_role(id, array['owner','admin']::public.business_role[]))
  with check (public.has_role(id, array['owner','admin']::public.business_role[]));
create policy businesses_delete on public.businesses for delete to authenticated
  using (public.has_role(id, array['owner']::public.business_role[]));

-- ---------- employees --------------------------------------------------------
create policy employees_select on public.employees for select to authenticated
  using (public.is_member(business_id));
create policy employees_insert on public.employees for insert to authenticated
  with check (public.has_role(business_id, array['owner','admin']::public.business_role[]) and role <> 'owner');
create policy employees_update on public.employees for update to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.business_role[]) and role <> 'owner')
  with check (public.has_role(business_id, array['owner','admin']::public.business_role[]) and role <> 'owner');
create policy employees_delete on public.employees for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.business_role[]) and role <> 'owner');

-- ---------- categories & products (read: all members, write: manager+) -------
create policy categories_select on public.categories for select to authenticated
  using (public.is_member(business_id));
create policy categories_write on public.categories for all to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

create policy products_select on public.products for select to authenticated
  using (public.is_member(business_id));
create policy products_write on public.products for all to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

-- ---------- customers (all members can add/edit; manager+ can delete) --------
create policy customers_select on public.customers for select to authenticated
  using (public.is_member(business_id));
create policy customers_insert on public.customers for insert to authenticated
  with check (public.is_member(business_id));
create policy customers_update on public.customers for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy customers_delete on public.customers for delete to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

-- ---------- sales & sale_items ----------------------------------------------
create policy sales_select on public.sales for select to authenticated
  using (public.is_member(business_id));
create policy sales_insert on public.sales for insert to authenticated
  with check (public.is_member(business_id) and sold_by = auth.uid());
create policy sales_update on public.sales for update to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy sales_delete on public.sales for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.business_role[]));

create policy sale_items_select on public.sale_items for select to authenticated
  using (public.is_member(business_id));
create policy sale_items_insert on public.sale_items for insert to authenticated
  with check (public.is_member(business_id));
create policy sale_items_update on public.sale_items for update to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy sale_items_delete on public.sale_items for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.business_role[]));

-- ---------- expenses (financial: manager+ only, including reads) --------------
create policy expenses_select on public.expenses for select to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy expenses_write on public.expenses for all to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

-- ---------- invoices & items (manager+) ---------------------------------------
create policy invoices_select on public.invoices for select to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy invoices_write on public.invoices for all to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

create policy invoice_items_select on public.invoice_items for select to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy invoice_items_write on public.invoice_items for all to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]))
  with check (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));

-- ---------- subscriptions: read-only for members; writes = service role ------
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.is_member(business_id));

-- ---------- payments ---------------------------------------------------------
-- Subscription payments are inserted/verified server-side only (Paystack).
create policy payments_select on public.payments for select to authenticated
  using (public.has_role(business_id, array['owner','admin','manager']::public.business_role[]));
create policy payments_insert on public.payments for insert to authenticated
  with check (
    kind <> 'subscription'
    and public.has_role(business_id, array['owner','admin','manager']::public.business_role[])
  );

-- ---------- AI conversations: private to the user, inside their business -----
create policy ai_conversations_all on public.ai_conversations for all to authenticated
  using (user_id = auth.uid() and public.is_member(business_id))
  with check (user_id = auth.uid() and public.is_member(business_id));

create policy ai_messages_all on public.ai_messages for all to authenticated
  using (
    public.is_member(business_id)
    and exists (
      select 1 from public.ai_conversations c
       where c.id = conversation_id and c.user_id = auth.uid() and c.business_id = ai_messages.business_id
    )
  )
  with check (
    public.is_member(business_id)
    and exists (
      select 1 from public.ai_conversations c
       where c.id = conversation_id and c.user_id = auth.uid() and c.business_id = ai_messages.business_id
    )
  );
