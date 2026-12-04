import { NextRequest } from 'next/server';
import { ok } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { queryOne } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/wallet/virtual-accounts
 *
 * Virtual account funding requires a dedicated virtual-account provider
 * (e.g. a licensed VAS with dedicated account issuance). No provider is
 * configured by default, so this endpoint reports `available: false` with
 * setup instructions instead of showing fabricated account numbers.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const providerConfigured = await queryOne<{ value: unknown }>(
    `SELECT value FROM app_settings WHERE key = 'virtual_account_provider'`
  );

  if (!providerConfigured?.value) {
    return ok({
      available: false,
      accounts: [],
      message:
        'Direct bank-transfer funding (virtual accounts) is not enabled yet. Wallet funding via Paystack is available. To enable virtual accounts, configure a provider adapter — see docs/VTU_PROVIDER_SETUP.md.',
    });
  }

  // When a real provider adapter is configured, its account records live in
  // user_virtual_accounts (provider-managed). Read-through for the client:
  const account = await queryOne<{ bank_name: string; account_number: string; account_name: string; provider: string }>(
    `SELECT bank_name, account_number, account_name, provider
       FROM user_virtual_accounts
      WHERE user_id = $1 AND status = 'active'
      ORDER BY created_at DESC LIMIT 1`,
    [auth.subject.id]
  );

  return ok({
    available: Boolean(account),
    accounts: account
      ? [{ bankName: account.bank_name, accountNumber: account.account_number, accountName: account.account_name, provider: account.provider }]
      : [],
    message: account ? undefined : 'No dedicated account has been issued yet. Contact support.',
  });
}
