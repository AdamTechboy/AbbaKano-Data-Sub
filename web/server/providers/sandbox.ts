import {
  ProviderPurchaseInput,
  ProviderPurchaseResult,
  ProviderVerifyResult,
  VTUProvider,
} from '@/server/providers/types';

/**
 * Sandbox VTU provider — a deterministic simulator used for development and
 * integration testing. NO real purchases occur and no real money moves.
 *
 * Behaviour (controllable via env for test runs):
 *   VTU_SANDBOX_MODE=success  (default) → purchases succeed
 *   VTU_SANDBOX_MODE=failed            → purchases fail (refund path testing)
 *   VTU_SANDBOX_MODE=pending           → purchases stay pending (reconciliation testing)
 */
export class SandboxProvider implements VTUProvider {
  readonly code = 'sandbox';
  readonly displayName = 'Sandbox Simulator';
  readonly isSandbox = true;

  private mode(): 'success' | 'failed' | 'pending' {
    const mode = (process.env.VTU_SANDBOX_MODE || 'success').toLowerCase();
    return mode === 'failed' ? 'failed' : mode === 'pending' ? 'pending' : 'success';
  }

  private async respond(input: ProviderPurchaseInput, extras: Partial<ProviderPurchaseResult> = {}): Promise<ProviderPurchaseResult> {
    // Small artificial latency keeps the async flow realistic.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const mode = this.mode();
    if (mode === 'failed') {
      return {
        status: 'failed',
        message: 'Sandbox simulated failure',
        raw: { sandbox: true, mode, reference: input.reference },
      };
    }
    if (mode === 'pending') {
      return {
        status: 'pending',
        providerReference: `SBX-${input.reference}`,
        message: 'Sandbox simulated pending — awaiting confirmation',
        raw: { sandbox: true, mode, reference: input.reference },
      };
    }
    return {
      status: 'successful',
      providerReference: `SBX-${input.reference}`,
      raw: { sandbox: true, mode, reference: input.reference },
      ...extras,
    };
  }

  async purchaseAirtime(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult> {
    return this.respond(input);
  }

  async purchaseData(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult> {
    return this.respond(input);
  }

  async purchaseElectricity(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult> {
    return this.respond(input, {
      token: '4321-8765-1122-3344-5566',
      units: `${(Number(input.amountKobo) / 100 / 66).toFixed(1)} kWh`,
    });
  }

  async purchaseCableTv(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult> {
    return this.respond(input);
  }

  async purchaseEducation(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult> {
    return this.respond(input, {
      token: 'EXAM-PIN-' + input.reference.slice(-6),
    });
  }

  async verifyTransaction(reference: string): Promise<ProviderVerifyResult> {
    const mode = this.mode();
    if (mode === 'pending') return { status: 'pending', message: 'Sandbox still pending' };
    if (mode === 'failed') return { status: 'failed', message: 'Sandbox simulated failure' };
    return { status: 'successful', providerReference: `SBX-${reference}` };
  }
}
