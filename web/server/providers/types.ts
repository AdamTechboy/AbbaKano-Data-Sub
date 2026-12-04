/**
 * VTU provider adapter interface.
 *
 * The platform must never be hard-wired to one aggregator. Adapters implement
 * this interface and are registered in registry.ts. Implementations:
 *  - sandbox.ts  — deterministic simulator for development/tests (default)
 *  - (yours)     — real aggregator, added when credentials exist.
 *                   See docs/VTU_PROVIDER_SETUP.md BEFORE implementing one.
 *                   Never invent API endpoints or response formats.
 */

export type ProviderFinalStatus = 'successful' | 'failed' | 'pending';

export interface ProviderPurchaseInput {
  serviceType: 'airtime' | 'data' | 'electricity' | 'cable_tv' | 'education';
  reference: string; // platform transaction reference (TBC-…)
  /** Provider-specific parameters produced by the service layer. */
  payload: Record<string, unknown>;
  amountKobo: number;
}

export interface ProviderPurchaseResult {
  status: ProviderFinalStatus;
  providerReference?: string;
  /** Human-readable provider description of pending/failed states. */
  message?: string;
  /** Extracted product data: meter token, exam PINs, subscription end date… */
  token?: string;
  units?: string;
  serialNumber?: string;
  /** Raw response snapshot for support/debugging. */
  raw?: Record<string, unknown>;
}

export interface ProviderVerifyResult {
  status: ProviderFinalStatus;
  providerReference?: string;
  token?: string;
  units?: string;
  serialNumber?: string;
  message?: string;
  raw?: Record<string, unknown>;
}

export interface ProviderBillers {
  electricity: { code: string; name: string }[];
  cable: { code: string; name: string; packages: { code: string; name: string; priceKobo: number }[] }[];
  education: { examBody: string; name: string; priceKobo: number }[];
}

export interface VTUProvider {
  readonly code: string;
  readonly displayName: string;
  readonly isSandbox: boolean;
  purchaseAirtime(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult>;
  purchaseData(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult>;
  purchaseElectricity(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult>;
  purchaseCableTv(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult>;
  purchaseEducation(input: ProviderPurchaseInput): Promise<ProviderPurchaseResult>;
  /** Look up the final status of an earlier purchase (reconciliation). */
  verifyTransaction(reference: string, providerReference?: string): Promise<ProviderVerifyResult>;
  /** Provider wallet balance where the aggregator exposes one. */
  getProviderBalance?(): Promise<{ balanceKobo: number } | null>;
}
