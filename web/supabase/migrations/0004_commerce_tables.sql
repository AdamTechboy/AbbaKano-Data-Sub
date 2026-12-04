-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0004
-- Commerce: VTU transactions, payments, withdrawals, virtual accounts.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists vtu_transactions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references profiles (id) on delete cascade,
  wallet_id         uuid not null references wallets (id) on delete cascade,
  reference         text not null unique,
  transaction_type  service_type not null,
  product_id        uuid references products (id) on delete set null,
  data_plan_id      uuid references data_plans (id) on delete set null,
  network_code      text,
  recipient         text not null,
  amount_kobo       bigint not null check (amount_kobo > 0),
  status            vtu_status not null default 'pending',
  status_reason     text,
  provider_code     text,
  provider_reference text,
  provider_request  jsonb,
  provider_response jsonb,
  token             text,
  units             text,
  serial_number     text,
  metadata          jsonb,
  pricing_rule_id   uuid references pricing_rules (id) on delete set null,
  refunded_at       timestamptz,
  refund_reference  text,
  failed_at         timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists vtu_tx_user_idx on vtu_transactions (user_id, created_at desc);
create index if not exists vtu_tx_status_idx on vtu_transactions (status, created_at);
create index if not exists vtu_tx_provider_ref_idx on vtu_transactions (provider_reference);
create unique index if not exists vtu_tx_refund_unique on vtu_transactions (refund_reference) where refund_reference is not null;

create table if not exists payment_intents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles (id) on delete cascade,
  reference    text not null unique,
  provider     text not null default 'paystack',
  amount_kobo  bigint not null check (amount_kobo > 0),
  fees_kobo    bigint not null default 0,
  currency     text not null default 'NGN',
  status       payment_status not null default 'initialized',
  status_reason text,
  credited_at  timestamptz,
  metadata     jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists payment_intents_user_idx on payment_intents (user_id, created_at desc);
create index if not exists payment_intents_status_idx on payment_intents (status);

create table if not exists payment_webhook_events (
  id           bigint generated always as identity primary key,
  provider     text not null,
  event_id     text not null,
  payload      jsonb not null,
  processed_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (provider, event_id)
);

create table if not exists withdrawal_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles (id) on delete cascade,
  amount_kobo     bigint not null check (amount_kobo > 0),
  bank_name       text not null,
  account_number  text not null,
  account_name    text not null,
  note            text,
  status          withdrawal_status not null default 'pending',
  reviewed_by     uuid references profiles (id) on delete set null,
  reviewed_at     timestamptz,
  reviewed_note   text,
  payout_reference text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists withdrawal_user_idx on withdrawal_requests (user_id, created_at desc);
create index if not exists withdrawal_status_idx on withdrawal_requests (status, created_at);

-- Provider-issued dedicated virtual accounts (populated only when a virtual
-- account provider adapter is configured — never fabricated by the app).
create table if not exists user_virtual_accounts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references profiles (id) on delete cascade,
  provider       text not null,
  bank_name      text not null,
  account_number text not null,
  account_name   text not null,
  status         text not null default 'active',
  created_at     timestamptz not null default now(),
  unique (provider, account_number)
);

create index if not exists user_virtual_accounts_user_idx on user_virtual_accounts (user_id);
