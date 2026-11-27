-- =============================================================================
-- SellPilot AI - Migration 2: helper + RPC functions
-- =============================================================================

-- ---------- Membership helpers (SECURITY DEFINER avoids RLS recursion) -------
create or replace function public.is_member(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e
     where e.business_id = p_business_id
       and e.user_id = auth.uid()
       and e.status = 'active'
  );
$$;

create or replace function public.has_role(p_business_id uuid, p_roles public.business_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e
     where e.business_id = p_business_id
       and e.user_id = auth.uid()
       and e.status = 'active'
       and e.role = any (p_roles)
  );
$$;

-- True when the target user shares at least one business with the caller.
create or replace function public.shares_business_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.employees me
      join public.employees other on other.business_id = me.business_id
     where me.user_id = auth.uid() and me.status = 'active'
       and other.user_id = p_user_id
  );
$$;

-- ---------- Create a business (owner membership + 14-day trial) --------------
-- Clients cannot INSERT into businesses directly (no policy); they call this.
create or replace function public.create_business(
  p_name    text,
  p_phone   text default null,
  p_address text default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_business_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_name is null or char_length(trim(p_name)) < 2 then
    raise exception 'Business name must be at least 2 characters' using errcode = '22023';
  end if;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;

  insert into public.businesses (owner_id, name, phone, address)
  values (v_uid, trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_address), ''))
  returning id into v_business_id;

  insert into public.employees (business_id, user_id, role)
  values (v_business_id, v_uid, 'owner');

  insert into public.subscriptions (business_id, plan, status)
  values (v_business_id, 'trial', 'trialing');

  return v_business_id;
end;
$$;

-- ---------- Sequential document numbers (RCT-00001, INV-00001) ---------------
create or replace function public.next_number(p_business_id uuid, p_key text, p_prefix text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_value bigint;
begin
  if not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;

  insert into public.business_counters (business_id, key, value)
  values (p_business_id, p_key, 1)
  on conflict (business_id, key)
  do update set value = public.business_counters.value + 1
  returning value into v_value;

  return p_prefix || lpad(v_value::text, 5, '0');
end;
$$;

-- ---------- Dashboard summary ------------------------------------------------
-- SECURITY INVOKER: runs with the caller's RLS, so figures only ever include
-- the caller's own business. Every number is computed from real rows.
--   estimated profit = completed sales - cost of goods sold - expenses
create or replace function public.get_dashboard_summary(p_business_id uuid, p_days int default 30)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare
  c_tz     constant text := 'Africa/Lagos';
  v_days   int  := greatest(least(coalesce(p_days, 30), 365), 1);
  v_today  date := (now() at time zone c_tz)::date;
  v_start  date := (now() at time zone c_tz)::date - (greatest(least(coalesce(p_days, 30), 365), 1) - 1);
  v_sales  numeric;
  v_count  int;
  v_cogs   numeric;
  v_exp    numeric;
  v_debt   numeric;
  v_inv    jsonb;
  v_daily  jsonb;
  v_top    jsonb;
  v_low    jsonb;
begin
  if not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;

  select coalesce(sum(total_amount), 0), count(*)
    into v_sales, v_count
    from public.sales
   where business_id = p_business_id
     and status = 'completed'
     and (sold_at at time zone c_tz)::date >= v_start;

  select coalesce(sum(si.quantity * si.unit_cost), 0)
    into v_cogs
    from public.sale_items si
    join public.sales s on s.id = si.sale_id and s.business_id = si.business_id
   where s.business_id = p_business_id
     and s.status = 'completed'
     and (s.sold_at at time zone c_tz)::date >= v_start;

  select coalesce(sum(amount), 0)
    into v_exp
    from public.expenses
   where business_id = p_business_id and expense_date >= v_start;

  select coalesce(sum(total_amount - amount_paid), 0)
    into v_debt
    from public.sales
   where business_id = p_business_id
     and status <> 'cancelled'
     and total_amount > amount_paid;

  select jsonb_build_object(
           'products',     count(*),
           'units',        coalesce(sum(stock_quantity), 0),
           'stock_value',  coalesce(sum(stock_quantity * cost_price), 0),
           'low_stock',    count(*) filter (where stock_quantity > 0 and stock_quantity <= low_stock_threshold),
           'out_of_stock', count(*) filter (where stock_quantity = 0)
         )
    into v_inv
    from public.products
   where business_id = p_business_id and is_active;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'date',     (v_start + g.i)::text,
             'sales',    coalesce(s.amt, 0),
             'expenses', coalesce(e.amt, 0)
           ) order by g.i), '[]'::jsonb)
    into v_daily
    from generate_series(0, v_days - 1) as g(i)
    left join (
      select (sold_at at time zone c_tz)::date as day, sum(total_amount) as amt
        from public.sales
       where business_id = p_business_id and status = 'completed'
         and (sold_at at time zone c_tz)::date >= v_start
       group by 1
    ) s on s.day = v_start + g.i
    left join (
      select expense_date as day, sum(amount) as amt
        from public.expenses
       where business_id = p_business_id and expense_date >= v_start
       group by 1
    ) e on e.day = v_start + g.i;

  select coalesce(jsonb_agg(t), '[]'::jsonb)
    into v_top
    from (
      select si.product_name as name,
             sum(si.quantity)::int as quantity,
             sum(si.line_total) as revenue
        from public.sale_items si
        join public.sales s on s.id = si.sale_id and s.business_id = si.business_id
       where s.business_id = p_business_id
         and s.status = 'completed'
         and (s.sold_at at time zone c_tz)::date >= v_start
       group by si.product_id, si.product_name
       order by sum(si.line_total) desc
       limit 5
    ) t;

  select coalesce(jsonb_agg(t), '[]'::jsonb)
    into v_low
    from (
      select id, name, stock_quantity, low_stock_threshold
        from public.products
       where business_id = p_business_id and is_active
         and stock_quantity <= low_stock_threshold
       order by stock_quantity asc, name asc
       limit 5
    ) t;

  return jsonb_build_object(
    'range_days',       v_days,
    'total_sales',      v_sales,
    'sales_count',      v_count,
    'total_cogs',       v_cogs,
    'total_expenses',   v_exp,
    'estimated_profit', v_sales - v_cogs - v_exp,
    'outstanding_debts', v_debt,
    'inventory',        v_inv,
    'daily',            v_daily,
    'top_products',     v_top,
    'low_stock_items',  v_low
  );
end;
$$;

-- ---------- Lock down function execution -------------------------------------
revoke all on function public.is_member(uuid)                            from public, anon;
revoke all on function public.has_role(uuid, public.business_role[])      from public, anon;
revoke all on function public.shares_business_with(uuid)                  from public, anon;
revoke all on function public.create_business(text, text, text)           from public, anon;
revoke all on function public.next_number(uuid, text, text)               from public, anon;
revoke all on function public.get_dashboard_summary(uuid, int)            from public, anon;

grant execute on function public.is_member(uuid)                          to authenticated;
grant execute on function public.has_role(uuid, public.business_role[])   to authenticated;
grant execute on function public.shares_business_with(uuid)               to authenticated;
grant execute on function public.create_business(text, text, text)        to authenticated;
grant execute on function public.next_number(uuid, text, text)            to authenticated;
grant execute on function public.get_dashboard_summary(uuid, int)         to authenticated;
