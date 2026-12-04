-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0002
-- Core identity, wallet and ledger tables.
-- All monetary amounts are BIGINT kobo (₦1 = 100 kobo). Never floats.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Profiles ────────────────────────────────────────────────────────────────
create table if not exists profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null,
  phone          text,
  full_name      text not null default '',
  status         user_status not null default 'active',
  kyc_status     kyc_status not null default 'none',
  referral_code  text unique,
  referred_by    uuid references profiles (id) on delete set null,
  email_verified boolean not null default false,
  phone_verified boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create unique index if not exists profiles_phone_unique on profiles (phone) where phone is not null;

-- ── Transaction PIN secrets (bcrypt hash — never plaintext) ─────────────────
create table if not exists pin_secrets (
  user_id         uuid primary key references profiles (id) on delete cascade,
  pin_hash        text not null,
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ── Wallets ─────────────────────────────────────────────────────────────────
create table if not exists wallets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references profiles (id) on delete cascade,
  balance_kobo bigint not null default 0 check (balance_kobo >= 0),
  currency    text not null default 'NGN',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── Wallet transaction log (mirrors the double-entry ledger) ────────────────
create table if not exists wallet_transactions (
  id                 uuid primary key default gen_random_uuid(),
  wallet_id          uuid not null references wallets (id) on delete cascade,
  user_id            uuid not null references profiles (id) on delete cascade,
  direction          wallet_direction not null,
  movement_type      wallet_movement_type not null,
  amount_kobo        bigint not null check (amount_kobo > 0),
  balance_before_kobo bigint not null,
  balance_after_kobo  bigint not null,
  reference          text not null unique,
  description        text not null default '',
  status             text not null default 'successful',
  metadata           jsonb,
  created_at         timestamptz not null default now()
);

create index if not exists wallet_tx_user_idx on wallet_transactions (user_id, created_at desc);
create index if not exists wallet_tx_wallet_idx on wallet_transactions (wallet_id, created_at desc);

-- ── Double-entry ledger ─────────────────────────────────────────────────────
create table if not exists ledger_accounts (
  id            uuid primary key default gen_random_uuid(),
  account_code  text not null unique,
  name          text not null,
  owner_user_id uuid references profiles (id) on delete cascade,
  created_at    timestamptz not null default now()
);

create table if not exists ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  entry_group  uuid not null,
  account_code text not null references ledger_accounts (account_code),
  direction    wallet_direction not null,
  amount_kobo  bigint not null check (amount_kobo > 0),
  created_at   timestamptz not null default now()
);

create index if not exists ledger_entries_group_idx on ledger_entries (entry_group);
create index if not exists ledger_entries_account_idx on ledger_entries (account_code, created_at);

-- ── Platform settings ───────────────────────────────────────────────────────
create table if not exists app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- ── Audit log (append-only) ─────────────────────────────────────────────────
create table if not exists audit_logs (
  id            bigint generated always as identity primary key,
  actor_user_id uuid references profiles (id) on delete set null,
  action        text not null,
  entity_type   text,
  entity_id     text,
  metadata      jsonb,
  ip_address    text,
  user_agent    text,
  created_at    timestamptz not null default now()
);

create index if not exists audit_logs_action_idx on audit_logs (action, created_at desc);
create index if not exists audit_logs_actor_idx on audit_logs (actor_user_id, created_at desc);

-- ── Idempotency records ─────────────────────────────────────────────────────
create table if not exists idempotency_records (
  id              uuid primary key default gen_random_uuid(),
  key             text not null unique,
  user_id         uuid not null references profiles (id) on delete cascade,
  endpoint        text not null,
  request_hash    text not null,
  response_status integer,
  response_body   jsonb,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '24 hours'
);

create index if not exists idempotency_expiry_idx on idempotency_records (expires_at);

-- ── Notifications ───────────────────────────────────────────────────────────
create table if not exists notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles (id) on delete cascade,
  title      text not null,
  body       text not null default '',
  kind       text not null default 'info',
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

-- ── Support tickets ─────────────────────────────────────────────────────────
create table if not exists support_tickets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles (id) on delete cascade,
  subject    text not null,
  message    text not null,
  status     text not null default 'open',
  priority   text not null default 'normal',
  assigned_to uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
