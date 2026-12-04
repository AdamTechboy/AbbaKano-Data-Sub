import { PoolClient } from 'pg';
import { query, queryOne, withTransaction, toInt } from '@/server/database/db';
import { walletAccountCode } from '@/server/wallet/ledger';
import { randomBytes } from 'crypto';

/**
 * Wallet service — the ONLY place balances change.
 *
 * All movements go through the PostgreSQL functions wallet_debit /
 * wallet_credit which:
 *   1. lock the wallet row (SELECT … FOR UPDATE),
 *   2. refuse debits that would make the balance negative,
 *   3. write a wallet_transactions row with before/after balances,
 *   4. post a balanced debit+credit pair to the ledger.
 * Idempotency comes from the unique reference column.
 */

export type WalletMovementType =
  | 'funding'
  | 'purchase'
  | 'refund'
  | 'commission'
  | 'referral_reward'
  | 'withdrawal'
  | 'admin_credit'
  | 'admin_debit';

export class InsufficientFundsError extends Error {
  constructor() {
    super('Insufficient wallet balance');
    this.name = 'InsufficientFundsError';
  }
}

export class DuplicateWalletReferenceError extends Error {
  constructor() {
    super('A movement with this reference already exists');
    this.name = 'DuplicateWalletReferenceError';
  }
}

export function newReference(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(5).toString('hex').toUpperCase()}`;
}

export async function getWallet(userId: string) {
  return queryOne<{ id: string; user_id: string; balance_kobo: string }>(
    `SELECT id, user_id, balance_kobo FROM wallets WHERE user_id = $1`,
    [userId]
  );
}

interface MovementResult {
  balanceAfter: number;
  walletTransactionId: string;
}

async function runMovement(
  fn: 'wallet_debit' | 'wallet_credit',
  userId: string,
  amountKobo: number,
  reference: string,
  movementType: WalletMovementType,
  counterAccount: string,
  description: string,
  metadata?: Record<string, unknown>,
  client?: PoolClient
): Promise<MovementResult> {
  const exec = client ?? (undefined as unknown as PoolClient);
  const sql = `SELECT balance_after, wallet_transaction_id FROM ${fn}($1, $2, $3, $4, $5, $6, $7, $8)`;
  const params = [userId, amountKobo, reference, movementType, counterAccount, description, metadata ? JSON.stringify(metadata) : null, entryGroupFor(reference)];

  const run = async (c: PoolClient) => {
    const res = await c.query<{ balance_after: string; wallet_transaction_id: string }>(sql, params);
    const row = res.rows[0];
    if (!row) throw new Error(`${fn} returned no row`);
    return { balanceAfter: toInt(row.balance_after), walletTransactionId: row.wallet_transaction_id };
  };

  if (exec) return run(exec);
  return withTransaction(run);
}

function entryGroupFor(reference: string): string {
  // Stable entry group so a wallet movement always maps to one ledger group.
  return `WG-${reference}`;
}

export async function debitWallet(opts: {
  userId: string;
  amountKobo: number;
  reference: string;
  counterAccount: string;
  description: string;
  metadata?: Record<string, unknown>;
  client?: PoolClient;
}): Promise<MovementResult> {
  try {
    return await runMovement('wallet_debit', opts.userId, opts.amountKobo, opts.reference, 'purchase', opts.counterAccount, opts.description, opts.metadata, opts.client);
  } catch (err) {
    throw mapWalletError(err);
  }
}

export async function creditWallet(opts: {
  userId: string;
  amountKobo: number;
  reference: string;
  movementType: Exclude<WalletMovementType, 'purchase'>;
  counterAccount: string;
  description: string;
  metadata?: Record<string, unknown>;
  client?: PoolClient;
}): Promise<MovementResult> {
  try {
    return await runMovement('wallet_credit', opts.userId, opts.amountKobo, opts.reference, opts.movementType, opts.counterAccount, opts.description, opts.metadata, opts.client);
  } catch (err) {
    throw mapWalletError(err);
  }
}

function mapWalletError(err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('INSUFFICIENT_FUNDS')) return new InsufficientFundsError();
  if (message.includes('DUPLICATE_REFERENCE')) return new DuplicateWalletReferenceError();
  if (err instanceof Error) return err;
  return new Error(message);
}

export function walletAccount(userId: string): string {
  return walletAccountCode(userId);
}

export async function getRecentTransactions(userId: string, limit = 50, offset = 0) {
  const result = await query(
    `SELECT id, direction, movement_type, amount_kobo, balance_before_kobo, balance_after_kobo,
            reference, description, status, metadata, created_at
       FROM wallet_transactions
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return result.rows;
}
