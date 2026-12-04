import bcrypt from 'bcryptjs';
import { query, queryOne, withTransaction } from '@/server/database/db';

/**
 * Transaction PIN handling.
 *
 * - 4–6 digit PINs, never stored in plaintext (bcrypt, cost 10).
 * - Attempt limiting: 5 consecutive failures locks verification for 15 minutes.
 * - Locked verification returns PIN_LOCKED instead of revealing more detail.
 */

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export class PinLockedError extends Error {
  retryAfterMinutes: number;
  constructor(retryAfterMinutes: number) {
    super('Transaction PIN is temporarily locked');
    this.name = 'PinLockedError';
    this.retryAfterMinutes = retryAfterMinutes;
  }
}

export class InvalidPinError extends Error {
  constructor() {
    super('Incorrect transaction PIN');
    this.name = 'InvalidPinError';
  }
}

export function validatePinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 10);
}

export function comparePin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}

export async function getPinRecord(userId: string) {
  return queryOne<{
    user_id: string;
    pin_hash: string;
    failed_attempts: number;
    locked_until: string | null;
  }>(
    `SELECT user_id, pin_hash, failed_attempts, locked_until FROM pin_secrets WHERE user_id = $1`,
    [userId]
  );
}

export async function setPinSecret(userId: string, pin: string): Promise<void> {
  const hash = await hashPin(pin);
  await query(
    `INSERT INTO pin_secrets (user_id, pin_hash, failed_attempts, locked_until)
     VALUES ($1, $2, 0, NULL)
     ON CONFLICT (user_id) DO UPDATE SET pin_hash = $2, failed_attempts = 0, locked_until = NULL, updated_at = now()`,
    [userId, hash]
  );
}

/** Verifies a PIN with lockout handling. Throws InvalidPinError / PinLockedError. */
export async function verifyPinOrThrow(userId: string, pin: string): Promise<void> {
  const record = await getPinRecord(userId);
  if (!record) throw new InvalidPinError();

  if (record.locked_until) {
    const lockedUntil = new Date(record.locked_until).getTime();
    if (lockedUntil > Date.now()) {
      throw new PinLockedError(Math.ceil((lockedUntil - Date.now()) / 60_000));
    }
  }

  const matched = await comparePin(pin, record.pin_hash);
  if (matched) {
    if (record.failed_attempts > 0 || record.locked_until) {
      await query(
        `UPDATE pin_secrets SET failed_attempts = 0, locked_until = NULL WHERE user_id = $1`,
        [userId]
      );
    }
    return;
  }

  const attempts = record.failed_attempts + 1;
  if (attempts >= MAX_ATTEMPTS) {
    const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE pin_secrets SET failed_attempts = 0, locked_until = $2 WHERE user_id = $1`,
        [userId, lockedUntil]
      );
    });
    throw new PinLockedError(LOCK_MINUTES);
  }
  await query(`UPDATE pin_secrets SET failed_attempts = $2 WHERE user_id = $1`, [userId, attempts]);
  throw new InvalidPinError();
}

export async function hasPin(userId: string): Promise<boolean> {
  const record = await getPinRecord(userId);
  return Boolean(record);
}
