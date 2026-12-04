# Security Model

This platform moves customer money. The following controls are implemented — treat any
deviation as a defect.

## Money integrity

- **Integer kobo only.** Balances and amounts are `BIGINT` kobo in PostgreSQL; JavaScript floats
  never touch stored amounts.
- **Immutable double-entry ledger.** Every wallet movement posts a balanced debit/credit pair.
  `post_ledger_entries` refuses unbalanced groups; the ledger is append-only.
- **Atomic, locked movements.** `wallet_debit` / `wallet_credit` run inside the caller's
  transaction with `SELECT … FOR UPDATE` on the wallet row — concurrent requests cannot
  double-spend or produce negative balances (`INSUFFICIENT_FUNDS` is raised).
- **Idempotency everywhere.** Purchases and deposits accept an `Idempotency-Key` (unique index
  on references); retried requests return the stored outcome instead of charging again.
  Paystack webhooks are deduplicated by event id, and deposit crediting uses a unique
  `DEP-<reference>` wallet movement.

## Transaction status (the critical rule)

A transaction reaches `successful` **only** through authoritative provider confirmation
(inline final status or the reconcile cron's `verifyTransaction`). It is never marked
successful because of elapsed time, the presence of a provider reference, or a frontend
screen. Failed transactions are refunded exactly once (unique refund reference + guarded
transition). The reconcile cron runs every 10 minutes via Vercel cron.

## Authentication & authorization

- Supabase Auth for identity (email/phone, bcrypt password handling, secure recovery).
- Transaction PINs are bcrypt-hashed in `pin_secrets`; verification allows **5 attempts**, then
  locks for **15 minutes**. PINs are never logged or stored in plaintext.
- Roles live in the **`admin_roles` table** and are checked server-side per request
  (`requireAdmin(module)` with a role→module permission map). Editing frontend user metadata
  grants nothing.
- Row Level Security protects every user-data table for direct client access; financial tables
  (`wallet_transactions`, `vtu_transactions`, `ledger_*`, `pin_secrets`) have **no client
  write policies at all** — only the backend (service role / direct connection) can write.

## Input & transport

- Every request body is validated with **zod**; all SQL is **parameterised** through `pg` —
  no string interpolation of user input.
- Rate limiting per identity/route (auth 10/min, purchases 12/min, reads 120/min). For
  multi-region deployments move the store to Redis/Upstash (single interface in
  `server/security/rate-limit.ts`).
- Security headers (`X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy)
  via `next.config.mjs`; `poweredByHeader` disabled.
- Paystack webhook signatures verified with HMAC-SHA512 over the raw body using
  timing-safe comparison.
- CORS: the API is same-origin for the web app; the mobile app is native (no CORS). Set
  `ALLOWED_ORIGINS` if additional browser origins are ever needed.

## Secrets

- Server-only: `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `PAYSTACK_SECRET_KEY`, VTU provider keys, `CRON_SECRET`. Never sent to the browser or the
  mobile binary.
- Publishable values only: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `EXPO_PUBLIC_*` equivalents.
- `.env` files are git-ignored; `.env.example` files document every variable with safe
  placeholders.
- The repo contains **no credentials** — the old hardcoded Supabase/Render fallbacks were
  removed from `src/lib/supabase.ts`, `src/lib/api.ts` and `eas.json`.

## No fabricated data

- No mock balances, transactions, or virtual accounts in production flows — the app shows
  `SETUP_REQUIRED` / empty states until real services are configured.
- Provider responses are stored verbatim for support; the sandbox adapter is clearly labelled
  and used only when `VTU_PROVIDER=sandbox`.

## Sensitive data minimisation

- No card data is stored (Paystack handles it end-to-end).
- KYC stores only the **last 4 digits** of identity numbers; full NIN/BVN values are never
  persisted.
- Audit logs record actions and truncated metadata, not PINs or passwords.

## Audit trail

`audit_logs` captures registration, purchases (create/success/failure/refund), wallet
adjustments, every admin action, withdrawal reviews and role changes, with actor, entity,
metadata, IP and user agent. Admin writes to financial rows always go through
`writeAudit` inside the same transaction.

## Reporting a vulnerability

Contact the repository owner privately. Do not open public issues for exploitable findings.
