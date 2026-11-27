-- =============================================================================
-- SellPilot AI - Migration 5: least-privilege grants for the application role
--
-- The web app must connect as `sellpilot_app` (NOT the table owner, NOT a superuser, NOT a
-- BYPASSRLS role), otherwise Row Level Security is silently skipped.
-- Create the login after migrating:   alter role sellpilot_app login password '...';
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'sellpilot_app') then
    create role sellpilot_app nologin;
  end if;
end
$$;

grant usage on schema public to sellpilot_app;

-- Tenant data: RLS decides which rows.
grant select, insert, update, delete on
  public.businesses, public.employees, public.categories, public.products, public.customers,
  public.sales, public.sale_items, public.expenses, public.invoices, public.invoice_items,
  public.payments, public.ai_conversations, public.ai_messages
  to sellpilot_app;

-- Subscriptions: read-only for the app role (writes go through trusted functions in later phases).
grant select on public.subscriptions to sellpilot_app;

-- Users: never password_hash / lockout columns.
grant select (id, email, full_name, phone, email_verified_at, created_at) on public.users to sellpilot_app;
grant update (full_name, phone) on public.users to sellpilot_app;

-- sessions, password_resets, business_counters: no direct access at all.

-- Functions: nothing is executable by PUBLIC; grant only what the app needs.
revoke execute on all functions in schema public from public;
alter default privileges in schema public revoke execute on functions from public;

grant execute on function
  public.current_user_id(),
  public.is_member(uuid),
  public.has_role(uuid, public.business_role[]),
  public.shares_business_with(uuid),
  public.create_business(text, text, text),
  public.next_number(uuid, text, text),
  public.get_dashboard_summary(uuid, int),
  public.auth_register(text, text, text),
  public.auth_find_credentials(text),
  public.auth_record_login(uuid, boolean),
  public.auth_create_session(uuid, text, timestamptz, text),
  public.auth_resolve_session(text),
  public.auth_delete_session(text),
  public.auth_create_reset(text, text, timestamptz),
  public.auth_consume_reset(text, text)
  to sellpilot_app;
