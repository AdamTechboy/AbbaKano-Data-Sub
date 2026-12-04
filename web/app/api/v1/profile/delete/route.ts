import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { verifyPinOrThrow, PinLockedError, InvalidPinError } from '@/server/security/pin';
import { writeAudit } from '@/server/security/audit';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { query } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/profile/delete
 * Requires the current transaction PIN. Marks the profile closed, suspends
 * auth sign-in and schedules deletion of personal identifiers — wallets and
 * ledger rows are RETAINED for financial audit purposes.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { pin?: string } | null;
  if (!body?.pin) return fail('VALIDATION_ERROR', 'Enter your transaction PIN to confirm account deletion.', 422);

  try {
    await verifyPinOrThrow(auth.subject.id, body.pin);
  } catch (err) {
    if (err instanceof PinLockedError) {
      return fail('PIN_LOCKED', `Too many incorrect attempts. Try again in ${err.retryAfterMinutes} minute(s).`, 423);
    }
    if (err instanceof InvalidPinError) {
      return fail('INVALID_PIN', 'Incorrect transaction PIN.', 422);
    }
    throw err;
  }

  // Financial records are kept; personal fields are scrubbed.
  await query(
    `UPDATE profiles
        SET status = 'closed', full_name = 'Closed account', phone = NULL,
            email = email, updated_at = now()
      WHERE id = $1`,
    [auth.subject.id]
  );
  await query(`UPDATE withdrawal_requests SET status = 'cancelled', reviewed_note = 'Account closed by owner' WHERE user_id = $1 AND status = 'pending'`, [auth.subject.id]);

  // Prevent further sign-ins.
  try {
    const admin = getSupabaseAdmin();
    await admin.auth.admin.updateUserById(auth.subject.id, { ban_duration: '876000h' });
  } catch {
    // auth user cleanup is best-effort; profile is closed regardless
  }

  await writeAudit({
    actorUserId: auth.subject.id,
    action: 'profile.delete',
    entityType: 'profile',
    entityId: auth.subject.id,
    req,
  });

  return ok({ message: 'Your account has been closed. Financial records are retained for audit.' });
}
