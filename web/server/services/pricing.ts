import { PoolClient } from 'pg';
import { query, queryOne } from '@/server/database/db';

/**
 * Pricing engine — ALL prices are computed on the backend from the database.
 * The frontend NEVER submits an amount for VTU purchases.
 *
 * Precedence (first match wins):
 *   1. user-specific rule      (pricing_rules.user_id = user)
 *   2. agent-level rule for this product
 *   3. agent-level rule for the service (product_id IS NULL)
 *   4. product-specific rule
 *   5. item's stored retail price
 */

export interface PricedItem {
  kind: 'data_plan' | 'product';
  id: string;
  name: string;
  costPriceKobo: number;
  retailPriceKobo: number;
  productId?: string | null;
  serviceType: string;
}

export interface PriceResolution {
  priceKobo: number;
  appliedRuleId: string | null;
  basis: 'user_rule' | 'agent_level_product' | 'agent_level_service' | 'product_rule' | 'retail';
}

export function computeRulePrice(rule: {
  pricing_model: string;
  fixed_markup_kobo: number | null;
  percent_markup: string | number | null;
  price_kobo: number | null;
}, item: PricedItem): number {
  const cost = item.costPriceKobo;
  switch (rule.pricing_model) {
    case 'retail':
      return item.retailPriceKobo;
    case 'fixed_markup':
      return cost + (rule.fixed_markup_kobo ?? 0);
    case 'percent_markup': {
      const pct = Number(rule.percent_markup ?? 0);
      return Math.round(cost * (1 + pct / 100));
    }
    case 'fixed_price':
      return rule.price_kobo ?? item.retailPriceKobo;
    default:
      return item.retailPriceKobo;
  }
}

export function pickRule(
  rules: {
    id: string;
    user_id: string | null;
    agent_level_id: string | null;
    product_id: string | null;
    service_type: string | null;
    priority: number;
  }[],
  ctx: { userId: string; agentLevelId: string | null; productId: string | null; serviceType: string }
): { id: string; precedence: PriceResolution['basis'] } | null {
  const active = rules.filter((r) => r.priority >= 0);
  const userRule = active.find((r) => r.user_id === ctx.userId);
  if (userRule) return { id: userRule.id, precedence: 'user_rule' };

  const levelProduct = active.find(
    (r) => r.agent_level_id && ctx.agentLevelId && r.agent_level_id === ctx.agentLevelId && r.product_id && ctx.productId && r.product_id === ctx.productId
  );
  if (levelProduct) return { id: levelProduct.id, precedence: 'agent_level_product' };

  const levelService = active.find(
    (r) => r.agent_level_id && ctx.agentLevelId && r.agent_level_id === ctx.agentLevelId && !r.product_id && (!r.service_type || r.service_type === ctx.serviceType)
  );
  if (levelService) return { id: levelService.id, precedence: 'agent_level_service' };

  const productRule = active.find(
    (r) => r.product_id && ctx.productId && r.product_id === ctx.productId && !r.agent_level_id && !r.user_id
  );
  if (productRule) return { id: productRule.id, precedence: 'product_rule' };

  return null;
}

export async function resolveItemPrice(
  client: PoolClient | null,
  item: PricedItem,
  ctx: { userId: string; agentLevelId: string | null }
): Promise<PriceResolution> {
  // Pricing resolution is a read-only lookup performed before the purchase
  // transaction opens, so the pool (optionally the caller's client) is fine.
  interface RuleRow {
    id: string; user_id: string | null; agent_level_id: string | null; product_id: string | null;
    service_type: string | null; priority: number; pricing_model: string;
    fixed_markup_kobo: number | null; percent_markup: string | null; price_kobo: number | null;
  }
  const rulesResult = client
    ? await client.query<RuleRow>(
        `SELECT id, user_id, agent_level_id, product_id, service_type, priority,
                pricing_model, fixed_markup_kobo, percent_markup, price_kobo
           FROM pricing_rules
          WHERE is_active = true
            AND (product_id = $1 OR (product_id IS NULL AND (service_type IS NULL OR service_type = $2)))
          ORDER BY priority DESC`,
        [item.productId ?? item.id, item.serviceType]
      )
    : await query<RuleRow>(
        `SELECT id, user_id, agent_level_id, product_id, service_type, priority,
                pricing_model, fixed_markup_kobo, percent_markup, price_kobo
           FROM pricing_rules
          WHERE is_active = true
            AND (product_id = $1 OR (product_id IS NULL AND (service_type IS NULL OR service_type = $2)))
          ORDER BY priority DESC`,
        [item.productId ?? item.id, item.serviceType]
      );
  const chosen = pickRule(rulesResult.rows, {
    userId: ctx.userId,
    agentLevelId: ctx.agentLevelId,
    productId: item.productId ?? item.id,
    serviceType: item.serviceType,
  });

  if (!chosen) {
    return { priceKobo: item.retailPriceKobo, appliedRuleId: null, basis: 'retail' };
  }
  const ruleRow = rulesResult.rows.find((r) => r.id === chosen.id);
  if (!ruleRow) {
    return { priceKobo: item.retailPriceKobo, appliedRuleId: null, basis: 'retail' };
  }
  return {
    priceKobo: computeRulePrice(ruleRow, item),
    appliedRuleId: ruleRow.id,
    basis: chosen.precedence,
  };
}
