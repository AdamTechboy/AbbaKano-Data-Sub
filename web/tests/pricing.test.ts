import { describe, it, expect } from 'vitest';
import { pickRule, computeRulePrice, PricedItem } from '@/server/services/pricing';

const item: PricedItem = {
  kind: 'data_plan',
  id: 'plan-1',
  name: 'MTN 1GB',
  costPriceKobo: 90_000,
  retailPriceKobo: 99_000,
  productId: null,
  serviceType: 'data',
};

const rule = (over: Partial<{
  id: string; user_id: string | null; agent_level_id: string | null; product_id: string | null;
  service_type: string | null; priority: number;
}>) => ({
  id: 'r-' + Math.random(),
  user_id: null,
  agent_level_id: null,
  product_id: null,
  service_type: null,
  priority: 10,
  ...over,
});

describe('pricing rule precedence', () => {
  it('user-specific rule wins over everything', () => {
    const chosen = pickRule(
      [
        rule({ id: 'level', agent_level_id: 'L1' }),
        rule({ id: 'user', user_id: 'U1', priority: 1 }),
      ],
      { userId: 'U1', agentLevelId: 'L1', productId: null, serviceType: 'data' }
    );
    expect(chosen?.id).toBe('user');
    expect(chosen?.precedence).toBe('user_rule');
  });

  it('agent-level product rule beats agent-level service rule', () => {
    const chosen = pickRule(
      [
        rule({ id: 'level-service', agent_level_id: 'L1' }),
        rule({ id: 'level-product', agent_level_id: 'L1', product_id: 'plan-1' }),
      ],
      { userId: 'U2', agentLevelId: 'L1', productId: 'plan-1', serviceType: 'data' }
    );
    expect(chosen?.id).toBe('level-product');
    expect(chosen?.precedence).toBe('agent_level_product');
  });

  it('falls back to retail when nothing matches', () => {
    const chosen = pickRule(
      [rule({ id: 'other-user', user_id: 'someone-else' })],
      { userId: 'U3', agentLevelId: null, productId: null, serviceType: 'data' }
    );
    expect(chosen).toBeNull();
  });
});

describe('computeRulePrice', () => {
  it('retail model returns the stored retail price', () => {
    expect(computeRulePrice({ pricing_model: 'retail', fixed_markup_kobo: null, percent_markup: null, price_kobo: null }, item)).toBe(99_000);
  });

  it('fixed markup adds to cost price', () => {
    expect(computeRulePrice({ pricing_model: 'fixed_markup', fixed_markup_kobo: 5_000, percent_markup: null, price_kobo: null }, item)).toBe(95_000);
  });

  it('percent markup multiplies cost price', () => {
    expect(computeRulePrice({ pricing_model: 'percent_markup', fixed_markup_kobo: null, percent_markup: '2', price_kobo: null }, item)).toBe(91_800);
  });

  it('fixed price rule is used verbatim', () => {
    expect(computeRulePrice({ pricing_model: 'fixed_price', fixed_markup_kobo: null, percent_markup: null, price_kobo: 50_000 }, item)).toBe(50_000);
  });
});
