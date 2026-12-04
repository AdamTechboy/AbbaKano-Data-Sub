import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/catalog — full catalogue: networks, data plans, products.
 * POST /api/v1/admin/catalog — create an item (network | data_plan | product).
 * PATCH /api/v1/admin/catalog — update an item (prices, active flag, etc.).
 */

const PRODUCT_SERVICES = ['airtime', 'electricity', 'cable_tv', 'education'];

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'catalog');
  if (isResponse(auth)) return auth.response;

  const [networks, plans, products] = await Promise.all([
    query(`SELECT id, code, name, is_active FROM networks ORDER BY name`),
    query(`SELECT id, network_code, plan_code, name, volume_mb, validity_days, category, cost_price_kobo, retail_price_kobo, is_active FROM data_plans ORDER BY network_code, volume_mb`),
    query(`SELECT id, sku, service_type, network_code, provider_code, name, amount_type, fixed_price_kobo, min_amount_kobo, max_amount_kobo, cost_price_kobo, retail_price_kobo, is_active, metadata FROM products ORDER BY service_type, name`),
  ]);

  return ok({
    networks: networks.rows,
    dataPlans: plans.rows,
    products: products.rows,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'catalog');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return fail('VALIDATION_ERROR', 'Request body must be JSON.', 422);
  const entity = body.entity;

  try {
    if (entity === 'network') {
      const res = await query(
        `INSERT INTO networks (code, name, is_active) VALUES ($1, $2, true) RETURNING id`,
        [String(body.code || '').toUpperCase(), String(body.name || '')]
      );
      await audit(auth, 'network', res.rows[0]?.id, body);
      return ok({ id: res.rows[0]?.id }, 201);
    }
    if (entity === 'data_plan') {
      for (const field of ['networkCode', 'planCode', 'name', 'retailPriceKobo']) {
        if (!body[field]) return fail('VALIDATION_ERROR', `${field} is required.`, 422);
      }
      const res = await query(
        `INSERT INTO data_plans (network_code, plan_code, name, volume_mb, validity_days, category, cost_price_kobo, retail_price_kobo, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING id`,
        [
          String(body.networkCode).toUpperCase(),
          String(body.planCode),
          String(body.name),
          Number(body.volumeMb) || 0,
          Number(body.validityDays) || 30,
          String(body.category || 'GENERAL'),
          Number(body.costPriceKobo) || Number(body.retailPriceKobo),
          Number(body.retailPriceKobo),
        ]
      );
      await audit(auth, 'data_plan', res.rows[0]?.id, body);
      return ok({ id: res.rows[0]?.id }, 201);
    }
    if (entity === 'product' && PRODUCT_SERVICES.includes(String(body.serviceType))) {
      const res = await query(
        `INSERT INTO products (sku, service_type, network_code, provider_code, name, amount_type, fixed_price_kobo, min_amount_kobo, max_amount_kobo, cost_price_kobo, retail_price_kobo, is_active, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12) RETURNING id`,
        [
          String(body.sku || `${body.serviceType}-${Date.now()}`),
          String(body.serviceType),
          body.networkCode ? String(body.networkCode).toUpperCase() : null,
          body.providerCode ? String(body.providerCode) : null,
          String(body.name || ''),
          String(body.amountType || 'variable'),
          body.fixedPriceKobo != null ? Number(body.fixedPriceKobo) : null,
          body.minAmountKobo != null ? Number(body.minAmountKobo) : null,
          body.maxAmountKobo != null ? Number(body.maxAmountKobo) : null,
          Number(body.costPriceKobo) || 0,
          Number(body.retailPriceKobo) || 0,
          body.metadata ? JSON.stringify(body.metadata) : null,
        ]
      );
      await audit(auth, 'product', res.rows[0]?.id, body);
      return ok({ id: res.rows[0]?.id }, 201);
    }
    return fail('VALIDATION_ERROR', 'entity must be network, data_plan or product.', 422);
  } catch (err) {
    if (err instanceof Error && err.message.includes('duplicate key')) {
      return fail('CONFLICT', 'An item with this code/SKU already exists.', 409);
    }
    throw err;
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'catalog');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body?.id || !body.entity) return fail('VALIDATION_ERROR', 'Provide entity and id.', 422);

  const id = String(body.id);
  const numeric = (k: string, fallback?: number | null): number | null =>
    body[k] != null ? Number(body[k]) : (fallback ?? null);

  if (body.entity === 'network') {
    await query(`UPDATE networks SET name = COALESCE($2, name), is_active = COALESCE($3, is_active) WHERE id = $1`,
      [id, body.name ? String(body.name) : null, typeof body.isActive === 'boolean' ? body.isActive : null]);
  } else if (body.entity === 'data_plan') {
    await query(
      `UPDATE data_plans SET
          name = COALESCE($2, name),
          cost_price_kobo = COALESCE($3, cost_price_kobo),
          retail_price_kobo = COALESCE($4, retail_price_kobo),
          is_active = COALESCE($5, is_active)
        WHERE id = $1`,
      [id, body.name ? String(body.name) : null, numeric('costPriceKobo'), numeric('retailPriceKobo'), typeof body.isActive === 'boolean' ? body.isActive : null]
    );
  } else if (body.entity === 'product') {
    await query(
      `UPDATE products SET
          name = COALESCE($2, name),
          cost_price_kobo = COALESCE($3, cost_price_kobo),
          retail_price_kobo = COALESCE($4, retail_price_kobo),
          fixed_price_kobo = COALESCE($5, fixed_price_kobo),
          min_amount_kobo = COALESCE($6, min_amount_kobo),
          max_amount_kobo = COALESCE($7, max_amount_kobo),
          is_active = COALESCE($8, is_active)
        WHERE id = $1`,
      [id, body.name ? String(body.name) : null, numeric('costPriceKobo'), numeric('retailPriceKobo'),
       numeric('fixedPriceKobo'), numeric('minAmountKobo'), numeric('maxAmountKobo'),
       typeof body.isActive === 'boolean' ? body.isActive : null]
    );
  } else {
    return fail('VALIDATION_ERROR', 'entity must be network, data_plan or product.', 422);
  }

  await audit(auth, String(body.entity), id, body);
  return ok({ message: 'Catalogue updated.' });
}

async function audit(auth: { subject: { user: { id: string } } }, entity: string, entityId: string | undefined, body: Record<string, unknown>) {
  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.catalog_change',
    entityType: entity,
    entityId: entityId ?? null,
    metadata: { action: body.entity ? 'change' : 'create' },
    req: undefined,
  });
}
