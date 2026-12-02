-- =============================================================================
-- SellPilot AI - Migration 9: Paystack subscriptions (Phase 5)
--
-- The app role can only READ subscriptions. Changes happen through these functions:
--   start_subscription_payment    owner starts a checkout; creates a PENDING payment (amount set by the server)
--   complete_subscription_payment called ONLY after the server verified the payment with Paystack (verify API
--                                 or a signature-checked webhook). Idempotent; checks amount + currency.
--   fail_subscription_payment     marks a still-pending payment failed
-- Access is derived from current_period_end at read time, so an expired plan can never look active.
-- =============================================================================

create or replace function public.start_subscription_payment(p_business_id uuid, p_plan text, p_amount numeric, p_reference text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.has_role(p_business_id, array['owner']::public.business_role[]) then
    raise exception 'Only the business owner can manage the subscription' using errcode = '42501';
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

create or replace function public.complete_subscription_payment(p_reference text, p_amount numeric, p_currency text, p_details jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_pay   public.payments%rowtype;
  v_plan  text;
  v_sub   public.subscriptions%rowtype;
  v_start timestamptz;
  v_end   timestamptz;
begin
  select * into v_pay from public.payments where reference = p_reference and kind = 'subscription' for update;
  if not found then
    raise exception 'Unknown payment reference' using errcode = 'P0002';
  end if;

  -- Already applied (webhook + callback both arrive): do nothing.
  if v_pay.status = 'success' then
    return jsonb_build_object('applied', false, 'already', true, 'business_id', v_pay.business_id);
  end if;

  if upper(coalesce(p_currency, '')) <> 'NGN' or p_amount is distinct from v_pay.amount then
    update public.payments set status = 'failed',
           gateway_payload = gateway_payload || jsonb_build_object('rejected', 'amount_or_currency_mismatch', 'seen_amount', p_amount, 'seen_currency', p_currency)
     where id = v_pay.id;
    -- Recorded (not raised) so the rejection is not rolled back; the app treats applied=false as an error.
    return jsonb_build_object('applied', false, 'rejected', true, 'business_id', v_pay.business_id);
  end if;

  v_plan := v_pay.gateway_payload ->> 'plan';
  select * into v_sub from public.subscriptions where business_id = v_pay.business_id for update;

  -- Renewing early (or finishing a trial) keeps the days already left.
  v_start := greatest(now(), coalesce(v_sub.current_period_end, now()));
  if v_sub.id is not null and v_sub.status in ('cancelled', 'expired') then v_start := now(); end if;
  v_end := v_start + interval '30 days';

  if v_sub.id is null then
    insert into public.subscriptions (business_id, plan, status, current_period_start, current_period_end)
    values (v_pay.business_id, v_plan::public.subscription_plan, 'active', now(), v_end);
  else
    update public.subscriptions
       set plan = v_plan::public.subscription_plan, status = 'active', current_period_start = v_start, current_period_end = v_end
     where id = v_sub.id;
  end if;

  update public.payments
     set status = 'success', paid_at = now(), gateway_payload = gateway_payload || jsonb_build_object('paystack', p_details)
   where id = v_pay.id;

  return jsonb_build_object('applied', true, 'business_id', v_pay.business_id, 'plan', v_plan, 'period_end', v_end);
end;
$$;

create or replace function public.fail_subscription_payment(p_reference text)
returns void language sql security definer set search_path = public as $$
  update public.payments set status = 'failed'
   where reference = p_reference and kind = 'subscription' and status = 'pending';
$$;

revoke execute on function public.start_subscription_payment(uuid, text, numeric, text) from public;
revoke execute on function public.complete_subscription_payment(text, numeric, text, jsonb) from public;
revoke execute on function public.fail_subscription_payment(text) from public;
grant execute on function public.start_subscription_payment(uuid, text, numeric, text) to sellpilot_app;
grant execute on function public.complete_subscription_payment(text, numeric, text, jsonb) to sellpilot_app;
grant execute on function public.fail_subscription_payment(text) to sellpilot_app;
