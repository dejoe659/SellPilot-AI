-- =============================================================================
-- SellPilot AI - Migration 4: authentication functions
-- The app database role has NO direct access to users.password_hash, sessions or
-- password_resets. All reads/writes go through these SECURITY DEFINER functions,
-- which only ever handle token HASHES (raw tokens exist only in cookies / emails).
-- =============================================================================

create or replace function public.auth_register(p_email text, p_full_name text, p_password_hash text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  -- A duplicate email raises unique_violation (23505); the app turns it into a friendly message.
  insert into public.users (email, full_name, password_hash)
  values (lower(trim(p_email)), trim(p_full_name), p_password_hash)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.auth_find_credentials(p_email text)
returns table (id uuid, password_hash text, locked_until timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.password_hash, u.locked_until
    from public.users u
   where u.email = lower(trim(p_email));
$$;

-- 5 consecutive failures lock the account for 15 minutes.
create or replace function public.auth_record_login(p_user_id uuid, p_success boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_success then
    update public.users set failed_attempts = 0, locked_until = null where id = p_user_id;
  else
    update public.users
       set locked_until    = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end,
           failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end
     where id = p_user_id;
  end if;
end;
$$;

create or replace function public.auth_create_session(
  p_user_id uuid, p_token_hash text, p_expires_at timestamptz, p_user_agent text default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.sessions where user_id = p_user_id and expires_at < now();
  insert into public.sessions (user_id, token_hash, expires_at, user_agent)
  values (p_user_id, p_token_hash, p_expires_at, left(p_user_agent, 300));
end;
$$;

create or replace function public.auth_resolve_session(p_token_hash text)
returns table (user_id uuid, email text, full_name text)
language sql stable security definer set search_path = public as $$
  select u.id, u.email, u.full_name
    from public.sessions s
    join public.users u on u.id = s.user_id
   where s.token_hash = p_token_hash and s.expires_at > now();
$$;

create or replace function public.auth_delete_session(p_token_hash text)
returns void language sql security definer set search_path = public as $$
  delete from public.sessions where token_hash = p_token_hash;
$$;

-- Returns true when the email belongs to an account (the app uses that to decide whether to
-- send mail, but always shows the same message to the visitor).
create or replace function public.auth_create_reset(p_email text, p_token_hash text, p_expires_at timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
begin
  select id into v_user from public.users where email = lower(trim(p_email));
  if v_user is null then
    return false;
  end if;
  delete from public.password_resets where user_id = v_user and used_at is null;
  insert into public.password_resets (user_id, token_hash, expires_at)
  values (v_user, p_token_hash, p_expires_at);
  return true;
end;
$$;

-- Single-use reset: marks the token used, sets the new password, unlocks the account and
-- signs the user out everywhere. Returns the user id, or NULL if the token is invalid/expired/used.
create or replace function public.auth_consume_reset(p_token_hash text, p_new_password_hash text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
begin
  update public.password_resets
     set used_at = now()
   where token_hash = p_token_hash and used_at is null and expires_at > now()
  returning user_id into v_user;

  if v_user is null then
    return null;
  end if;

  update public.users
     set password_hash = p_new_password_hash, failed_attempts = 0, locked_until = null
   where id = v_user;
  delete from public.sessions where user_id = v_user;
  return v_user;
end;
$$;
