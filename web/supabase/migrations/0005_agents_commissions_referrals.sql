-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0005
-- Agents, commissions, referrals, KYC, admin roles.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists agent_profiles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references profiles (id) on delete cascade,
  status          agent_status not null default 'pending',
  agent_level_id  uuid not null references agent_levels (id),
  parent_agent_id uuid references agent_profiles (id) on delete set null,
  business_name   text,
  business_address text,
  approved_at     timestamptz,
  approved_by     uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists agent_profiles_status_idx on agent_profiles (status, created_at desc);
create index if not exists agent_profiles_parent_idx on agent_profiles (parent_agent_id);

create table if not exists agent_relationships (
  id                uuid primary key default gen_random_uuid(),
  agent_profile_id  uuid not null references agent_profiles (id) on delete cascade,
  parent_profile_id uuid not null references agent_profiles (id) on delete cascade,
  started_at        timestamptz not null default now(),
  ended_at          timestamptz
);

create table if not exists commission_rules (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  applies_to      commission_applies_to not null default 'buyer_agent',
  calc_type       commission_calc_type not null default 'percentage',
  value           numeric(12, 4) not null default 0,
  settlement_mode commission_settlement_mode not null default 'instant',
  product_id      uuid references products (id) on delete cascade,
  service_type    service_type,
  agent_level_id  uuid references agent_levels (id) on delete cascade,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists commission_entries (
  id                    uuid primary key default gen_random_uuid(),
  rule_id               uuid not null references commission_rules (id),
  beneficiary_user_id   uuid not null references profiles (id) on delete cascade,
  vtu_transaction_id    uuid not null references vtu_transactions (id) on delete cascade,
  amount_kobo           bigint not null check (amount_kobo > 0),
  status                commission_status not null default 'pending',
  source                text not null default 'transaction',
  reversal_of_entry_id  uuid references commission_entries (id),
  approved_by           uuid references profiles (id) on delete set null,
  settled_at            timestamptz,
  created_at            timestamptz not null default now(),
  -- Duplicate-payment protection: one entry per (transaction, beneficiary, rule).
  unique (vtu_transaction_id, beneficiary_user_id, rule_id)
);

create index if not exists commission_entries_beneficiary_idx on commission_entries (beneficiary_user_id, created_at desc);
create index if not exists commission_entries_status_idx on commission_entries (status);

create table if not exists referrals (
  id               uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references profiles (id) on delete cascade,
  referred_user_id uuid not null unique references profiles (id) on delete cascade,
  code_used        text,
  status           text not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists referrals_referrer_idx on referrals (referrer_user_id, created_at desc);

create table if not exists referral_rewards (
  id                        uuid primary key default gen_random_uuid(),
  referral_id               uuid not null references referrals (id) on delete cascade,
  referrer_user_id          uuid not null references profiles (id) on delete cascade,
  trigger_event             reward_trigger not null,
  amount_kobo               bigint not null check (amount_kobo > 0),
  status                    reward_status not null default 'pending',
  source                    text not null default 'registration',
  vtu_transaction_id        uuid references vtu_transactions (id) on delete set null,
  vtu_transaction_reference text,
  wallet_credit_reference   text,
  settled_at                timestamptz,
  created_at                timestamptz not null default now(),
  -- One reward per trigger per referral — duplicate settlement is impossible.
  unique (referral_id, trigger_event)
);

create index if not exists referral_rewards_referrer_idx on referral_rewards (referrer_user_id, created_at desc);

create table if not exists referral_config (
  id                                     uuid primary key default gen_random_uuid(),
  is_enabled                             boolean not null default true,
  registration_reward_kobo               bigint not null default 0,
  first_transaction_reward_kobo          bigint not null default 0,
  min_first_transaction_amount_kobo      bigint not null default 0,
  require_phone_verified_for_registration boolean not null default false,
  updated_at                             timestamptz not null default now()
);

create table if not exists kyc_profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references profiles (id) on delete cascade,
  level      text not null default 'tier1',
  id_type    text,
  -- Only the LAST 4 digits of identity numbers are stored, never full values.
  id_number_last4 text,
  status     kyc_status not null default 'none',
  metadata   jsonb,
  reviewed_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references profiles (id) on delete cascade,
  role       admin_role_kind not null default 'admin',
  is_active  boolean not null default true,
  granted_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
