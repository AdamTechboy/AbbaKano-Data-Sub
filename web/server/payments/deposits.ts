import { query, queryOne, withTransaction } from '@/server/database/db';
import { creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';
import { findPaymentIntent, verifyPayment } from '@/server/payments/paystack';
import { toInt } from '@/server/database/db';

/**
 * Wallet credit for a confirmed Paystack deposit.
 *
 * Idempotent by construction:
 *  - payment_intents.status transitions initialized→success exactly once,
 *  - the wallet credit reference `DEP-<intentRef>` is UNIQUE in
 *    wallet_transactions, so a replayed webhook/verify cannot double-credit.
 */

export async function creditDepositOnce(reference: string, opts?: { feesKobo?: number }): Promise<{ credited: boolean; amountKobo: number; userId: string }> {
  return withTransaction(async (client) => {
    // Lock the intent row so concurrent webhook + verify cannot race.
    const intentRes = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string; reference: string }>(
      `SELECT id, user_id, amount_kobo, status, reference
         FROM payment_intents
        WHERE reference = $1
        FOR UPDATE`,
      [reference]
    );
    const intent = intentRes.rows[0];
    if (!intent) return { credited: false, amountKobo: 0, userId: '' };

    if (intent.status === 'success') {
      return { credited: false, amountKobo: toInt(intent.amount_kobo), userId: intent.user_id };
    }
    if (intent.status !== 'initialized' && intent.status !== 'pending') {
      // failed/abandoned intents are not credited silently
      return { credited: false, amountKobo: 0, userId: intent.user_id };
    }

    await client.query(
      `UPDATE payment_intents
          SET status = 'success', credited_at = now(), fees_kobo = $2, updated_at = now()
        WHERE id = $1`,
      [intent.id, opts?.feesKobo ?? 0]
    );

    await creditWallet({
      userId: intent.user_id,
      amountKobo: toInt(intent.amount_kobo),
      reference: `DEP-${intent.reference}`,
      movementType: 'funding',
      counterAccount: PlatformAccounts.PAYSTACK_CLEARING,
      description: `Wallet funding via Paystack (${intent.reference})`,
      metadata: { paymentIntentId: intent.id, provider: 'paystack' },
      client,
    });

    await writeAudit({
      actorUserId: intent.user_id,
      action: 'wallet.credit',
      entityType: 'payment_intent',
      entityId: intent.id,
      metadata: { amountKobo: toInt(intent.amount_kobo), provider: 'paystack' },
      client,
    });

    return { credited: true, amountKobo: toInt(intent.amount_kobo), userId: intent.user_id };
  });
}

/** Marks an intent as failed when the provider authoritatively reports failure. */
export async function markDepositFailed(reference: string, reason: string): Promise<void> {
  await query(
    `UPDATE payment_intents
        SET status = 'failed', status_reason = $2, updated_at = now()
      WHERE reference = $1 AND status IN ('initialized', 'pending')`,
    [reference, reason.slice(0, 300)]
  );
}

export { findPaymentIntent, verifyPayment };
