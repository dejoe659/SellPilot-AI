-- =============================================================================
-- SellPilot AI - Migration 6: sales, customer payments, cancellations (Phase 2)
--
-- These are SECURITY DEFINER so cashiers can record sales/payments even though they cannot write
-- the `payments` table directly. Because they bypass RLS, each one verifies membership/role and
-- confines every lookup to p_business_id itself.
-- The client only ever supplies product ids + quantities: prices, costs, totals, receipt number
-- and stock changes are computed here from database records.
-- =============================================================================

create or replace function public.create_sale(
  p_business_id    uuid,
  p_customer_id    uuid,
  p_items          jsonb,
  p_discount       numeric default 0,
  p_amount_paid    numeric default null,
  p_payment_method public.payment_method default 'cash',
  p_notes          text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid      uuid := public.current_user_id();
  v_sale_id  uuid;
  v_receipt  text;
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2) := coalesce(p_discount, 0);
  v_total    numeric(14,2);
  v_paid     numeric(14,2);
  v_item     record;
  v_prod     record;
begin
  if v_uid is null or not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product to the sale';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'A sale can have at most 100 line items';
  end if;
  if v_discount < 0 then
    raise exception 'Discount cannot be negative';
  end if;
  if p_customer_id is not null and not exists (
       select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Customer not found';
  end if;

  v_receipt := public.next_number(p_business_id, 'receipt', 'RCT-');

  insert into public.sales (business_id, customer_id, receipt_number, status, payment_method, notes, sold_by)
  values (p_business_id, p_customer_id, v_receipt, 'completed', p_payment_method, nullif(trim(p_notes), ''), v_uid)
  returning id into v_sale_id;

  -- Aggregate duplicate lines and lock products in a stable order (avoids deadlocks between cashiers).
  for v_item in
    select (x ->> 'product_id')::uuid as product_id, sum((x ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) x
     group by 1
     order by 1
  loop
    if v_item.qty is null or v_item.qty <= 0 then
      raise exception 'Quantities must be greater than zero';
    end if;

    select * into v_prod
      from public.products
     where id = v_item.product_id and business_id = p_business_id and is_active
       for update;

    if not found then
      raise exception 'A selected product is no longer available';
    end if;
    if v_prod.stock_quantity < v_item.qty then
      raise exception 'Not enough stock for % (only % left)', v_prod.name, v_prod.stock_quantity;
    end if;

    insert into public.sale_items (business_id, sale_id, product_id, product_name, quantity, unit_price, unit_cost)
    values (p_business_id, v_sale_id, v_prod.id, v_prod.name, v_item.qty, v_prod.selling_price, v_prod.cost_price);

    v_subtotal := v_subtotal + v_item.qty * v_prod.selling_price;
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot be more than the subtotal';
  end if;
  v_total := v_subtotal - v_discount;
  v_paid  := coalesce(p_amount_paid, v_total);

  if v_paid < 0 or v_paid > v_total then
    raise exception 'Amount paid must be between 0 and the sale total';
  end if;
  if v_paid < v_total and p_customer_id is null then
    raise exception 'Select a customer to record a part-payment or credit sale';
  end if;

  update public.sales
     set subtotal = v_subtotal, discount = v_discount, total_amount = v_total, amount_paid = v_paid
   where id = v_sale_id;

  if v_paid > 0 then
    insert into public.payments (business_id, kind, status, amount, method, sale_id, customer_id, paid_at, created_by)
    values (p_business_id, 'sale', 'success', v_paid, p_payment_method, v_sale_id, p_customer_id, now(), v_uid);
  end if;

  return jsonb_build_object('id', v_sale_id, 'receipt_number', v_receipt, 'total', v_total, 'amount_paid', v_paid);
end;
$$;

-- ---------- Customer pays down their debt (oldest unpaid sales first) ----------------
create or replace function public.record_customer_payment(
  p_business_id uuid,
  p_customer_id uuid,
  p_amount      numeric,
  p_method      public.payment_method default 'cash'
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid         uuid := public.current_user_id();
  v_outstanding numeric(14,2);
  v_left        numeric(14,2);
  v_apply       numeric(14,2);
  v_sale        record;
begin
  if v_uid is null or not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a payment amount greater than zero';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Customer not found';
  end if;

  select coalesce(sum(total_amount - amount_paid), 0) into v_outstanding
    from public.sales
   where business_id = p_business_id and customer_id = p_customer_id
     and status <> 'cancelled' and total_amount > amount_paid;

  if p_amount > v_outstanding then
    raise exception 'Payment is more than the outstanding balance of %', v_outstanding;
  end if;

  v_left := p_amount;
  for v_sale in
    select id, total_amount, amount_paid
      from public.sales
     where business_id = p_business_id and customer_id = p_customer_id
       and status <> 'cancelled' and total_amount > amount_paid
     order by sold_at asc, id asc
       for update
  loop
    exit when v_left <= 0;
    v_apply := least(v_left, v_sale.total_amount - v_sale.amount_paid);

    update public.sales set amount_paid = amount_paid + v_apply where id = v_sale.id;
    insert into public.payments (business_id, kind, status, amount, method, sale_id, customer_id, paid_at, created_by)
    values (p_business_id, 'sale', 'success', v_apply, p_method, v_sale.id, p_customer_id, now(), v_uid);

    v_left := v_left - v_apply;
  end loop;

  return jsonb_build_object('applied', p_amount, 'remaining_balance', v_outstanding - p_amount);
end;
$$;

-- ---------- Cancel a sale: returns stock, removes it from revenue and debt ------------
-- Money already received is NOT refunded automatically; the payment rows stay as a record.
create or replace function public.cancel_sale(p_sale_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_biz    uuid;
  v_status public.sale_status;
begin
  select business_id, status into v_biz, v_status
    from public.sales where id = p_sale_id for update;

  if not found or not public.is_member(v_biz) then
    raise exception 'Sale not found';
  end if;
  if not public.has_role(v_biz, array['owner','admin','manager']::public.business_role[]) then
    raise exception 'Only managers and above can cancel a sale';
  end if;
  if v_status = 'cancelled' then
    raise exception 'This sale is already cancelled';
  end if;

  update public.products p
     set stock_quantity = p.stock_quantity + si.qty
    from (
      select product_id, sum(quantity)::int as qty
        from public.sale_items
       where sale_id = p_sale_id and product_id is not null
       group by product_id
    ) si
   where p.id = si.product_id and p.business_id = v_biz;

  update public.sales set status = 'cancelled' where id = p_sale_id;
end;
$$;

revoke execute on function public.create_sale(uuid, uuid, jsonb, numeric, numeric, public.payment_method, text) from public;
revoke execute on function public.record_customer_payment(uuid, uuid, numeric, public.payment_method) from public;
revoke execute on function public.cancel_sale(uuid) from public;

grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, numeric, public.payment_method, text) to sellpilot_app;
grant execute on function public.record_customer_payment(uuid, uuid, numeric, public.payment_method) to sellpilot_app;
grant execute on function public.cancel_sale(uuid) to sellpilot_app;
