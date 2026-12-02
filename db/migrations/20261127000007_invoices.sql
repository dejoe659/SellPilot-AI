-- =============================================================================
-- SellPilot AI - Migration 7: invoices (Phase 3)
--
-- Like the sales functions, these are SECURITY DEFINER and verify role + business themselves.
-- The client supplies descriptions, quantities and unit prices; subtotal, VAT, total, the invoice
-- number and the paid/unpaid status are always computed here, never taken from the browser.
-- =============================================================================

-- Status as the user should see it: "overdue" is derived from the due date (Lagos time), so it
-- can never be stale.
create or replace function public.invoice_status_now(
  p_status public.invoice_status, p_total numeric, p_paid numeric, p_due date
)
returns text language sql stable set search_path = public as $$
  select case
    when p_status = 'cancelled'                                   then 'cancelled'
    when p_status = 'draft'                                       then 'draft'
    when p_paid >= p_total and p_total > 0                        then 'paid'
    when p_due is not null and p_due < (now() at time zone 'Africa/Lagos')::date then 'overdue'
    when p_paid > 0                                               then 'partially_paid'
    else 'sent'
  end;
$$;

create or replace function public.create_invoice(
  p_business_id  uuid,
  p_customer_id  uuid,
  p_issue_date   date,
  p_due_date     date,
  p_items        jsonb,
  p_tax_percent  numeric default 0,
  p_notes        text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid      uuid := public.current_user_id();
  v_id       uuid;
  v_number   text;
  v_item     jsonb;
  v_desc     text;
  v_qty      int;
  v_price    numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_tax      numeric(14,2);
  v_tax_pct  numeric := coalesce(p_tax_percent, 0);
begin
  if v_uid is null or not public.has_role(p_business_id, array['owner','admin','manager']::public.business_role[]) then
    raise exception 'Only managers and above can create invoices' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Select a customer for this invoice';
  end if;
  if p_issue_date is null then
    raise exception 'Enter the invoice date';
  end if;
  if p_due_date is not null and p_due_date < p_issue_date then
    raise exception 'The due date cannot be before the invoice date';
  end if;
  if v_tax_pct < 0 or v_tax_pct > 100 then
    raise exception 'VAT must be between 0 and 100 percent';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line item';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'An invoice can have at most 100 line items';
  end if;

  v_number := public.next_number(p_business_id, 'invoice', 'INV-');

  insert into public.invoices (business_id, customer_id, invoice_number, status, issue_date, due_date, notes, created_by)
  values (p_business_id, p_customer_id, v_number, 'sent', p_issue_date, p_due_date, nullif(trim(p_notes), ''), v_uid)
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_desc  := trim(coalesce(v_item ->> 'description', ''));
    v_qty   := (v_item ->> 'quantity')::int;
    v_price := (v_item ->> 'unit_price')::numeric;

    if v_desc = '' or char_length(v_desc) > 200 then
      raise exception 'Each line item needs a description (up to 200 characters)';
    end if;
    if v_qty is null or v_qty < 1 or v_qty > 100000 then
      raise exception 'Quantities must be whole numbers of at least 1';
    end if;
    if v_price is null or v_price < 0 or v_price > 1000000000 then
      raise exception 'Unit prices must be between 0 and 1,000,000,000';
    end if;

    insert into public.invoice_items (business_id, invoice_id, description, quantity, unit_price)
    values (p_business_id, v_id, v_desc, v_qty, v_price);

    v_subtotal := v_subtotal + v_qty * v_price;
  end loop;

  v_tax := round(v_subtotal * v_tax_pct / 100, 2);

  update public.invoices
     set subtotal = v_subtotal, tax = v_tax, total_amount = v_subtotal + v_tax
   where id = v_id;

  return jsonb_build_object('id', v_id, 'invoice_number', v_number, 'total', v_subtotal + v_tax);
end;
$$;

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount     numeric,
  p_method     public.payment_method default 'transfer'
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.current_user_id();
  v_inv public.invoices%rowtype;
  v_due numeric(14,2);
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;

  if not found or v_uid is null
     or not public.has_role(v_inv.business_id, array['owner','admin','manager']::public.business_role[]) then
    raise exception 'Invoice not found';
  end if;
  if v_inv.status in ('cancelled', 'draft') then
    raise exception 'This invoice cannot accept payments';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a payment amount greater than zero';
  end if;

  v_due := v_inv.total_amount - v_inv.amount_paid;
  if v_due <= 0 then
    raise exception 'This invoice is already fully paid';
  end if;
  if p_amount > v_due then
    raise exception 'Payment is more than the balance due of %', v_due;
  end if;

  update public.invoices
     set amount_paid = amount_paid + p_amount,
         status      = case when amount_paid + p_amount >= total_amount then 'paid'::public.invoice_status
                            else 'partially_paid'::public.invoice_status end
   where id = p_invoice_id;

  insert into public.payments (business_id, kind, status, amount, method, invoice_id, customer_id, paid_at, created_by)
  values (v_inv.business_id, 'invoice', 'success', p_amount, p_method, v_inv.id, v_inv.customer_id, now(), v_uid);

  return jsonb_build_object('applied', p_amount, 'balance_due', v_due - p_amount);
end;
$$;

-- Only invoices with no payments can be cancelled (otherwise money would be left unexplained).
create or replace function public.cancel_invoice(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_inv public.invoices%rowtype;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;

  if not found or not public.has_role(v_inv.business_id, array['owner','admin','manager']::public.business_role[]) then
    raise exception 'Invoice not found';
  end if;
  if v_inv.status = 'cancelled' then
    raise exception 'This invoice is already cancelled';
  end if;
  if v_inv.amount_paid > 0 then
    raise exception 'An invoice with payments cannot be cancelled';
  end if;

  update public.invoices set status = 'cancelled' where id = p_invoice_id;
end;
$$;

-- Money still owed on invoices. SECURITY INVOKER: runs under the caller's RLS (manager+ only).
-- Invoices linked to a sale are excluded so a debt is never counted twice.
create or replace function public.get_invoice_summary(p_business_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
begin
  if not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'outstanding',    coalesce(sum(total_amount - amount_paid) filter (where total_amount > amount_paid), 0),
      'unpaid_count',   count(*) filter (where total_amount > amount_paid),
      'overdue_count',  count(*) filter (where total_amount > amount_paid and due_date < (now() at time zone 'Africa/Lagos')::date),
      'overdue_amount', coalesce(sum(total_amount - amount_paid)
                          filter (where total_amount > amount_paid and due_date < (now() at time zone 'Africa/Lagos')::date), 0)
    )
    from public.invoices
    where business_id = p_business_id and status not in ('cancelled', 'draft') and sale_id is null
  );
end;
$$;

revoke execute on function public.invoice_status_now(public.invoice_status, numeric, numeric, date) from public;
revoke execute on function public.create_invoice(uuid, uuid, date, date, jsonb, numeric, text) from public;
revoke execute on function public.record_invoice_payment(uuid, numeric, public.payment_method) from public;
revoke execute on function public.cancel_invoice(uuid) from public;
revoke execute on function public.get_invoice_summary(uuid) from public;

grant execute on function public.invoice_status_now(public.invoice_status, numeric, numeric, date) to sellpilot_app;
grant execute on function public.create_invoice(uuid, uuid, date, date, jsonb, numeric, text) to sellpilot_app;
grant execute on function public.record_invoice_payment(uuid, numeric, public.payment_method) to sellpilot_app;
grant execute on function public.cancel_invoice(uuid) to sellpilot_app;
grant execute on function public.get_invoice_summary(uuid) to sellpilot_app;
