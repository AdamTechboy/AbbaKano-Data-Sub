import { randomBytes } from 'crypto';
import { queryOne } from '@/server/database/db';

/**
 * Generates a unique, unambiguous referral code (no confusing characters).
 * Retries against the profiles.referral_code unique column.
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferralCode(): string {
  const bytes = randomBytes(8);
  let code = 'TBC';
  for (let i = 0; i < 6; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

export async function generateUniqueReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateReferralCode();
    const existing = await queryOne(`SELECT id FROM profiles WHERE referral_code = $1 LIMIT 1`, [code]);
    if (!existing) return code;
  }
  // Practically unreachable; extend length as a fallback.
  return generateReferralCode() + 'X';
}
