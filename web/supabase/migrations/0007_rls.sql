-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0007
-- Row Level Security.
--
-- The Node.js backend connects with the service role / direct PostgreSQL
-- connection, which BYPASSES RLS and is fully guarded in code
-- (requireUser / requireAdmin). RLS here protects any direct client usage of
-- the Supabase publishable key (browser + mobile): users may read only their
-- own rows, and NO client can write financial rows directly — all financial
-- writes go through the backend API and security-definer SQL functions.
-- ═══════════════════════════════════════════════════════════════════════════

alter table profiles enable row level security;
alter table wallets enable row level security;
alter table wallet_transactions enable row level security;
alter table ledger_accounts enable row level security;
alter table ledger_entries enable row level security;
alter table pin_secrets enable row level security;
alter table vtu_transactions enable row level security;
alter table payment_intents enable row level security;
alter table withdrawal_requests enable row level security;
alter table agent_profiles enable row level security;
alter table commission_entries enable row level security;
alter table referrals enable row level security;
alter table referral_rewards enable row level security;
alter table notifications enable row level security;
alter table support_tickets enable row level security;
alter table kyc_profiles enable row level security;
alter table user_virtual_accounts enable row level security;
alter table admin_roles enable row level security;
alter table audit_logs enable row level security;

-- Catalogue tables are world-readable but only backend-writable (service role).
alter table networks enable row level security;
alter table products enable row level security;
alter table data_plans enable row level security;
alter table agent_levels enable row level security;
alter table app_settings enable row level security;
alter table referral_config enable row level security;
alter table commission_rules enable row level security;
alter table pricing_rules enable row level security;
alter table idempotency_records enable row level security;
alter table payment_webhook_events enable row level security;

-- Helper: is the current user an active administrator?
create or replace function is_platform_admin() returns boolean as $$
  select exists (
    select 1 from admin_roles
     where user_id = auth.uid() and is_active = true
  );
$$ language sql security definer set search_path = public;

-- ── profiles ────────────────────────────────────────────────────────────────
drop policy if exists profiles_select_own on profiles;
create policy profiles_select_own on profiles
  for select using (id = auth.uid() or is_platform_admin());

drop policy if exists profiles_update_own on profiles;
create policy profiles_update_own on profiles
  for update using (id = auth.uid())
  with check (
    id = auth.uid()
    -- A user can never change their own status / admin-relevant fields.
    and status = (select status from profiles where id = auth.uid())
    and referral_code = (select referral_code from profiles where id = auth.uid())
    and referred_by = (select referred_by from profiles where id = auth.uid())
  );

drop policy if exists profiles_insert_self on profiles;
create policy profiles_insert_self on profiles
  for insert with check (id = auth.uid());

-- ── wallets: read own; no client writes (ledger functions are security
--    definer owned by postgres and bypass RLS legitimately) ───────────────────
drop policy if exists wallets_select_own on wallets;
create policy wallets_select_own on wallets
  for select using (user_id = auth.uid() or is_platform_admin());

-- ── wallet_transactions ─────────────────────────────────────────────────────
drop policy if exists wallet_tx_select_own on wallet_transactions;
create policy wallet_tx_select_own on wallet_transactions
  for select using (user_id = auth.uid() or is_platform_admin());

-- ── pin_secrets: NO client access at all (backend only) ─────────────────────

-- ── vtu_transactions ────────────────────────────────────────────────────────
drop policy if exists vtu_tx_select_own on vtu_transactions;
create policy vtu_tx_select_own on vtu_transactions
  for select using (user_id = auth.uid() or is_platform_admin());
-- No insert/update policies: purchases are created exclusively by the backend.

-- ── payment_intents ─────────────────────────────────────────────────────────
drop policy if exists payment_intents_select_own on payment_intents;
create policy payment_intents_select_own on payment_intents
  for select using (user_id = auth.uid() or is_platform_admin());

-- ── withdrawal_requests: users may read + create their own ──────────────────
drop policy if exists withdrawals_select_own on withdrawal_requests;
create policy withdrawals_select_own on withdrawal_requests
  for select using (user_id = auth.uid() or is_platform_admin());

drop policy if exists withdrawals_insert_own on withdrawal_requests;
create policy withdrawals_insert_own on withdrawal_requests
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
  );

-- ── agent_profiles ──────────────────────────────────────────────────────────
drop policy if exists agent_profiles_select on agent_profiles;
create policy agent_profiles_select on agent_profiles
  for select using (
    user_id = auth.uid()
    or parent_agent_id in (select id from agent_profiles where user_id = auth.uid())
    or is_platform_admin()
  );

drop policy if exists agent_profiles_insert_own on agent_profiles;
create policy agent_profiles_insert_own on agent_profiles
  for insert with check (user_id = auth.uid() and status = 'pending');

-- ── commission_entries: read own ────────────────────────────────────────────
drop policy if exists commission_entries_select_own on commission_entries;
create policy commission_entries_select_own on commission_entries
  for select using (beneficiary_user_id = auth.uid() or is_platform_admin());

-- ── referrals & rewards ─────────────────────────────────────────────────────
drop policy if exists referrals_select on referrals;
create policy referrals_select on referrals
  for select using (referrer_user_id = auth.uid() or referred_user_id = auth.uid() or is_platform_admin());

drop policy if exists referral_rewards_select_own on referral_rewards;
create policy referral_rewards_select_own on referral_rewards
  for select using (referrer_user_id = auth.uid() or is_platform_admin());

-- ── notifications ───────────────────────────────────────────────────────────
drop policy if exists notifications_select_own on notifications;
create policy notifications_select_own on notifications
  for select using (user_id = auth.uid());

drop policy if exists notifications_update_own on notifications;
create policy notifications_update_own on notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── support_tickets ─────────────────────────────────────────────────────────
drop policy if exists tickets_select_own on support_tickets;
create policy tickets_select_own on support_tickets
  for select using (user_id = auth.uid() or assigned_to = auth.uid() or is_platform_admin());

drop policy if exists tickets_insert_own on support_tickets;
create policy tickets_insert_own on support_tickets
  for insert with check (user_id = auth.uid() and status = 'open');

-- ── kyc_profiles ────────────────────────────────────────────────────────────
drop policy if exists kyc_select_own on kyc_profiles;
create policy kyc_select_own on kyc_profiles
  for select using (user_id = auth.uid() or is_platform_admin());

-- ── user_virtual_accounts ───────────────────────────────────────────────────
drop policy if exists virtual_accounts_select_own on user_virtual_accounts;
create policy virtual_accounts_select_own on user_virtual_accounts
  for select using (user_id = auth.uid());

-- ── admin_roles: readable only by admins; writable only by backend ──────────
drop policy if exists admin_roles_select on admin_roles;
create policy admin_roles_select on admin_roles
  for select using (is_platform_admin());

-- ── audit_logs: admins read, nobody writes via client ───────────────────────
drop policy if exists audit_logs_select_admin on audit_logs;
create policy audit_logs_select_admin on audit_logs
  for select using (is_platform_admin());

-- ── ledger: admin read-only ─────────────────────────────────────────────────
drop policy if exists ledger_accounts_select_admin on ledger_accounts;
create policy ledger_accounts_select_admin on ledger_accounts
  for select using (is_platform_admin());

drop policy if exists ledger_entries_select_admin on ledger_entries;
create policy ledger_entries_select_admin on ledger_entries
  for select using (is_platform_admin());

-- ── catalogue: public read ──────────────────────────────────────────────────
drop policy if exists networks_read on networks;
create policy networks_read on networks for select using (true);
drop policy if exists products_read on products;
create policy products_read on products for select using (true);
drop policy if exists data_plans_read on data_plans;
create policy data_plans_read on data_plans for select using (true);
drop policy if exists agent_levels_read on agent_levels;
create policy agent_levels_read on agent_levels for select using (true);
drop policy if exists app_settings_read on app_settings;
create policy app_settings_read on app_settings for select using (true);
drop policy if exists referral_config_read on referral_config;
create policy referral_config_read on referral_config for select using (true);
drop policy if exists commission_rules_read on commission_rules;
create policy commission_rules_read on commission_rules for select using (true);
