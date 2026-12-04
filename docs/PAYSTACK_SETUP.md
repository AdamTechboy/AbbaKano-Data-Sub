# Paystack Setup

Paystack handles wallet funding (deposits). All Paystack communication happens **server-side**.

## 1. Get your keys

1. Create/verify your account at <https://paystack.com> (business verification required for live
   mode).
2. Dashboard → **Settings → API Keys & Webhooks**:
   - **Secret key** (`sk_test_…` / `sk_live_…`) → `PAYSTACK_SECRET_KEY` (SERVER-ONLY)
   - **Public key** (`pk_…`) → optional, for future inline checkout

Start with **test mode**. Switch the variable to the live key after verification.

## 2. Add the secret to the backend

Vercel → Project → Settings → Environment Variables → add `PAYSTACK_SECRET_KEY` (Production +
Preview). Redeploy.

Without the variable the wallet-funding endpoint responds
`503 SETUP_REQUIRED` with a clear message — it never pretends to work.

## 3. Configure the webhook

Dashboard → Settings → API Keys & Webhooks → **Webhook URL**:

```
https://<your-domain>/api/v1/webhooks/paystack
```

The handler (`web/app/api/v1/webhooks/paystack/route.ts`):

1. verifies the `x-paystack-signature` HMAC-SHA512 header against the **raw** body,
2. deduplicates events via `payment_webhook_events (provider, event_id)`,
3. credits the wallet **idempotently** — the movement reference `DEP-<intent reference>` is
   unique in `wallet_transactions`, so a replayed webhook cannot double-credit,
4. never trusts webhook amounts — the credited amount is the one recorded when the deposit was
   initialized.

## 4. Verify the flow

1. On the website: Wallet → Fund with Paystack (test card `4084 0840 8408 4081`, any future
   expiry, CVV `408`, PIN `0000`, OTP `123456`).
2. Return to the wallet page — the callback triggers server-side verification
   (`POST /api/v1/wallet/fund/verify`) and the balance updates.
3. Cross-check Admin → Payments: the deposit intent shows `success` with fees, and the webhook
   event appears in the deduplicated event log.
4. Duplicate-delivery test: replaying a webhook yields the same balance (no double credit).

## 5. Fees and reconciliation

- Paystack fees are stored on the deposit (`fees_kobo`) for reporting; the customer is credited
  the full initialized amount.
- Pending/abandoned charges are marked accordingly; only `charge.success` (verified) credits the
  wallet.
