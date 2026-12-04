import { NextResponse } from 'next/server';
import { databaseHealthCheck } from '@/server/database/db';
import { configStatus } from '@/server/config/env';
import { isSandboxMode } from '@/server/providers/registry';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/health
 * Public health + configuration report. Clients use it to render a proper
 * "setup required" state instead of a fake success screen.
 */
export async function GET() {
  const database = await databaseHealthCheck();
  return NextResponse.json({
    success: true,
    data: {
      status: 'ok',
      time: new Date().toISOString(),
      database,
      configured: {
        database: configStatus.database,
        supabase: configStatus.supabase,
        supabaseAdmin: configStatus.supabaseAdmin,
        paystack: configStatus.paystack,
      },
      providers: {
        vtu: isSandboxMode() ? 'sandbox' : 'production-adapter',
        payments: configStatus.paystack ? 'paystack' : 'not-configured',
      },
    },
  });
}
