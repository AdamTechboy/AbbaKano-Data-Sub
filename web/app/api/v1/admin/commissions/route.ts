import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { withTransaction, toInt } from '@/server/database/db';
import { creditWallet, debitWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * Commission management.
 * GET   — rules + entries (filter by status).
 * POST  — create/update a rule (body.rule) or settle/reverse an entry (body.action).
 *
 * Settlement: pending entry → wallet credit, entry marked settled.
 * Reversal:   settled entry → compensating wallet debit (entry marked reversed);
 *             reversal of an already-reversed entry is rejected.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'commissions');
  if (isResponse(auth)) return auth.response;

  const status = req.nextUrl.searchParams.get('status');
  const conditions = status && ['pending', 'settled', 'reversed'].includes(status) ? 'WHERE ce.status = $1' : '';
  const values = status && ['pending', 'settled', 'reversed'].includes(status) ? [status] : [];

  const rules = await query(
    `SELECT cr.*, al.name AS level_name, p.name AS product_name
       FROM commission_rules cr
       LEFT JOIN agent_levels al ON al.id = cr.agent_level_id
       LEFT JOIN products p ON p.id = cr.product_id
      ORDER BY cr.created_at DESC LIMIT 100`
  );
  const entries = await query(
    `SELECT ce.*, cr.name AS rule_name, p.full_name AS beneficiary_name, p.phone AS beneficiary_phone,
            t.reference AS transaction_reference, t.transaction_type
       FROM commission_entries ce
       JOIN commission_rules cr ON cr.id = ce.rule_id
       JOIN profiles p ON p.id = ce.beneficiary_user_id
       JOIN vtu_transactions t ON t.id = ce.vtu_transaction_id
      ${conditions}
      ORDER BY ce.created_at DESC LIMIT 200`,
    values
  );
  const levels = await query(`SELECT id, code, name FROM agent_levels WHERE is_active = true ORDER BY rank`);
  const products = await query(`SELECT id, sku, name, service_type FROM products ORDER BY name LIMIT 200`);

  return ok({ rules: rules.rows, entries: entries.rows, levels: levels.rows, products: products.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'commissions');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return fail('VALIDATION_ERROR', 'Request body must be JSON.', 422);

  if (body.action === 'settle' || body.action === 'reverse') {
    return handleEntryAction(req, auth, body);
  }

  // Rule create/update
  const action = body.action || 'create';
  if (action === 'create') {
    const calcType = String(body.calcType || '');
    if (!['fixed', 'percentage'].includes(calcType)) {
      return fail('VALIDATION_ERROR', 'calcType must be fixed or percentage.', 422);
    }
    const appliesTo = String(body.appliesTo || '');
    if (!['buyer_agent', 'parent_agent'].includes(appliesTo)) {
      return fail('VALIDATION_ERROR', 'appliesTo must be buyer_agent or parent_agent.', 422);
    }
    const res = await query(
      `INSERT INTO commission_rules
         (name, applies_to, calc_type, value, settlement_mode, product_id, service_type, agent_level_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING id`,
      [
        String(body.name || 'Commission rule'),
        appliesTo,
        calcType,
        String(Number(body.value) || 0),
        body.settlementMode === 'manual_approval' ? 'manual_approval' : 'instant',
        body.productId ? String(body.productId) : null,
        body.serviceType ? String(body.serviceType) : null,
        body.agentLevelId ? String(body.agentLevelId) : null,
      ]
    );
    await writeAudit({
      actorUserId: auth.subject.user.id,
      action: 'admin.commission_rule_change',
      entityType: 'commission_rule',
      entityId: res.rows[0]?.id,
      metadata: { action: 'create' },
      req,
    });
    return ok({ id: res.rows[0]?.id }, 201);
  }

  if (action === 'update') {
    if (!body.id) return fail('VALIDATION_ERROR', 'Rule id is required.', 422);
    await query(
      `UPDATE commission_rules SET
          name = COALESCE($2, name),
          calc_type = COALESCE($3, calc_type),
          value = COALESCE($4, value),
          settlement_mode = COALESCE($5, settlement_mode),
          is_active = COALESCE($6, is_active)
        WHERE id = $1`,
      [
        String(body.id),
        body.name ? String(body.name) : null,
        body.calcType && ['fixed', 'percentage'].includes(String(body.calcType)) ? String(body.calcType) : null,
        body.value != null ? String(Number(body.value)) : null,
        body.settlementMode ? (String(body.settlementMode) === 'manual_approval' ? 'manual_approval' : 'instant') : null,
        typeof body.isActive === 'boolean' ? body.isActive : null,
      ]
    );
    await writeAudit({
      actorUserId: auth.subject.user.id,
      action: 'admin.commission_rule_change',
      entityType: 'commission_rule',
      entityId: String(body.id),
      metadata: { action: 'update' },
      req,
    });
    return ok({ message: 'Commission rule updated.' });
  }

  return fail('VALIDATION_ERROR', 'action must be create, update, settle or reverse.', 422);
}

async function handleEntryAction(
  req: NextRequest,
  auth: { subject: { user: { id: string } } },
  body: Record<string, unknown>
) {
  const entryId = String(body.entryId || '');
  const entry = await queryOne<{
    id: string;
    beneficiary_user_id: string;
    amount_kobo: string;
    status: string;
    rule_id: string;
  }>(
    `SELECT id, beneficiary_user_id, amount_kobo, status, rule_id FROM commission_entries WHERE id = $1`,
    [entryId]
  );
  if (!entry) return fail('NOT_FOUND', 'Commission entry not found.', 404);

  if (body.action === 'settle') {
    if (entry.status !== 'pending') {
      return fail('CONFLICT', 'Only pending commission entries can be settled.', 409);
    }
    const creditRef = `COMM-ADMIN-${entry.id.slice(0, 8)}`;
    await withTransaction(async (client) => {
      await creditWallet({
        userId: entry.beneficiary_user_id,
        amountKobo: toInt(entry.amount_kobo),
        reference: creditRef,
        movementType: 'commission',
        counterAccount: PlatformAccounts.COMMISSION_PAYABLE,
        description: `Approved commission settlement`,
        metadata: { commissionEntryId: entry.id, approvedBy: auth.subject.user.id },
        client,
      });
      await client.query(
        `UPDATE commission_entries SET status = 'settled', settled_at = now(), approved_by = $2 WHERE id = $1`,
        [entry.id, auth.subject.user.id]
      );
    });
    await writeAudit({
      actorUserId: auth.subject.user.id,
      action: 'admin.commission_settle',
      entityType: 'commission_entry',
      entityId: entry.id,
      metadata: { amountKobo: toInt(entry.amount_kobo) },
      req,
    });
    return ok({ message: 'Commission settled to the beneficiary wallet.' });
  }

  // reverse
  if (entry.status !== 'settled') {
    return fail('CONFLICT', 'Only settled commission entries can be reversed.', 409);
  }
  const alreadyReversed = await queryOne(
    `SELECT id FROM commission_entries WHERE reversal_of_entry_id = $1 LIMIT 1`,
    [entry.id]
  );
  if (alreadyReversed) {
    return fail('CONFLICT', 'This commission has already been reversed.', 409);
  }

  const debitRef = `COMMREV-${entry.id.slice(0, 8)}`;
  await withTransaction(async (client) => {
    await debitWallet({
      userId: entry.beneficiary_user_id,
      amountKobo: toInt(entry.amount_kobo),
      reference: debitRef,
      counterAccount: PlatformAccounts.COMMISSION_PAYABLE,
      description: `Commission reversal (approved by administrator)`,
      metadata: { reversalOfEntryId: entry.id },
      client,
    });
    await client.query(
      `INSERT INTO commission_entries (rule_id, beneficiary_user_id, vtu_transaction_id, amount_kobo, status, source, reversal_of_entry_id)
       SELECT rule_id, beneficiary_user_id, vtu_transaction_id, amount_kobo, 'reversed', 'reversal', $2
         FROM commission_entries WHERE id = $1`,
      [entry.id, entry.id]
    );
    await client.query(`UPDATE commission_entries SET status = 'reversed' WHERE id = $1`, [entry.id]);
  });
  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.commission_reverse',
    entityType: 'commission_entry',
    entityId: entry.id,
    metadata: { amountKobo: toInt(entry.amount_kobo), reason: body.reason ?? null },
    req,
  });
  return ok({ message: 'Commission reversed and deducted from the beneficiary wallet.' });
}
