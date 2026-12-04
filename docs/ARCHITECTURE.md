# Architecture

## System overview

```
┌─────────────────┐     ┌──────────────────────────┐
│  Expo mobile app    │     │  Next.js web platform (web/) │
│  (repo root)        │     │  ├ Customer site             │
│  src/…              │     │  ├ Agent portal              │
└─────────┬───────────┘     │  └ Admin dashboard           │
          │                 └──────────────┬───────────────┘
          │  HTTPS + Bearer JWT            │  cookies (same origin)
          ▼                                ▼
   ┌──────────────────────────────────────────┐
   │        REST API v1  (web/app/api/v1/)        │
   │  Node.js runtime · validation · RBAC · rate  │
   │  limiting · idempotency · audit logging      │
   └───────┬──────────────────────┬───────────┘
           ▼                          ▼
   ┌───────────────┐         ┌────────────────┐
   │  Server logic │         │  Provider adapters │
   │  web/server/  │         │  sandbox / real    │
   └───────┬───────┘         └─────────┬──────────┘
           ▼                           ▼
   ┌──────────────────────────────────────────┐
   │        Supabase PostgreSQL (source of truth) │
   │  migrations · RLS · ledger functions         │
   └──────────────────────────────────────────┘
```

## Layers

### 1. Presentation
- **Mobile** — the existing Expo Router app. Its UI/screens are preserved; only the data layer changed (`src/lib/api.ts` + contexts now call the REST API with the Supabase session token).
- **Web** — Next.js App Router with route groups: `(auth)` for public auth pages, `(portal)` for the signed-in customer area, `admin/(protected)` for the administrator dashboard. The admin layout enforces the role server-side on every request.

### 2. API (`web/app/api/v1/`)
Every route:
- authenticates via **cookie session (web)** or **`Authorization: Bearer <access_token>` (mobile)**,
- validates input with **zod** schemas (`server/validation/schemas.ts`),
- applies **role checks** (`requireUser` / `requireAdmin(module)` — roles read from `admin_roles`),
- applies **rate limiting** (`server/security/rate-limit.ts`),
- returns the **consistent envelope** `{ success, data | error: { code, message } }`,
- never leaks stack traces or SQL details.

### 3. Business logic (`web/server/`)
| Module | Responsibility |
| --- | --- |
| `database/db.ts` | pg Pool (transaction pooler), parameterised queries, `withTransaction` |
| `wallet/wallet-service.ts` | The ONLY path balances change — calls PostgreSQL `wallet_debit` / `wallet_credit` |
| `wallet/ledger.ts` | Double-entry accounts and balance assertions |
| `services/purchase.ts` | Purchase orchestrator (see below) |
| `services/pricing.ts` | Backend price resolution from `pricing_rules` |
| `commissions/engine.ts` | Commission eligibility + settlement |
| `referrals/engine.ts` | Registration / first-transaction referral rewards |
| `agents/service.ts` | Agent applications, hierarchy, dashboard stats |
| `payments/paystack.ts` | Initialize, verify, webhook signature verification |
| `payments/deposits.ts` | Idempotent deposit crediting |
| `providers/*` | VTU provider adapter interface + sandbox implementation |
| `security/*` | PIN hashing/lockout, rate limiting, idempotency, audit trail |

### 4. Database
Migrations in `web/supabase/migrations/` define the schema, indexes, RLS policies and the SQL functions that make money movement safe:

- `wallet_debit(user, amount, reference, type, counter_account, …)` — locks the wallet row (`SELECT … FOR UPDATE`), refuses negative balances, writes the wallet transaction row, posts a **balanced** ledger pair. Raises `INSUFFICIENT_FUNDS` on shortfall.
- `wallet_credit(...)` — same guarantees for credits; movement types and counter accounts are whitelisted.
- `post_ledger_entries(group, lines)` — refuses unbalanced groups.
- `handle_new_user` trigger — creates `profiles` + `wallets` + ledger account for every new auth user and issues a unique referral code.

## Purchase flow (financial integrity)

```
1. validate body (zod) + authenticate + rate limit
2. verify transaction PIN (bcrypt, attempt lockout)
3. load catalog item; resolve price SERVER-SIDE (pricing_rules)
4. idempotency claim (unique key per request)
5. ONE transaction:
     INSERT vtu_transactions (status='pending')
     wallet_debit(amount)      ← row-locked, balanced ledger entries
6. call provider adapter (OUTSIDE the DB transaction)
7. apply the authoritative provider result:
     successful → mark successful, run commission + referral engines
     failed     → mark failed + refund EXACTLY ONCE (unique refund reference)
     pending    → KEEP pending; the reconcile cron asks the provider later
8. audit-log everything
```

**Never** is a transaction marked successful because time passed, a reference exists, or a screen says so.

## Commission vs referral (deliberately separate)

- **Commissions** come from `commission_rules`, apply to agents (buyer and/or parent), and settle instantly or after admin approval into `commission_entries`. Duplicate protection is a unique index on `(vtu_transaction_id, beneficiary_user_id, rule_id)`.
- **Referral rewards** come from `referral_config`, apply to any user who referred someone, and are capped at one reward per trigger per referral (`unique (referral_id, trigger_event)`), recording the exact triggering transaction.

## Deployment

- Web + API: Vercel project with **Root Directory = `web`** (Next.js). Cron: `vercel.json` schedules `/api/v1/cron/reconcile` every 10 minutes.
- Database: Supabase Postgres (transaction pooler for serverless; see docs/SUPABASE_SETUP.md).
- Mobile: EAS Build (Android/iOS), pointed at the same API with `EXPO_PUBLIC_API_URL`.
