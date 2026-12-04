import { createHash } from 'crypto';
import { query, queryOne } from '@/server/database/db';

/**
 * Idempotency protection for mutating endpoints.
 *
 * Clients send an `Idempotency-Key` header (the mobile app already does).
 * The first request stores a claim; concurrent retries receive the stored
 * response. Keys are unique per endpoint and expire after 24 hours.
 */

const TTL_MS = 24 * 60 * 60 * 1000;

export function requestHash(body: unknown): string {
  return createHash('sha256').update(JSON.stringify(body ?? null)).digest('hex');
}

export type StoredResponse = {
  status: number;
  body: unknown;
};

export async function claimOrGet<T = StoredResponse>(
  key: string,
  userId: string,
  endpoint: string,
  hash: string
): Promise<{ claimed: true } | { claimed: false; stored: T | null }> {
  const inserted = await query(
    `INSERT INTO idempotency_records (key, user_id, endpoint, request_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO NOTHING
     RETURNING id`,
    [key, userId, endpoint, hash]
  );

  if (inserted.rowCount && inserted.rowCount > 0) return { claimed: true };

  const existing = await queryOne<{
    response_status: number | null;
    response_body: unknown;
    request_hash: string;
  }>(
    `SELECT response_status, response_body, request_hash FROM idempotency_records WHERE key = $1`,
    [key]
  );
  if (existing && existing.request_hash !== hash) {
    // Same key with a different payload — treat as a client error, not a replay.
    return { claimed: false, stored: { status: 409, body: { success: false, error: { code: 'CONFLICT', message: 'Idempotency key was already used with a different request payload.' } } } as unknown as T };
  }
  const stored = existing?.response_body
    ? ({ status: existing.response_status ?? 200, body: existing.response_body } as unknown as T)
    : null;
  return { claimed: false, stored };
}

export async function storeResponse(key: string, status: number, body: unknown): Promise<void> {
  const expires = new Date(Date.now() + TTL_MS).toISOString();
  await query(
    `UPDATE idempotency_records SET response_status = $2, response_body = $3, expires_at = $4 WHERE key = $1`,
    [key, status, JSON.stringify(body), expires]
  );
}
