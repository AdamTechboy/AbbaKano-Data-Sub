# TBC VTU — Nigerian VTU Platform by TECHBOYCOPY

A complete, secure VTU and bill-payment platform for Nigeria: **customer website**, **agent & reseller system**, **administrator dashboard** (Next.js + PostgreSQL) and the **existing Expo mobile app**, all served by one versioned REST API backed by **Supabase PostgreSQL**.

> **Branch:** `rebuild/fullstack-platform` — the Expo app at the repository root is untouched except for its data layer (now wired to the platform REST API). The new web platform lives in [`web/`](web/).

## What is here

| Piece | Location | Notes |
| --- | --- | --- |
| Mobile app (Expo Router, Android/iOS) | `src/`, `app.json`, `eas.json` | Existing app, data layer rewired to the new REST API |
| Customer website + agent portal + admin dashboard | `web/app/` | Next.js 14 App Router, TypeScript, Tailwind |
| REST API v1 (Node.js runtime) | `web/app/api/v1/` | Auth, wallet, VTU services, agents, commissions, referrals, admin |
| Server business logic | `web/server/` | Wallet/ledger, purchase orchestrator, provider adapters, security |
| PostgreSQL schema + RLS | `web/supabase/migrations/` | Applied to your Supabase project (see docs/SUPABASE_SETUP.md) |
| Tests | `web/tests/` | `npm test` (vitest) |
| Documentation | `docs/` | Setup, security, deployment, admin guide |

## Platform capabilities

- **Wallet with an immutable double-entry ledger** — balances stored as integer kobo, every movement posts balanced debit/credit entries, debits are atomic and row-locked, retries are idempotent.
- **VTU services** — airtime, data, electricity, cable TV and exam PINs through a **provider-adapter architecture** (sandbox simulator included; plug in a real aggregator with `VTU_PROVIDER`).
- **Financial integrity rules** — a pending transaction stays pending until the provider confirms; failed transactions are refunded exactly once; a reconcile cron resolves stuck transactions. The old client-side "elapsed time = success" mapping has been removed.
- **Agent & reseller system** — configurable hierarchy (Admin → Master Agent → Sub-Agent → Customer), per-level and per-product pricing rules, buyer + parent commissions with instant or approval-based settlement, commission reversal.
- **Referral system (separate from commissions)** — unique referral codes, configurable registration / first-transaction rewards, duplicate-proof settlement.
- **Administrator dashboard** — users, agents, catalogue & pricing, commissions, referrals, transactions with provider response inspection, payments & webhook log, withdrawals, settings, role-based access and audit logs.
- **Paystack deposits** — server-side initialization + verification, signed webhook, duplicate-event protection, idempotent wallet credit.

## Quick start (development)

```bash
# 1. Web platform
cd web
npm install
cp .env.example .env.local      # fill in your Supabase + Paystack values
npx supabase db push            # or paste the migrations into the SQL editor
npm run dev                     # http://localhost:3000

# 2. Mobile app (repository root)
npm install
cp .env.example .env.local      # point at the same Supabase project + web API
npm start                       # Expo
```

Full walkthrough: **[docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)** → **[docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md)** → **[docs/MOBILE_BUILD.md](docs/MOBILE_BUILD.md)**.

## Quality checks

```bash
cd web
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest unit tests (pricing, commissions, validation, provider contract)
npm run build       # production build
```

## Security notes

- Passwords and transaction PINs are handled by Supabase Auth and bcrypt (PIN attempts are limited and lock out).
- The service-role key, `DATABASE_URL`, Paystack secret key and VTU provider keys are **server-only** and never shipped to browser or mobile code.
- Roles live in the `admin_roles` database table — editing frontend user metadata grants nothing.
- Row Level Security protects every user-data table for direct client access.
- `.env` files are git-ignored; `.env.example` files document every variable.

See **[docs/SECURITY.md](docs/SECURITY.md)** for the full model.

## License

MIT — see [LICENSE](LICENSE).
