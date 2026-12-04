# VTU Provider Setup

The platform must never be hard-wired to an undocumented aggregator. Providers plug in through
an adapter interface.

## Current state

**Sandbox adapter (`sandbox`)** — the default. It is a deterministic simulator:

- `VTU_PROVIDER=sandbox` (default when unset)
- `VTU_SANDBOX_MODE=success|failed|pending` controls behaviour for tests
  (refund path testing, reconciliation testing).

**No real purchases occur in sandbox mode.** The UI labels the provider and `/api/v1/health`
reports it.

## Adding a real aggregator

1. **Choose a licensed Nigerian VTU aggregator** and obtain its official API documentation and
   sandbox credentials. Do not implement against guesses — endpoints, response formats and
   status codes differ per provider.

2. **Implement the adapter** in `web/server/providers/<code>.ts`:

   ```ts
   import { VTUProvider } from '@/server/providers/types';

   export class YourAggregatorProvider implements VTUProvider {
     readonly code = 'your-aggregator';
     readonly displayName = 'Your Aggregator';
     readonly isSandbox = false;

     async purchaseAirtime(input) { /* call the OFFICIAL API */ }
     async purchaseData(input) { … }
     async purchaseElectricity(input) { … }
     async purchaseCableTv(input) { … }
     async purchaseEducation(input) { … }

     // Reconciliation: authoritative status lookup for a pending transaction.
     async verifyTransaction(reference, providerReference) { … }
   }
   ```

   Contract rules:
   - Return `'pending'` whenever the provider is not final. The orchestrator keeps the
     transaction pending and the cron reconciles it — never guess success.
   - Map the provider's raw response into `ProviderPurchaseResult` and keep the raw payload in
     `raw` (stored on the transaction for support).
   - All secrets come from environment variables — never hardcode keys.

3. **Register the adapter** in `web/server/providers/registry.ts`:

   ```ts
   registry.set('your-aggregator', new YourAggregatorProvider());
   ```

4. **Configure the environment** (Vercel → Settings → Environment Variables):

   ```env
   VTU_PROVIDER=your-aggregator
   VTU_PROVIDER_API_KEY=…        # your adapter reads this via server/config/env.ts
   VTU_PROVIDER_BASE_URL=…       # usually the provider's sandbox URL first
   ```

5. **Test in sandbox first.** Verify: successful purchase, failed purchase → automatic refund,
   pending purchase → reconcile cron resolution, and cost-price alignment with your aggregator
   (update the catalogue cost prices in Admin → Catalogue so margins are correct).

## Virtual account funding (bank transfers)

Direct bank-transfer funding requires a licensed virtual-account provider that issues dedicated
accounts per customer. The platform ships with the feature honestly disabled:

- `GET /api/v1/wallet/virtual-accounts` returns `available: false` and the UI shows an empty
  state with Paystack funding as the active option.
- To enable: implement a provider adapter that (a) issues dedicated accounts into the
  `user_virtual_accounts` table and (b) exposes a webhook that credits `payment_intents`
  through `creditDepositOnce()` in `web/server/payments/deposits.ts`, then set
  `app_settings.virtual_account_provider`.

**Do not fabricate account numbers.** The UI will never show one until a real provider returns
it.
