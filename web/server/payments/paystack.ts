import { createHmac } from 'crypto';
import { BRAND } from '@/lib/brand';
import { env, configStatus } from '@/server/config/env';
import { queryOne, query } from '@/server/database/db';
import { newReference } from '@/server/wallet/wallet-service';

/**
 * Paystack payment adapter (SERVER-ONLY — the secret key never leaves here).
 *
 * Implements:
 *  - transaction initialization (server-side)
 *  - transaction verification (server-side, authoritative)
 *  - webhook signature verification (HMAC SHA-512 of the raw body)
 *
 * Reference: https://paystack.com/docs/api/ — endpoints used here are
 * transaction/initialize, transaction/verify and the charge.success webhook.
 */

const PAYSTACK_BASE = 'https://api.paystack.co';

export class PaymentNotConfiguredError extends Error {
  constructor() {
    super('Paystack is not configured');
    this.name = 'PaymentNotConfiguredError';
  }
}

function requireSecret(): string {
  if (!configStatus.paystack) throw new PaymentNotConfiguredError();
  return env.paystackSecretKey;
}

async function paystackFetch(path: string, init?: RequestInit): Promise<{ status: boolean; message: string; data?: unknown; statusCode?: number }> {
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireSecret()}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const payload = (await res.json().catch(() => null)) as
    | { status: boolean; message: string; data?: unknown }
    | null;
  if (!payload) {
    throw new Error(`Paystack request failed with HTTP ${res.status}`);
  }
  return payload;
}

export interface InitializedPayment {
  reference: string;
  authorizationUrl: string;
  accessCode: string;
}

export async function initializePayment(opts: {
  userId: string;
  email: string;
  amountKobo: number;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}): Promise<InitializedPayment> {
  const reference = newReference('PAY');
  const payload = await paystackFetch('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: opts.email || `customer@${BRAND.aliasEmailDomain}`,
      amount: opts.amountKobo,
      reference,
      callback_url: opts.callbackUrl,
      metadata: { ...(opts.metadata || {}), userId: opts.userId },
    }),
  });
  if (!payload.status || !payload.data) {
    throw new Error(payload.message || 'Paystack initialization failed');
  }
  const data = payload.data as { authorization_url: string; access_code: string; reference: string };
  return { reference: data.reference, authorizationUrl: data.authorization_url, accessCode: data.access_code };
}

export interface VerifiedPayment {
  reference: string;
  status: 'success' | 'failed' | 'pending' | 'abandoned';
  amountKobo: number;
  feesKobo: number;
  paidAt?: string;
  channel?: string;
  customerEmail?: string;
  metadata?: Record<string, unknown>;
}

export async function verifyPayment(reference: string): Promise<VerifiedPayment> {
  const payload = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
  });
  if (!payload.status || !payload.data) {
    throw new Error(payload.message || 'Paystack verification failed');
  }
  const data = payload.data as {
    status: string;
    amount: number;
    fees?: number;
    paid_at?: string;
    channel?: string;
    customer?: { email?: string };
    metadata?: Record<string, unknown>;
  };
  const status: VerifiedPayment['status'] =
    data.status === 'success' ? 'success'
      : data.status === 'abandoned' ? 'abandoned'
      : data.status === 'ongoing' ? 'pending'
      : 'failed';
  return {
    reference,
    status,
    amountKobo: data.amount,
    feesKobo: data.fees ?? 0,
    paidAt: data.paid_at,
    channel: data.channel,
    customerEmail: data.customer?.email,
    metadata: data.metadata,
  };
}

/** Verifies the x-paystack-signature header against the raw request body. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac('sha512', requireSecret()).update(rawBody).digest('hex');
  return timingSafeEqualHex(expected, signature);
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Duplicate-event protection: unique event identity per provider. */
export async function recordWebhookEvent(provider: string, eventId: string, payload: unknown): Promise<boolean> {
  const inserted = await query(
    `INSERT INTO payment_webhook_events (provider, event_id, payload)
     VALUES ($1, $2, $3)
     ON CONFLICT (provider, event_id) DO NOTHING
     RETURNING id`,
    [provider, eventId, JSON.stringify(payload)]
  );
  return Boolean(inserted.rowCount && inserted.rowCount > 0);
}

export async function markWebhookProcessed(eventRowId: number): Promise<void> {
  await query(`UPDATE payment_webhook_events SET processed_at = now() WHERE id = $1`, [eventRowId]);
}

export async function findPaymentIntent(reference: string) {
  return queryOne<{
    id: string;
    user_id: string;
    reference: string;
    amount_kobo: string;
    status: string;
    credited_at: string | null;
  }>(
    `SELECT id, user_id, reference, amount_kobo, status, credited_at
       FROM payment_intents WHERE reference = $1 LIMIT 1`,
    [reference]
  );
}
