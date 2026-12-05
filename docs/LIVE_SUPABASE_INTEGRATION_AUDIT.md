# Live Supabase Integration Audit

Date: 2026-12-05
Application: TBC VTU
Repository: AdamTechboy/AbbaKano-Data-Sub
Working branch: integration/live-supabase-alignment
Vercel project: tbc-vtu-platform
Supabase project: azxemwunwklyciqjmjdd

## Scope and safety

This audit compares the existing application branch with the live Supabase project before any production schema or financial-flow changes. The existing Supabase project and its Super Admin account must be preserved. Do not reset the project, drop existing tables, or apply the repository's original migrations blindly.

Paystack credentials and the choice of a real VTU aggregator are intentionally deferred. Development and verification must use the sandbox VTU provider only.

## Confirmed live state

The live database currently has 12 public tables, all with RLS enabled:

- profiles
- wallets
- wallet_transactions
- products
- data_plans
- payment_transactions
- vtu_transactions
- admin_roles
- agent_profiles
- commission_entries
- referrals
- audit_logs

The database has nine applied migrations ending in 0009_secure_wallet_operations. Existing public/private database functions include handle_new_user, is_admin, set_updated_at, prevent_wallet_transaction_mutation, and apply_wallet_entry.

The existing Super Admin account is adamishaq168@gmail.com. Its admin_roles row uses role = super_admin. The live admin_roles schema does not contain the is_active column.

The live wallet schema uses wallets.balance (numeric NGN), not wallets.balance_kobo. wallet_transactions uses entry_type, amount, balance_before and balance_after, not the direction/movement_type/amount_kobo columns expected by the current application code.

The live payment table is payment_transactions. The current application code expects payment_intents and payment_webhook_events.

The live VTU transaction table uses amount, fee, total_amount, service_type and status fields. The current application code expects amount_kobo, transaction_type, status_reason, provider_request/provider_response and related fields.

The current live schema is therefore not interchangeable with the repository migration schema.

## Application code already present

The repository contains a Next.js 14 web app under web/, customer authentication pages, an admin login and protected dashboard area, API v1 route handlers, wallet and payment services, a sandbox provider adapter, and Vitest unit tests.

The application backend currently uses direct PostgreSQL access through DATABASE_URL and a server-only Supabase service-role client. Its wallet service expects wallet_debit and wallet_credit SQL functions and the integer-kobo ledger schema.

## Deployment configuration

The Vercel project is connected to this repository with web/ as its application root. Supabase URL and publishable key have been added to the preview environment for the existing rebuild/fullstack-platform branch only. No production environment variables were added.

The Vercel project currently has no configured DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY in its environment variables. Server-side database operations and privileged API routes cannot be considered connected until those server-only values are securely configured.

Never put DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY in client code, NEXT_PUBLIC_* variables, source files, GitHub commits, or chat messages.

## Required integration decisions

1. Preserve the current Supabase project and existing Super Admin account.
2. Reconcile the application's SQL/data access layer with the live schema before enabling customer purchases or wallet mutations.
3. Prefer additive, reviewed migrations and compatibility functions. Do not run the repository's original 0001-0008 migrations against the live project without a complete schema diff and explicit review.
4. Fix the admin route guard to match the live admin_roles schema; do not assume is_active exists.
5. Keep Paystack disabled until the owner supplies credentials through a secure provider dashboard/secret manager workflow. No live payment calls.
6. Keep VTU_PROVIDER=sandbox until a real aggregator is selected and its contract, credentials, and test environment are reviewed.
7. Add integration tests for registration, login, admin authorization, wallet credit/debit, insufficient funds, idempotency, provider success/failure/pending, refunds, and webhook replay before any production promotion.
8. Verify RLS, Supabase security findings, Vercel environment configuration, and production deployment settings before launch.

## Current launch blockers

- Application SQL schema and live Supabase schema differ materially.
- Server-only Vercel environment variables are not configured.
- The current admin layout filters admin_roles by is_active, a column absent from the live schema.
- Paystack is not configured by design.
- No real VTU aggregator is selected by design.
- The existing unit tests are not a substitute for end-to-end tests against an isolated test environment.

This file is an integration audit, not a claim that the platform is launch-ready.
