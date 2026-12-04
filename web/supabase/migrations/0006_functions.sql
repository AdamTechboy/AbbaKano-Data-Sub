-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0006
-- Financial functions: wallet movements, ledger posting, triggers, platform
-- accounts. All balance changes flow through wallet_debit / wallet_credit,
-- which lock the wallet row (SELECT … FOR UPDATE) inside the caller's
-- transaction, refuse negative balances, write the wallet_transactions row
-- and post a balanced debit/credit pair to the ledger.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'wallets', 'pin_secrets', 'products', 'data_plans', 'pricing_rules',
    'agent_profiles', 'commission_rules', 'referrals', 'referral_config',
    'payment_intents', 'withdrawal_requests', 'kyc_profiles', 'admin_roles',
    'vtu_transactions', 'support_tickets'
  ] loop
    execute format('drop trigger if exists set_updated_at_%1$s on %1$s', t);
    execute format(
      'create trigger set_updated_at_%1$s before update on %1$s for each row execute function set_updated_at()', t
    );
  end loop;
end $$;

-- ── Platform ledger accounts ────────────────────────────────────────────────
insert into ledger_accounts (account_code, name) values
  ('PLATFORM:PROVIDER_PAYABLE',    'VTU provider payable'),
  ('PLATFORM:COMMISSION_PAYABLE',  'Agent commission payable'),
  ('PLATFORM:REFERRAL_REWARDS',    'Referral reward payable'),
  ('PLATFORM:PAYSTACK_CLEARING',   'Paystack deposits clearing'),
  ('PLATFORM:WITHDRAWAL_PAYABLE',  'Withdrawals payable'),
  ('PLATFORM:ADJUSTMENTS',         'Administrative adjustments')
on conflict (account_code) do nothing;

-- ── Ledger posting with balance assertion ───────────────────────────────────
create or replace function post_ledger_entries(
  p_entry_group uuid,
  p_lines jsonb
) returns void as $$
declare
  line jsonb;
  debits bigint := 0;
  credits bigint := 0;
begin
  if jsonb_array_length(p_lines) < 2 then
    raise exception 'LEDGER_UNBALANCED: a group needs at least two lines';
  end if;

  for line in select * from jsonb_array_elements(p_lines) loop
    insert into ledger_entries (entry_group, account_code, direction, amount_kobo)
    values (
      p_entry_group,
      line->>'account_code',
      (line->>'direction')::wallet_direction,
      (line->>'amount_kobo')::bigint
    );
    if (line->>'direction') = 'debit' then
      debits := debits + (line->>'amount_kobo')::bigint;
    else
      credits := credits + (line->>'amount_kobo')::bigint;
    end if;
  end loop;

  if debits <> credits or debits <= 0 then
    raise exception 'LEDGER_UNBALANCED: debits=% credits=% group=%', debits, credits, p_entry_group;
  end if;
end;
$$ language plpgsql;

-- ── Ensure per-user wallet ledger account exists ────────────────────────────
create or replace function ensure_wallet_account(p_user_id uuid) returns void as $$
begin
  insert into ledger_accounts (account_code, name, owner_user_id)
  values ('WALLET:' || p_user_id::text, 'User wallet ' || p_user_id::text, p_user_id)
  on conflict (account_code) do nothing;
end;
$$ language plpgsql;

-- ── wallet_debit ────────────────────────────────────────────────────────────
-- Allowed counter accounts (whitelist) per movement type:
--   purchase   → PLATFORM:PROVIDER_PAYABLE
--   withdrawal → PLATFORM:WITHDRAWAL_PAYABLE
--   admin_debit→ PLATFORM:ADJUSTMENTS
create or replace function wallet_debit(
  p_user_id uuid,
  p_amount_kobo bigint,
  p_reference text,
  p_movement_type wallet_movement_type,
  p_counter_account text,
  p_description text,
  p_metadata jsonb default null,
  p_entry_group uuid default null
) returns table (balance_after bigint, wallet_transaction_id uuid) as $$
declare
  v_wallet wallets;
  v_new_balance bigint;
  v_tx_id uuid;
  v_group uuid := coalesce(p_entry_group, gen_random_uuid());
begin
  if p_amount_kobo <= 0 then
    raise exception 'INVALID_AMOUNT: debit amount must be positive';
  end if;

  if p_movement_type not in ('purchase', 'withdrawal', 'admin_debit') then
    raise exception 'INVALID_MOVEMENT: % is not a debit movement', p_movement_type;
  end if;

  if p_counter_account not in (
    'PLATFORM:PROVIDER_PAYABLE', 'PLATFORM:WITHDRAWAL_PAYABLE', 'PLATFORM:ADJUSTMENTS'
  ) then
    raise exception 'INVALID_ACCOUNT: % is not an allowed debit counter-account', p_counter_account;
  end if;

  select * into v_wallet from wallets where user_id = p_user_id for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND: no wallet for user %', p_user_id;
  end if;

  if v_wallet.balance_kobo < p_amount_kobo then
    raise exception 'INSUFFICIENT_FUNDS: balance=% needed=%', v_wallet.balance_kobo, p_amount_kobo;
  end if;

  v_new_balance := v_wallet.balance_kobo - p_amount_kobo;

  update wallets set balance_kobo = v_new_balance where id = v_wallet.id
  returning * into v_wallet;

  perform ensure_wallet_account(p_user_id);

  insert into wallet_transactions (
    wallet_id, user_id, direction, movement_type, amount_kobo,
    balance_before_kobo, balance_after_kobo, reference, description, status, metadata
  ) values (
    v_wallet.id, p_user_id, 'debit', p_movement_type, p_amount_kobo,
    v_wallet.balance_kobo + p_amount_kobo, v_new_balance, p_reference, p_description, 'successful', p_metadata
  ) returning id into v_tx_id;

  perform post_ledger_entries(v_group, jsonb_build_array(
    jsonb_build_object('account_code', 'WALLET:' || p_user_id::text, 'direction', 'debit', 'amount_kobo', p_amount_kobo),
    jsonb_build_object('account_code', p_counter_account, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
  ));

  return query select v_new_balance, v_tx_id;
end;
$$ language plpgsql;

-- ── wallet_credit ───────────────────────────────────────────────────────────
create or replace function wallet_credit(
  p_user_id uuid,
  p_amount_kobo bigint,
  p_reference text,
  p_movement_type wallet_movement_type,
  p_counter_account text,
  p_description text,
  p_metadata jsonb default null,
  p_entry_group uuid default null
) returns table (balance_after bigint, wallet_transaction_id uuid) as $$
declare
  v_wallet wallets;
  v_new_balance bigint;
  v_tx_id uuid;
  v_group uuid := coalesce(p_entry_group, gen_random_uuid());
begin
  if p_amount_kobo <= 0 then
    raise exception 'INVALID_AMOUNT: credit amount must be positive';
  end if;

  if p_movement_type not in ('funding', 'refund', 'commission', 'referral_reward', 'admin_credit') then
    raise exception 'INVALID_MOVEMENT: % is not a credit movement', p_movement_type;
  end if;

  if p_counter_account not in (
    'PLATFORM:PAYSTACK_CLEARING', 'PLATFORM:PROVIDER_PAYABLE',
    'PLATFORM:COMMISSION_PAYABLE', 'PLATFORM:REFERRAL_REWARDS', 'PLATFORM:WITHDRAWAL_PAYABLE',
    'PLATFORM:ADJUSTMENTS'
  ) then
    raise exception 'INVALID_ACCOUNT: % is not an allowed credit counter-account', p_counter_account;
  end if;

  select * into v_wallet from wallets where user_id = p_user_id for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND: no wallet for user %', p_user_id;
  end if;

  v_new_balance := v_wallet.balance_kobo + p_amount_kobo;

  update wallets set balance_kobo = v_new_balance where id = v_wallet.id;

  perform ensure_wallet_account(p_user_id);

  insert into wallet_transactions (
    wallet_id, user_id, direction, movement_type, amount_kobo,
    balance_before_kobo, balance_after_kobo, reference, description, status, metadata
  ) values (
    v_wallet.id, p_user_id, 'credit', p_movement_type, p_amount_kobo,
    v_wallet.balance_kobo, v_new_balance, p_reference, p_description, 'successful', p_metadata
  ) returning id into v_tx_id;

  perform post_ledger_entries(v_group, jsonb_build_array(
    jsonb_build_object('account_code', p_counter_account, 'direction', 'debit', 'amount_kobo', p_amount_kobo),
    jsonb_build_object('account_code', 'WALLET:' || p_user_id::text, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
  ));

  return query select v_new_balance, v_tx_id;
end;
$$ language plpgsql;

-- ── New auth user → profile + wallet bootstrap ──────────────────────────────
-- Runs for users created directly through Supabase Auth (e.g. dashboard
-- signups). The registration API additionally updates profile fields.
create or replace function handle_new_user() returns trigger as $$
declare
  v_code text;
begin
  -- Generate a unique referral code (TBC + 6 unambiguous chars).
  v_code := 'TBC' || substr(
    translate(
      encode(gen_random_bytes(8), 'base64'),
      '/+=0189OoIi1l', 'ABCDEFGHJKMNPQRSTUVWXYZ'
    ), 1, 6
  );
  while exists (select 1 from profiles where referral_code = v_code) loop
    v_code := 'TBC' || substr(
      translate(encode(gen_random_bytes(8), 'base64'), '/+=0189OoIi1l', 'ABCDEFGHJKMNPQRSTUVWXYZ'),
      1, 6
    );
  end loop;

  insert into public.profiles (id, email, full_name, status, referral_code, email_verified)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', coalesce(new.raw_user_meta_data->>'name', '')),
    'active',
    v_code,
    coalesce(new.email_confirmed_at is not null, false)
  ) on conflict (id) do nothing;

  insert into public.wallets (user_id, balance_kobo, currency)
  values (new.id, 0, 'NGN') on conflict (user_id) do nothing;

  perform ensure_wallet_account(new.id);

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
