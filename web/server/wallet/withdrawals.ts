import { query, queryOne } from '@/server/database/db';
import { debitWallet, InsufficientFundsError } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';
import { NextRequest } from 'next/server';

/**
 * Withdrawal requests. Money leaves the wallet only when an administrator
 * approves the payout; the request itself reserves nothing (balance is checked
 * at approval time) — but the requested amount must be available when created.
 */

export async function createWithdrawal(opts: {
  userId: string;
  amountKobo: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  note?: string;
  req?: NextRequest;
}): Promise<{ id: string } | { error: 'INSUFFICIENT_FUNDS' }> {
  const wallet = await queryOne<{ balance_kobo: string }>(
    `SELECT balance_kobo FROM wallets WHERE user_id = $1`,
    [opts.userId]
  );
  if (!wallet || Number(wallet.balance_kobo) < opts.amountKobo) {
    return { error: 'INSUFFICIENT_FUNDS' };
  }

  const res = await query<{ id: string }>(
    `INSERT INTO withdrawal_requests
       (user_id, amount_kobo, bank_name, account_number, account_name, note, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending')
     RETURNING id`,
    [opts.userId, opts.amountKobo, opts.bankName, opts.accountNumber, opts.accountName, opts.note ?? null]
  );

  await writeAudit({
    actorUserId: opts.userId,
    action: 'withdrawal.create',
    entityType: 'withdrawal_request',
    entityId: res.rows[0].id,
    metadata: { amountKobo: opts.amountKobo, bankName: opts.bankName },
    req: opts.req,
  });
  return { id: res.rows[0].id };
}

export async function listUserWithdrawals(userId: string, limit = 50) {
  const res = await query(
    `SELECT id, amount_kobo, bank_name, account_number, account_name, status,
            reviewed_by, reviewed_at, payout_reference, note, created_at
       FROM withdrawal_requests
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2`,
    [userId, limit]
  );
  return res.rows;
}

export { InsufficientFundsError, debitWallet, PlatformAccounts };
