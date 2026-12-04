# Testing & Verification

## What runs automatically

```bash
cd web
npm run typecheck   # TypeScript strict check across the platform
npm run lint        # ESLint (next/core-web-vitals)
npm test            # vitest unit tests
npm run build       # Next.js production build (validates all route handlers)
```

Current status at the time of the rebuild: **typecheck ✓ · lint ✓ (0 warnings) · 33 tests ✓ ·
production build ✓**.

## Unit test coverage (`web/tests/`)

| Suite | What it protects |
| --- | --- |
| `format.test.ts` | Naira formatting from integer kobo (no float drift) |
| `pricing.test.ts` | Pricing-rule precedence (user > level+product > level > product > retail) and markup math |
| `commission.test.ts` | Commission eligibility (approved agents only, level/service scoping, parent requirement) and calculation (percentage/fixed, no negatives) |
| `validation.test.ts` | Nigerian phone normalisation, purchase/withdrawal/funding schema limits |
| `provider.test.ts` | **The status contract** — pending never becomes successful without provider confirmation; sandbox modes for success/failure/pending |

## Financial-flow verification (requires a configured database)

Run against a **test Supabase project** with the sandbox provider
(`VTU_PROVIDER=sandbox`, `VTU_SANDBOX_MODE=…`):

1. **Registration** — creates profile + wallet + referral code; duplicate phone/email rejected.
2. **Login** — email, phone, phone-alias fallback all work; wrong password rate-limited.
3. **Wallet funding** — Paystack test card credits the wallet exactly once; webhook replay does
   not double-credit.
4. **Purchase (success mode)** — debits wallet, posts balanced ledger entries, marks successful,
   creates commissions for agents, pays first-transaction referral reward once.
5. **Purchase (failed mode)** — marks failed and refunds exactly once; second refund attempt is
   rejected.
6. **Purchase (pending mode)** — stays pending; `/api/v1/cron/reconcile` (with
   `Authorization: Bearer $CRON_SECRET`) resolves it from the provider; commissions run only
   after success.
7. **Idempotency** — replaying a purchase request with the same `Idempotency-Key` returns the
   stored outcome without a second debit.
8. **Concurrency** — parallel purchase attempts cannot overdraw the wallet
   (`INSUFFICIENT_FUNDS` for the losers, balance exactly consistent afterwards).
9. **Roles** — a customer token cannot reach `/api/v1/admin/*`; support cannot settle
   commissions; only super_admin can manage admins.
10. **Audit** — every tested admin action appears in `/api/v1/admin/audit-logs`.

## Mobile verification

```bash
npm install
npx tsc --noEmit
npm run lint
npm start   # exercise auth, wallet, purchases against a dev backend
```

## Rules of engagement

- Use provider **sandbox** environments only.
- **Never** perform a real paid VTU purchase or use real customer money during testing without
  the owner's explicit authorisation.
- Test data lives in isolated test projects; the production database is never a test target.
