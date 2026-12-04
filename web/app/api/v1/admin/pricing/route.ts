import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * Pricing rules management.
 * GET — list rules. POST — create. PATCH — update/toggle. DELETE — remove.
 *
 * Rule kinds:
 *  user_id set          → per-user override (highest precedence)
 *  agent_level_id set   → agent-level pricing (optionally product-scoped)
 *  product_id set       → product-specific rule
 *  neither              → global default
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'pricing');
  if (isResponse(auth)) return auth.response;

  const res = await query(
    `SELECT pr.*, al.code AS level_code, al.name AS level_name, p.full_name AS user_name,
            prod.name AS product_name
       FROM pricing_rules pr
       LEFT JOIN agent_levels al ON al.id = pr.agent_level_id
       LEFT JOIN profiles p ON p.id = pr.user_id
       LEFT JOIN products prod ON prod.id = pr.product_id
      ORDER BY pr.priority DESC, pr.created_at DESC
      LIMIT 200`
  );
  const [levels, products] = await Promise.all([
    query(`SELECT id, code, name FROM agent_levels WHERE is_active = true ORDER BY rank`),
    query(`SELECT id, sku, name, service_type FROM products ORDER BY name LIMIT 200`),
  ]);
  return ok({ rules: res.rows, levels: levels.rows, products: products.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'pricing');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return fail('VALIDATION_ERROR', 'Request body must be JSON.', 422);

  const model = String(body.pricingModel || '');
  if (!['retail', 'fixed_markup', 'percent_markup', 'fixed_price'].includes(model)) {
    return fail('VALIDATION_ERROR', 'pricingModel must be retail, fixed_markup, percent_markup or fixed_price.', 422);
  }
  if (model === 'fixed_price' && !body.priceKobo) {
    return fail('VALIDATION_ERROR', 'priceKobo is required for fixed_price rules.', 422);
  }

  const res = await query(
    `INSERT INTO pricing_rules
       (name, pricing_model, price_kobo, fixed_markup_kobo, percent_markup,
        agent_level_id, product_id, user_id, service_type, priority, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
     RETURNING id`,
    [
      String(body.name || 'Pricing rule'),
      model,
      body.priceKobo != null ? Number(body.priceKobo) : null,
      body.fixedMarkupKobo != null ? Number(body.fixedMarkupKobo) : null,
      body.percentMarkup != null ? String(body.percentMarkup) : null,
      body.agentLevelId ? String(body.agentLevelId) : null,
      body.productId ? String(body.productId) : null,
      body.userId ? String(body.userId) : null,
      body.serviceType ? String(body.serviceType) : null,
      Number(body.priority) || 10,
    ]
  );

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.pricing_change',
    entityType: 'pricing_rule',
    entityId: res.rows[0]?.id,
    metadata: { action: 'create', model },
    req,
  });
  return ok({ id: res.rows[0]?.id }, 201);
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'pricing');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body?.id) return fail('VALIDATION_ERROR', 'Rule id is required.', 422);

  await query(
    `UPDATE pricing_rules SET
        pricing_model = COALESCE($2, pricing_model),
        price_kobo = COALESCE($3, price_kobo),
        fixed_markup_kobo = COALESCE($4, fixed_markup_kobo),
        percent_markup = COALESCE($5, percent_markup),
        priority = COALESCE($6, priority),
        is_active = COALESCE($7, is_active)
      WHERE id = $1`,
    [
      String(body.id),
      body.pricingModel ? String(body.pricingModel) : null,
      body.priceKobo != null ? Number(body.priceKobo) : null,
      body.fixedMarkupKobo != null ? Number(body.fixedMarkupKobo) : null,
      body.percentMarkup != null ? String(body.percentMarkup) : null,
      body.priority != null ? Number(body.priority) : null,
      typeof body.isActive === 'boolean' ? body.isActive : null,
    ]
  );

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.pricing_change',
    entityType: 'pricing_rule',
    entityId: String(body.id),
    metadata: { action: 'update' },
    req,
  });
  return ok({ message: 'Pricing rule updated.' });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req, 'pricing');
  if (isResponse(auth)) return auth.response;

  const id = req.nextUrl.searchParams.get('id');
  if (!id) return fail('VALIDATION_ERROR', 'Rule id is required.', 422);
  await query(`DELETE FROM pricing_rules WHERE id = $1`, [id]);

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.pricing_change',
    entityType: 'pricing_rule',
    entityId: id,
    metadata: { action: 'delete' },
    req,
  });
  return ok({ message: 'Pricing rule deleted.' });
}
