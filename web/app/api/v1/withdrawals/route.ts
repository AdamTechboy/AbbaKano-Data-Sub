import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { withdrawalSchema } from '@/server/validation/schemas';
import { createWithdrawal, listUserWithdrawals } from '@/server/wallet/withdrawals';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/withdrawals — caller's withdrawal requests.
 * POST /api/v1/withdrawals — request a withdrawal from the wallet balance.
 * Administrators review requests; funds leave on approval.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const withdrawals = await listUserWithdrawals(auth.subject.id);
  return ok({ withdrawals });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = withdrawalSchema.safeParse(body);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Please check the highlighted fields.', 422, parsed.error.flatten().fieldErrors);
  }

  const result = await createWithdrawal({
    userId: auth.subject.id,
    amountKobo: parsed.data.amount,
    bankName: parsed.data.bankName,
    accountNumber: parsed.data.accountNumber,
    accountName: parsed.data.accountName,
    note: parsed.data.note,
    req,
  });

  if ('error' in result) {
    return fail('INSUFFICIENT_FUNDS', 'Your wallet balance is not enough for this withdrawal.', 402);
  }
  return ok({ id: result.id, message: 'Withdrawal request submitted for review.' }, 201);
}
