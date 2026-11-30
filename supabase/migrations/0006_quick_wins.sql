-- PointEarner — quick win dal confronto con Bite Food Club (30/11/2026)
-- 1. Punti di benvenuto: ogni esercente sceglie quanti punti regalare alla prima visita (0 = nessuno).
--    Restano spendibili solo da quell'esercente (modello mono-merchant).
-- 2. Codice di riserva: con il QR il consumatore riceve un codice di 6 cifre, valido gli stessi 2 minuti,
--    che il personale può digitare se la fotocamera non legge il QR.

-- ─────────────────────────────────────────────
-- Schema
-- ─────────────────────────────────────────────
alter table public.merchants
  add column welcome_points integer not null default 0 check (welcome_points between 0 and 1000);
grant update (welcome_points) on public.merchants to authenticated;

alter table public.qr_tokens add column short_code text check (short_code ~ '^[0-9]{6}$');
create unique index qr_tokens_short_code_idx on public.qr_tokens (short_code);

-- ─────────────────────────────────────────────
-- QR + codice di riserva
-- ─────────────────────────────────────────────
drop function public.issue_qr_token();
create function public.issue_qr_token()
returns table (token text, expires_at timestamptz, short_code text)
language plpgsql volatile security definer set search_path = public
as $$
declare v_token text; v_code text; v_exp timestamptz := now() + interval '2 minutes'; v_try integer := 0;
begin
  if auth.uid() is null then raise exception 'NON_AUTENTICATO'; end if;
  delete from public.qr_tokens q where q.user_id = auth.uid() or q.expires_at < now();
  v_token := 'PE1.' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  loop
    v_try := v_try + 1;
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    begin
      insert into public.qr_tokens (token, user_id, expires_at, short_code)
      values (v_token, auth.uid(), v_exp, v_code);
      exit;
    exception when unique_violation then
      if v_try >= 10 then raise; end if;
    end;
  end loop;
  return query select v_token, v_exp, v_code;
end;
$$;
grant execute on function public.issue_qr_token() to authenticated;

-- Accetta sia il QR sia il codice di 6 cifre
create or replace function public.customer_from_token(p_token text)
returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare v_user uuid;
begin
  if p_token ~ '^[0-9]{6}$' then
    select user_id into v_user from public.qr_tokens where short_code = p_token and expires_at > now();
  else
    select user_id into v_user from public.qr_tokens where token = p_token and expires_at > now();
  end if;
  if v_user is null then
    raise exception 'QR_SCADUTO' using hint = 'Chiedi al cliente di riaprire la sua tessera';
  end if;
  return v_user;
end;
$$;
revoke execute on function public.customer_from_token(text) from authenticated, anon, public;

-- ─────────────────────────────────────────────
-- Lettura cliente: segnala la prima visita e i punti di benvenuto
-- ─────────────────────────────────────────────
create or replace function public.lookup_customer(p_merchant uuid, p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_customer uuid; v_name text; v_visits integer;
begin
  if not public.is_merchant_staff(p_merchant) then raise exception 'NON_AUTORIZZATO'; end if;
  v_customer := public.customer_from_token(p_token);
  select display_name into v_name from public.profiles where id = v_customer;
  select count(*) into v_visits from public.ledger
  where customer_id = v_customer and merchant_id = p_merchant and kind = 'EARN' and note is distinct from 'BENVENUTO';
  return jsonb_build_object(
    'display_name', coalesce(v_name, 'Cliente'),
    'balance', public.balance_of(v_customer, p_merchant),
    'visits', v_visits,
    'first_visit', v_visits = 0,
    'welcome_points', (select welcome_points from public.merchants where id = p_merchant),
    'can_operate', public.merchant_can_operate(p_merchant)
  );
end;
$$;

-- ─────────────────────────────────────────────
-- Assegnazione punti con bonus di benvenuto alla prima visita
-- ─────────────────────────────────────────────
create or replace function public.earn_points(p_merchant uuid, p_token text, p_points integer default null)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare v_customer uuid; v_points integer; v_welcome integer; v_first boolean;
begin
  if not public.is_merchant_staff(p_merchant) then raise exception 'NON_AUTORIZZATO'; end if;
  if not public.merchant_can_operate(p_merchant) then raise exception 'ABBONAMENTO_NON_ATTIVO'; end if;
  v_customer := public.customer_from_token(p_token);
  if v_customer = auth.uid() then raise exception 'AUTOASSEGNAZIONE'; end if;

  perform pg_advisory_xact_lock(hashtext(v_customer::text || p_merchant::text));
  if exists (
    select 1 from public.ledger
    where customer_id = v_customer and merchant_id = p_merchant and kind = 'EARN'
      and created_at > now() - interval '5 minutes'
  ) then
    raise exception 'GIA_ASSEGNATO';
  end if;

  select coalesce(p_points, points_per_visit), welcome_points into v_points, v_welcome
  from public.merchants where id = p_merchant;
  if v_points < 1 or v_points > 1000 then raise exception 'PUNTI_NON_VALIDI'; end if;

  v_first := not exists (
    select 1 from public.ledger where customer_id = v_customer and merchant_id = p_merchant and kind = 'EARN'
  );

  insert into public.ledger (merchant_id, customer_id, kind, points, staff_id)
  values (p_merchant, v_customer, 'EARN', v_points, auth.uid());

  if v_first and v_welcome > 0 then
    insert into public.ledger (merchant_id, customer_id, kind, points, staff_id, note)
    values (p_merchant, v_customer, 'EARN', v_welcome, auth.uid(), 'BENVENUTO');
  else
    v_welcome := 0;
  end if;

  return jsonb_build_object('points', v_points, 'welcome', v_welcome, 'balance', public.balance_of(v_customer, p_merchant));
end;
$$;

-- ─────────────────────────────────────────────
-- Riscatto: invalida il token anche se è stato usato il codice di 6 cifre
-- ─────────────────────────────────────────────
create or replace function public.redeem_reward(p_merchant uuid, p_token text, p_reward uuid)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare v_customer uuid; v_cost integer; v_title text; v_balance integer;
begin
  if not public.is_merchant_staff(p_merchant) then raise exception 'NON_AUTORIZZATO'; end if;
  v_customer := public.customer_from_token(p_token);

  select cost_points, title into v_cost, v_title from public.rewards
  where id = p_reward and merchant_id = p_merchant and active;
  if v_cost is null then raise exception 'PREMIO_NON_DISPONIBILE'; end if;

  perform pg_advisory_xact_lock(hashtext(v_customer::text || p_merchant::text));
  v_balance := public.balance_of(v_customer, p_merchant);
  if v_balance < v_cost then raise exception 'PUNTI_INSUFFICIENTI'; end if;

  insert into public.ledger (merchant_id, customer_id, kind, points, reward_id, staff_id)
  values (p_merchant, v_customer, 'REDEEM', -v_cost, p_reward, auth.uid());

  -- il QR (o il codice) usato per un riscatto non vale più
  delete from public.qr_tokens where token = p_token or short_code = p_token;

  return jsonb_build_object('reward', v_title, 'balance', v_balance - v_cost);
end;
$$;

-- ─────────────────────────────────────────────
-- Statistiche: i punti di benvenuto non contano come visita
-- ─────────────────────────────────────────────
create or replace function public.merchant_stats(p_merchant uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_merchant_staff(p_merchant) then raise exception 'NON_AUTORIZZATO'; end if;
  return jsonb_build_object(
    'scans_7d', (select count(*) from public.ledger where merchant_id = p_merchant and kind = 'EARN' and note is distinct from 'BENVENUTO' and created_at > now() - interval '7 days'),
    'customers_7d', (select count(distinct customer_id) from public.ledger where merchant_id = p_merchant and created_at > now() - interval '7 days'),
    'redemptions_7d', (select count(*) from public.ledger where merchant_id = p_merchant and kind = 'REDEEM' and created_at > now() - interval '7 days'),
    'customers_total', (select count(distinct customer_id) from public.ledger where merchant_id = p_merchant),
    'returning_customers', (
      select count(*) from (
        select customer_id from public.ledger
        where merchant_id = p_merchant and kind = 'EARN' and note is distinct from 'BENVENUTO'
        group by customer_id having count(*) >= 2
      ) t
    )
  );
end;
$$;
