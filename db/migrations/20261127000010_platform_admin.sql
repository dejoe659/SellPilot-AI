-- =============================================================================
-- SellPilot AI - Migration 10: platform admin portal
--
-- Platform admins are stored by USER ID in platform_admins (never by a client-supplied value).
-- The app role has NO table access to platform_admins or admin_audit; everything goes through the
-- SECURITY DEFINER functions below, and every one of them re-checks is_platform_admin() in the
-- database, so a hand-crafted request cannot reach cross-tenant data. Admin functions return account
-- and subscription facts only - never sales, stock, customers or invoices.
-- =============================================================================

alter table public.subscriptions add column if not exists suspended boolean not null default false;

create table if not exists public.platform_admins (
  user_id    uuid primary key references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit (
  id          bigint generated always as identity primary key,
  admin_id    uuid references public.users (id) on delete set null,
  action      text not null,
  business_id uuid references public.businesses (id) on delete set null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on public.admin_audit (created_at desc);

alter table public.platform_admins enable row level security;
alter table public.admin_audit enable row level security;
revoke all on public.platform_admins, public.admin_audit from public;
revoke all on public.platform_admins, public.admin_audit from sellpilot_app;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = public.current_user_id());
$$;

create or replace function public._require_platform_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not found' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_platform_admin();
  return jsonb_build_object(
    'businesses',  (select count(*) from public.businesses),
    'users',       (select count(*) from public.users),
    'paid',        (select count(*) from public.subscriptions where status = 'active' and current_period_end > now() and not suspended),
    'trialing',    (select count(*) from public.subscriptions where status = 'trialing' and current_period_end > now() and not suspended),
    'expired',     (select count(*) from public.subscriptions where not suspended and not (current_period_end > now() and status in ('trialing','active'))),
    'suspended',   (select count(*) from public.subscriptions where suspended),
    'revenue_total', (select coalesce(sum(amount), 0) from public.payments where kind = 'subscription' and status = 'success'),
    'revenue_30d',   (select coalesce(sum(amount), 0) from public.payments where kind = 'subscription' and status = 'success' and paid_at > now() - interval '30 days'),
    'new_7d',      (select count(*) from public.businesses where created_at > now() - interval '7 days')
  );
end;
$$;

create or replace function public.admin_list_businesses(p_search text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_platform_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(x)) from (
      select b.id, b.name, b.created_at, u.email as owner_email, u.full_name as owner_name,
             s.plan::text as plan, s.status::text as status, s.current_period_end, coalesce(s.suspended, false) as suspended,
             coalesce(s.current_period_end > now() and s.status in ('trialing','active') and not s.suspended, false) as active,
             (select count(*) from public.employees e where e.business_id = b.id and e.status = 'active') as members
        from public.businesses b
        join public.users u on u.id = b.owner_id
        left join public.subscriptions s on s.business_id = b.id
       where p_search is null or p_search = '' or b.name ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%'
       order by b.created_at desc
       limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
    ) x), '[]'::jsonb);
end;
$$;

create or replace function public.admin_list_payments(p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_platform_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(x)) from (
      select p.id, p.amount, p.status::text as status, p.reference, p.created_at, p.paid_at,
             p.gateway_payload ->> 'plan' as plan, b.name as business, b.id as business_id
        from public.payments p join public.businesses b on b.id = p.business_id
       where p.kind = 'subscription'
       order by p.created_at desc
       limit least(greatest(p_limit, 1), 200)
    ) x), '[]'::jsonb);
end;
$$;

create or replace function public.admin_list_audit(p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_platform_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(x)) from (
      select a.id, a.action, a.details, a.created_at, u.email as admin_email, b.name as business
        from public.admin_audit a
        left join public.users u on u.id = a.admin_id
        left join public.businesses b on b.id = a.business_id
       order by a.created_at desc
       limit least(greatest(p_limit, 1), 200)
    ) x), '[]'::jsonb);
end;
$$;

create or replace function public.admin_extend_subscription(p_business_id uuid, p_days int, p_reason text default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_sub public.subscriptions%rowtype;
  v_end timestamptz;
begin
  perform public._require_platform_admin();
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'Days must be between 1 and 365' using errcode = 'P0001';
  end if;
  select * into v_sub from public.subscriptions where business_id = p_business_id for update;
  if not found then
    raise exception 'Business not found' using errcode = 'P0001';
  end if;

  v_end := greatest(now(), v_sub.current_period_end) + make_interval(days => p_days);
  update public.subscriptions
     set current_period_end = v_end,
         status = case when status in ('expired', 'cancelled', 'past_due') then (case when plan = 'trial' then 'trialing' else 'active' end)::public.subscription_status else status end
   where id = v_sub.id;

  insert into public.admin_audit (admin_id, action, business_id, details)
  values (public.current_user_id(), 'extend_subscription', p_business_id, jsonb_build_object('days', p_days, 'new_end', v_end, 'reason', nullif(trim(p_reason), '')));
  return v_end;
end;
$$;

create or replace function public.admin_set_plan(p_business_id uuid, p_plan text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_old text;
begin
  perform public._require_platform_admin();
  if p_plan not in ('trial', 'starter', 'professional', 'business_plus') then
    raise exception 'Unknown plan' using errcode = 'P0001';
  end if;
  select plan::text into v_old from public.subscriptions where business_id = p_business_id for update;
  if not found then
    raise exception 'Business not found' using errcode = 'P0001';
  end if;
  update public.subscriptions set plan = p_plan::public.subscription_plan where business_id = p_business_id;
  insert into public.admin_audit (admin_id, action, business_id, details)
  values (public.current_user_id(), 'set_plan', p_business_id, jsonb_build_object('from', v_old, 'to', p_plan));
end;
$$;

create or replace function public.admin_set_suspended(p_business_id uuid, p_suspended boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_platform_admin();
  update public.subscriptions set suspended = p_suspended where business_id = p_business_id;
  if not found then
    raise exception 'Business not found' using errcode = 'P0001';
  end if;
  insert into public.admin_audit (admin_id, action, business_id, details)
  values (public.current_user_id(), case when p_suspended then 'suspend' else 'restore' end, p_business_id, jsonb_build_object('reason', nullif(trim(p_reason), '')));
end;
$$;

-- A suspended business cannot start new subscription payments (it would not lift the suspension anyway).
create or replace function public.start_subscription_payment(p_business_id uuid, p_plan text, p_amount numeric, p_reference text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.has_role(p_business_id, array['owner']::public.business_role[]) then
    raise exception 'Only the business owner can manage the subscription' using errcode = '42501';
  end if;
  if exists (select 1 from public.subscriptions where business_id = p_business_id and suspended) then
    raise exception 'This account is suspended. Please contact support.' using errcode = 'P0001';
  end if;
  if p_plan not in ('starter', 'professional', 'business_plus') then
    raise exception 'Unknown plan' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_reference is null or char_length(p_reference) < 10 then
    raise exception 'Invalid payment' using errcode = '22023';
  end if;

  insert into public.payments (business_id, kind, status, amount, method, reference, gateway_payload, created_by)
  values (p_business_id, 'subscription', 'pending', p_amount, 'paystack', p_reference,
          jsonb_build_object('plan', p_plan), public.current_user_id())
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.is_platform_admin() from public;
revoke execute on function public._require_platform_admin() from public;
revoke execute on function public.admin_overview() from public;
revoke execute on function public.admin_list_businesses(text, int, int) from public;
revoke execute on function public.admin_list_payments(int) from public;
revoke execute on function public.admin_list_audit(int) from public;
revoke execute on function public.admin_extend_subscription(uuid, int, text) from public;
revoke execute on function public.admin_set_plan(uuid, text) from public;
revoke execute on function public.admin_set_suspended(uuid, boolean, text) from public;

grant execute on function public.is_platform_admin() to sellpilot_app;
grant execute on function public.admin_overview() to sellpilot_app;
grant execute on function public.admin_list_businesses(text, int, int) to sellpilot_app;
grant execute on function public.admin_list_payments(int) to sellpilot_app;
grant execute on function public.admin_list_audit(int) to sellpilot_app;
grant execute on function public.admin_extend_subscription(uuid, int, text) to sellpilot_app;
grant execute on function public.admin_set_plan(uuid, text) to sellpilot_app;
grant execute on function public.admin_set_suspended(uuid, boolean, text) to sellpilot_app;
