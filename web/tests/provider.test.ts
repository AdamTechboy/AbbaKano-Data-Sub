import { describe, it, expect, beforeEach } from 'vitest';
import { SandboxProvider } from '@/server/providers/sandbox';
import { ProviderPurchaseInput } from '@/server/providers/types';

/**
 * Critical invariant (Section 10): a PENDING transaction must never be
 * reported successful by elapsed time or the mere presence of a reference.
 * The provider adapter contract is what the orchestrator relies on:
 *  - successful / failed are FINAL statuses from the provider;
 *  - pending keeps the transaction pending until reconciliation confirms.
 */

function input(reference = 'TBC-TEST-1'): ProviderPurchaseInput {
  return {
    serviceType: 'airtime',
    reference,
    amountKobo: 50_000,
    payload: { network: 'MTN', recipient: '+2348012345678' },
  };
}

const ORIGINAL_MODE = process.env.VTU_SANDBOX_MODE;

async function loadProvider(mode: string) {
  process.env.VTU_SANDBOX_MODE = mode;
  // Fresh module instance picks up the env change.
  const mod = await import('@/server/providers/sandbox?b=' + mode);
  return new mod.SandboxProvider();
}

describe('sandbox provider status contract', () => {
  beforeEach(() => {
    process.env.VTU_SANDBOX_MODE = ORIGINAL_MODE;
  });

  it('successful mode returns a final successful status with a provider reference', async () => {
    const provider = await loadProvider('success');
    const res = await provider.purchaseAirtime(input());
    expect(res.status).toBe('successful');
    expect(res.providerReference).toMatch(/^SBX-/);
  });

  it('failed mode returns failed — the orchestrator will refund exactly once', async () => {
    const provider = await loadProvider('failed');
    const res = await provider.purchaseAirtime(input());
    expect(res.status).toBe('failed');
  });

  it('pending mode returns pending — never successful', async () => {
    const provider = await loadProvider('pending');
    const res = await provider.purchaseData(input('TBC-PEND-1'));
    expect(res.status).toBe('pending');
    expect(res.status).not.toBe('successful');
  });

  it('verification in pending mode does not upgrade the status', async () => {
    const provider = await loadProvider('pending');
    const res = await provider.verifyTransaction('TBC-PEND-1');
    expect(res.status).toBe('pending');
  });

  it('electricity success carries a token and units', async () => {
    const provider = await loadProvider('success');
    const res = await provider.purchaseElectricity(input('TBC-ELEC-1'));
    expect(res.status).toBe('successful');
    expect(res.token).toBeTruthy();
    expect(res.units).toContain('kWh');
  });
});
