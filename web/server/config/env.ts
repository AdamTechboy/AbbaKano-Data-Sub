/**
 * Server-side environment configuration.
 *
 * Values are read lazily and validated with clear warnings — the app must BUILD
 * and BOOT safely even when secrets are not yet configured (e.g. a fresh
 * Vercel preview before the owner adds credentials). Runtime features that
 * need a missing variable return an explicit "SETUP_REQUIRED" error instead of
 * pretending to work.
 */

function str(name: string): string {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export const env = {
  get supabaseUrl() {
    return str('NEXT_PUBLIC_SUPABASE_URL');
  },
  get supabasePublishableKey() {
    return str('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  },
  get supabaseServiceRoleKey() {
    return str('SUPABASE_SERVICE_ROLE_KEY');
  },
  get databaseUrl() {
    return str('DATABASE_URL');
  },
  get directUrl() {
    return str('DIRECT_URL');
  },
  get paystackSecretKey() {
    return str('PAYSTACK_SECRET_KEY');
  },
  get vtuProvider() {
    return str('VTU_PROVIDER') || 'sandbox';
  },
  get cronSecret() {
    return str('CRON_SECRET');
  },
  get appUrl() {
    return str('NEXT_PUBLIC_APP_URL') || 'http://localhost:3000';
  },
  get allowedOrigins(): string[] {
    return str('ALLOWED_ORIGINS')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  },
};

export const configStatus = {
  get database() {
    return env.databaseUrl.length > 0;
  },
  get supabase() {
    return env.supabaseUrl.length > 0 && env.supabasePublishableKey.length > 0;
  },
  get supabaseAdmin() {
    return env.supabaseServiceRoleKey.length > 0;
  },
  get paystack() {
    return env.paystackSecretKey.length > 0;
  },
};

let warned = false;
export function warnMissingConfigOnce(): void {
  if (warned) return;
  warned = true;
  const missing: string[] = [];
  if (!configStatus.database) missing.push('DATABASE_URL');
  if (!configStatus.supabase) missing.push('NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if (!configStatus.supabaseAdmin) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!configStatus.paystack) missing.push('PAYSTACK_SECRET_KEY (wallet funding disabled)');
  if (missing.length > 0) {
    console.warn(
      `[abbakano] Missing environment configuration: ${missing.join(', ')}. ` +
        'Affected API endpoints will return SETUP_REQUIRED until these are configured.'
    );
  }
}
