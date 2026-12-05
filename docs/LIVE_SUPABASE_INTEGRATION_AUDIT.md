# Live Supabase Integration Audit

Date: 2026-12-05
Application: TBC VTU
Repository: AdamTechboy/AbbaKano-Data-Sub
Working branch: integration/live-supabase-alignment
Vercel project: tbc-vtu-platform
Supabase project: azxemwunwklyciqjmjdd

## Scope and safety

This audit compares the application branch with the existing Supabase project before production schema or financial-flow changes. Preserve the current project, all existing data, and the Super Admin account. Do not reset the project, drop tables, or apply the repository's original migrations blindly.

No paid Supabase branch or other paid development resource is to be created. Paystack and a real VTU aggregator remain deferred. Development must use the sandbox provider only.

## Confirmed live database state

The live database has 12 public tables, all with RLS enabled:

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

Nine migrations are applied, ending with 0009_secure_wallet_operations. Relevant functions include private.is_admin(), private.handle_new_user(), public.apply_wallet_entry(), public.set_updated_at(), and public.prevent_wallet_transaction_mutation().

The existing Super Admin account is adamishaq168@gmail.com. Its admin_roles row has role = super_admin. The live admin_roles table does not have is_active.

Important live-schema contracts:

- wallets.balance is numeric NGN; there is no balance_kobo column.
- wallet_transactions uses entry_type, amount, balance_before, and balance_after; it does not use direction, movement_type, amount_kobo, balance_before_kobo, or balance_after_kobo.
- The live payment table is payment_transactions. The application expects payment_intents and payment_webhook_events.
- The live VTU table uses amount, fee, total_amount, service_type, recipient, reference, idempotency_key, provider_reference, request_payload, and response_payload. The application uses several different names and expects additional fields.
- The live wallet mutation function is public.apply_wallet_entry(p_user_id uuid, p_entry_type wallet_entry_type, p_amount numeric, p_reference text, p_description text, p_metadata jsonb), returning wallet_id, transaction_id, balance_before, and balance_after. It is SECURITY DEFINER. Its wallet_entry_type enum currently contains credit, debit, refund, commission, and adjustment. It is not interchangeable with the app's wallet_debit(...) or wallet_credit(...) calls.

These differences are functional blockers, not cosmetic naming differences. The application must be adapted to the live schema or a separately reviewed additive compatibility migration must be designed. No such compatibility migration has been applied.

## Application and deployment state

The repository contains a Next.js 14 web app under web/, customer authentication pages, an admin login and dashboard, API v1 route handlers, wallet/payment services, a sandbox VTU provider, and five Vitest test files.

The application backend currently uses direct PostgreSQL queries through DATABASE_URL and a server-only Supabase service-role client. The existing wallet service calls wallet_debit/wallet_credit and expects an integer-kobo ledger schema. The auth session loader also queries profiles through DATABASE_URL.

The admin protected layout was updated on integration/live-supabase-alignment to query admin_roles by user_id and role without the nonexistent is_active column. This fixes that specific schema mismatch in the page-level guard. It does not prove the admin APIs or database access layer work end to end.

A Vercel preview deployment for commit 01d2b4eb44ebae7678666378843bc909cd924a49 completed with READY status. The Next.js production build compiled, TypeScript validation passed, and 32 static pages were generated. The deployment is a preview only; it has not been promoted to production.

The build did not run Vitest. No GitHub Actions workflow run was associated with this commit. The five existing unit-test files have not yet been executed in this workflow.

## Environment and secrets

The preview has the public Supabase URL and publishable key configured. The application also requires server-only DATABASE_URL and SUPABASE_SERVICE_ROLE_KEY for its current backend architecture; these were not configured in the Vercel project at the time of this audit.

Never put DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY in browser code, NEXT_PUBLIC_* variables, source files, GitHub commits, or chat messages. If the implementation continues using direct PostgreSQL, DATABASE_URL must use a suitable Supabase connection string stored only as a Vercel server-side secret. If the app is refactored to use Supabase server-side clients/RPC, the service-role key must remain server-only and each privileged operation must have explicit authorization.

Paystack is not configured. The VTU provider remains sandbox. No live deposits or real VTU fulfilment should be enabled.

## Required integration decisions

1. Preserve the existing Supabase project, data, and Super Admin account.
2. Choose one backend access strategy deliberately: adapt the app's PostgreSQL layer to the exact live schema, or refactor it to server-side Supabase queries/RPC. Do not mix assumptions from the old schema.
3. Use public.apply_wallet_entry() for wallet balance changes only after verifying its exact signature, privileges, enum values, idempotency behavior, and error handling. Never mutate wallet balances directly from browser code.
4. Reconcile all profile, wallet, payment, VTU, agent, referral, commission, and audit queries with live columns.
5. Review every admin API route. Middleware excludes /api paths, so each route must enforce its own user/admin authorization.
6. Keep Paystack disabled until credentials are added securely and webhook processing is tested.
7. Keep VTU_PROVIDER=sandbox until a real aggregator, commercial terms, credentials, and sandbox are selected and reviewed.
8. Add and execute tests for registration, login, admin authorization, wallet credit/debit, insufficient funds, idempotency, provider success/failure/pending, refunds, and webhook replay.
9. Verify RLS, Supabase security findings, Vercel environment configuration, and production deployment settings before launch.

## Current launch blockers

- The app's SQL schema differs materially from the live Supabase schema.
- The app's direct PostgreSQL backend requires DATABASE_URL, which is not configured.
- Privileged API code requires SUPABASE_SERVICE_ROLE_KEY, which is not configured.
- Wallet code calls nonexistent wallet_debit/wallet_credit functions rather than the live apply_wallet_entry function.
- Payment code expects payment_intents and payment_webhook_events, which do not exist in the live schema.
- Wallet and VTU API queries use columns that do not exist in the live schema.
- Admin API routes need a complete authorization and schema review.
- Vitest has not yet been executed against this branch.
- Supabase Auth leaked-password protection is disabled; enable it before launch.
- Paystack and a production VTU aggregator are intentionally not configured.

This is an integration audit, not a claim that the platform is launch-ready.
