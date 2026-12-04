-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0003
-- Service catalogue: networks, biller products, data plans, pricing rules,
-- agent levels. Prices here are admin-managed; seed values are development
-- placeholders (see 0008 seed) and MUST be reviewed before going live.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists networks (
  id        uuid primary key default gen_random_uuid(),
  code      text not null unique,
  name      text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists products (
  id              uuid primary key default gen_random_uuid(),
  sku             text not null unique,
  service_type    service_type not null,
  network_code    text references networks (code),
  provider_code   text,
  name            text not null,
  amount_type     text not null default 'variable' check (amount_type in ('fixed', 'variable')),
  fixed_price_kobo bigint,
  min_amount_kobo  bigint,
  max_amount_kobo  bigint,
  cost_price_kobo  bigint not null default 0,
  retail_price_kobo bigint not null default 0,
  is_active       boolean not null default true,
  metadata        jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists products_service_idx on products (service_type, is_active);

create table if not exists data_plans (
  id               uuid primary key default gen_random_uuid(),
  network_code     text not null references networks (code),
  plan_code        text not null unique,
  name             text not null,
  volume_mb        integer not null default 0,
  validity_days    integer not null default 30,
  category         text not null default 'GENERAL',
  cost_price_kobo  bigint not null default 0,
  retail_price_kobo bigint not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists data_plans_network_idx on data_plans (network_code, is_active, volume_mb);

create table if not exists agent_levels (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  rank       integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists pricing_rules (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  pricing_model    pricing_model_kind not null default 'retail',
  price_kobo       bigint,
  fixed_markup_kobo bigint,
  percent_markup   numeric(7, 4),
  agent_level_id   uuid references agent_levels (id) on delete cascade,
  product_id       uuid references products (id) on delete cascade,
  user_id          uuid references profiles (id) on delete cascade,
  service_type     service_type,
  priority         integer not null default 10,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists pricing_rules_lookup_idx on pricing_rules (is_active, priority desc);
