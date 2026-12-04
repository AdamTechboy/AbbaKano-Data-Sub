-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0001
-- Extensions and enumerations.
-- Apply with the Supabase SQL editor or `supabase db push` (see docs/SUPABASE_SETUP.md).
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- Account lifecycle
create type user_status as enum ('active', 'suspended', 'closed');

-- Wallet movement categories (mirror of server/wallet/wallet-service.ts)
create type wallet_movement_type as enum (
  'funding', 'purchase', 'refund', 'commission', 'referral_reward',
  'withdrawal', 'admin_credit', 'admin_debit'
);

create type wallet_direction as enum ('debit', 'credit');

-- VTU transaction lifecycle. A transaction may only become 'successful'
-- through authoritative provider confirmation (never by elapsed time).
create type vtu_status as enum ('pending', 'successful', 'failed');

create type service_type as enum ('airtime', 'data', 'electricity', 'cable_tv', 'education');

-- Agents
create type agent_status as enum ('pending', 'approved', 'suspended', 'rejected');

-- Commissions
create type commission_calc_type as enum ('fixed', 'percentage');
create type commission_applies_to as enum ('buyer_agent', 'parent_agent');
create type commission_settlement_mode as enum ('instant', 'manual_approval');
create type commission_status as enum ('pending', 'settled', 'reversed');

-- Referrals
create type reward_trigger as enum ('registration', 'first_transaction');
create type reward_status as enum ('pending', 'settled', 'reversed');

-- Payments
create type payment_status as enum ('initialized', 'pending', 'success', 'failed', 'abandoned');

-- Withdrawals
create type withdrawal_status as enum ('pending', 'approved', 'rejected', 'paid', 'cancelled');

-- KYC
create type kyc_status as enum ('none', 'pending', 'verified', 'rejected');

-- Administrators
create type admin_role_kind as enum ('super_admin', 'admin', 'support', 'finance');

-- Pricing
create type pricing_model_kind as enum ('retail', 'fixed_markup', 'percent_markup', 'fixed_price');
