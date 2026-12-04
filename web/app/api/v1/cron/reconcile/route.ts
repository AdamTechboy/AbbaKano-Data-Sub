import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/server/config/env';
import { query, queryOne, withTransaction, toInt } from '@/server/database/db';
import { getVtuProvider } from '@/server/providers/registry';
import { creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { processCommissionsForTransaction } from '@/server/commissions/engine';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET|POST /api/v1/cron/reconcile — protected by Authorization: Bearer CRON_SECRET.
 *
 * Resolves transactions that remain pending: asks the provider adapter for the
 * authoritative status of each and applies it. A pending transaction becomes
 * successful ONLY when the provider confirms it; it becomes failed + refunded
 * only when the provider reports failure. Nothing is decided by elapsed time.
 */
async function authorize(req: NextRequest): Promise<boolean> {
  const header = req.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const secret = env.cronSecret;
  if (!secret) return false;
  if (token.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

async function reconcile(): Promise<{ checked: number; completed: number; refunded: number; stillPending: number }> {
  const provider = getVtuProvider();
  const pending = await query(
    `SELECT id, reference, provider_reference, transaction_type, amount_kobo, user_id
       FROM vtu_transactions
      WHERE status = 'pending' AND created_at < now() - interval '2 minutes'
      ORDER BY created_at ASC
      LIMIT 50`
  );

  let completed = 0;
  let refunded = 0;
  let stillPending = 0;

  for (const tx of pending.rows) {
    try {
      const result = await provider.verifyTransaction(tx.reference, tx.provider_reference ?? undefined);

      if (result.status === 'successful') {
        await withTransaction(async (client) => {
          const updateRes = await client.query(
            `UPDATE vtu_transactions
                SET status = 'successful', provider_code = $2, provider_reference = COALESCE($3, provider_reference),
                    provider_response = COALESCE($4, provider_response), completed_at = now(), updated_at = now()
              WHERE id = $1 AND status = 'pending'
              RETURNING id`,
            [tx.id, provider.code, result.providerReference ?? null, JSON.stringify(result.raw ?? {})]
          );
          if (!updateRes.rows[0]) return;
          const fresh = await client.query(
            `SELECT id, reference, user_id, transaction_type, product_id, amount_kobo FROM vtu_transactions WHERE id = $1`,
            [tx.id]
          );
          await processCommissionsForTransaction(client, fresh.rows[0]);
        });
        completed += 1;
        await writeAudit({
          action: 'purchase.reconciled',
          entityType: 'vtu_transaction',
          entityId: tx.id,
          metadata: { outcome: 'successful' },
        });
      } else if (result.status === 'failed') {
        await withTransaction(async (client) => {
          const updateRes = await client.query(
            `UPDATE vtu_transactions
                SET status = 'failed', status_reason = $2, failed_at = now(), updated_at = now()
              WHERE id = $1 AND status = 'pending'
              RETURNING id`,
            [tx.id, (result.message || 'provider reported failure').slice(0, 300)]
          );
          if (!updateRes.rows[0]) return;
          await creditWallet({
            userId: tx.user_id,
            amountKobo: toInt(tx.amount_kobo),
            reference: `REFUND-${tx.reference}`,
            movementType: 'refund',
            counterAccount: PlatformAccounts.PROVIDER_PAYABLE,
            description: `Refund for failed transaction ${tx.reference}`,
            metadata: { vtuTransactionId: tx.id, reconciled: true },
            client,
          });
          await client.query(
            `UPDATE vtu_transactions SET refunded_at = now(), refund_reference = $2 WHERE id = $1`,
            [tx.id, `REFUND-${tx.reference}`]
          );
        });
        refunded += 1;
        await writeAudit({
          action: 'purchase.reconciled',
          entityType: 'vtu_transaction',
          entityId: tx.id,
          metadata: { outcome: 'failed_refunded' },
        });
      } else {
        stillPending += 1;
      }
    } catch (err) {
      console.error(`[reconcile] ${tx.reference} check failed:`, err instanceof Error ? err.message : err);
      stillPending += 1;
    }
  }

  return { checked: pending.rows.length, completed, refunded, stillPending };
}

export async function GET(req: NextRequest) {
  if (!(await authorize(req))) {
    return NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: 'Unauthorized' } }, { status: 401 });
  }
  const summary = await reconcile();
  return NextResponse.json({ success: true, data: summary });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
