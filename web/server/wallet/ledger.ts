import { PoolClient } from 'pg';
import { query } from '@/server/database/db';

/**
 * Double-entry ledger helpers.
 *
 * Platform account codes (seeded in migrations):
 *  PLATFORM:PROVIDER_PAYABLE    — value owed to the VTU aggregator
 *  PLATFORM:COMMISSION_PAYABLE  — commission liability
 *  PLATFORM:REFERRAL_REWARDS    — referral reward liability
 *  PLATFORM:PAYSTACK_CLEARING   — deposits awaiting settlement
 *  PLATFORM:WITHDRAWAL_PAYABLE  — payouts awaiting settlement
 *  PLATFORM:ADJUSTMENTS         — administrative corrections
 *
 * Every user wallet also owns a mirror account `WALLET:<user_id>` so wallet
 * balances always reconcile against ledger postings.
 */

export const PlatformAccounts = {
  PROVIDER_PAYABLE: 'PLATFORM:PROVIDER_PAYABLE',
  COMMISSION_PAYABLE: 'PLATFORM:COMMISSION_PAYABLE',
  REFERRAL_REWARDS: 'PLATFORM:REFERRAL_REWARDS',
  PAYSTACK_CLEARING: 'PLATFORM:PAYSTACK_CLEARING',
  WITHDRAWAL_PAYABLE: 'PLATFORM:WITHDRAWAL_PAYABLE',
  ADJUSTMENTS: 'PLATFORM:ADJUSTMENTS',
} as const;

export function walletAccountCode(userId: string): string {
  return `WALLET:${userId}`;
}

/** Counter-accounts that wallet_debit/wallet_credit SQL functions accept. */
export const AllowedCounterAccounts = new Set<string>(Object.values(PlatformAccounts));

export interface LedgerLine {
  accountCode: string;
  direction: 'debit' | 'credit';
  amountKobo: number;
}

/**
 * Posts an explicitly balanced set of ledger lines for one entry group.
 * Used for flows that are not a single wallet debit/credit (rare — the SQL
 * functions already post balanced pairs for those).
 */
export async function postLedgerEntries(
  client: PoolClient,
  entryGroup: string,
  lines: LedgerLine[]
): Promise<void> {
  if (lines.length < 2) throw new Error('Ledger entries must contain at least two lines');
  const debits = lines.filter((l) => l.direction === 'debit').reduce((a, l) => a + l.amountKobo, 0);
  const credits = lines.filter((l) => l.direction === 'credit').reduce((a, l) => a + l.amountKobo, 0);
  if (debits !== credits || debits <= 0) {
    throw new Error(`Unbalanced ledger group ${entryGroup}: debits=${debits} credits=${credits}`);
  }
  for (const line of lines) {
    await client.query(
      `INSERT INTO ledger_entries (entry_group, account_code, direction, amount_kobo)
       VALUES ($1, $2, $3, $4)`,
      [entryGroup, line.accountCode, line.direction, line.amountKobo]
    );
  }
}

export async function ensureLedgerAccount(accountCode: string, name: string, ownerUserId?: string): Promise<void> {
  await query(
    `INSERT INTO ledger_accounts (account_code, name, owner_user_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (account_code) DO NOTHING`,
    [accountCode, name, ownerUserId ?? null]
  );
}
