import { describe, it, expect } from 'vitest';
import { isRuleEligible, calculateCommissionAmount, CommissionContext } from '@/server/commissions/engine';

const baseCtx: CommissionContext = {
  buyerUserId: 'buyer',
  buyerAgentProfile: { status: 'approved', levelId: 'L1', parentAgentUserId: 'parent' },
  serviceType: 'data',
  productId: null,
  transactionAmountKobo: 100_000,
  transactionReference: 'TBC-TEST',
};

describe('commission eligibility', () => {
  it('buyer rules require an approved agent profile', () => {
    expect(
      isRuleEligible({ applies_to: 'buyer_agent', product_id: null, service_type: null, agent_level_id: null }, baseCtx)
    ).toBe(true);
    expect(
      isRuleEligible(
        { applies_to: 'buyer_agent', product_id: null, service_type: null, agent_level_id: null },
        { ...baseCtx, buyerAgentProfile: null } // plain customer
      )
    ).toBe(false);
    expect(
      isRuleEligible(
        { applies_to: 'buyer_agent', product_id: null, service_type: null, agent_level_id: null },
        { ...baseCtx, buyerAgentProfile: { status: 'pending', levelId: 'L1', parentAgentUserId: null } }
      )
    ).toBe(false);
  });

  it('level-scoped rules only match the same level', () => {
    expect(
      isRuleEligible({ applies_to: 'buyer_agent', product_id: null, service_type: null, agent_level_id: 'L1' }, baseCtx)
    ).toBe(true);
    expect(
      isRuleEligible({ applies_to: 'buyer_agent', product_id: null, service_type: null, agent_level_id: 'L2' }, baseCtx)
    ).toBe(false);
  });

  it('parent rules require a live parent', () => {
    expect(
      isRuleEligible({ applies_to: 'parent_agent', product_id: null, service_type: null, agent_level_id: null }, baseCtx)
    ).toBe(true);
    expect(
      isRuleEligible(
        { applies_to: 'parent_agent', product_id: null, service_type: null, agent_level_id: null },
        { ...baseCtx, buyerAgentProfile: { status: 'approved', levelId: 'L1', parentAgentUserId: null } }
      )
    ).toBe(false);
  });

  it('service-scoped rules only match the same service', () => {
    expect(
      isRuleEligible({ applies_to: 'buyer_agent', product_id: null, service_type: 'data', agent_level_id: null }, baseCtx)
    ).toBe(true);
    expect(
      isRuleEligible({ applies_to: 'buyer_agent', product_id: null, service_type: 'airtime', agent_level_id: null }, baseCtx)
    ).toBe(false);
  });
});

describe('commission calculation', () => {
  it('percentage of the transaction amount', () => {
    expect(calculateCommissionAmount({ calc_type: 'percentage', value: '2.5' }, 100_000)).toBe(2_500);
  });

  it('fixed amount passes through', () => {
    expect(calculateCommissionAmount({ calc_type: 'fixed', value: '15000' }, 100_000)).toBe(15_000);
  });

  it('never returns negative or fractional kobo', () => {
    expect(calculateCommissionAmount({ calc_type: 'percentage', value: '0.033' }, 999)).toBe(0);
    expect(calculateCommissionAmount({ calc_type: 'fixed', value: '-500' }, 100_000)).toBe(0);
  });
});
