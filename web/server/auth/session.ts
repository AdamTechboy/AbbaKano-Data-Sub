import { NextRequest } from 'next/server';
import { createClient as createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { query, queryOne } from '@/server/database/db';

export interface SessionUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  status: 'active' | 'suspended' | 'closed';
  kycStatus: string;
  referralCode: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
}

export interface AdminIdentity {
  userId: string;
  role: 'super_admin' | 'admin' | 'support' | 'finance';
  isActive: boolean;
}

/**
 * Resolves the authenticated user from either:
 *  - the web cookie session (Server Components / Route Handlers), or
 *  - an `Authorization: Bearer <access_token>` header (mobile app).
 */
export async function getSessionUser(req?: NextRequest): Promise<SessionUser | null> {
  let userId: string | null = null;

  // 1. Mobile: Authorization header takes precedence when present.
  if (req) {
    const authHeader = req.headers.get('authorization');
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const admin = getSupabaseAdmin();
          const { data, error } = await admin.auth.getUser(token);
          if (!error && data.user) userId = data.user.id;
        } catch {
          return null; // service key not configured
        }
      }
    }
  }

  // 2. Web: cookie session.
  if (!userId) {
    try {
      const supabase = createSupabaseServerClient();
      const { data } = await supabase.auth.getUser();
      if (data.user) userId = data.user.id;
    } catch {
      return null;
    }
  }

  if (!userId) return null;
  return loadSessionUser(userId);
}

export async function loadSessionUser(userId: string): Promise<SessionUser | null> {
  const row = await queryOne<{
    id: string;
    email: string;
    phone: string;
    full_name: string;
    status: SessionUser['status'];
    referral_code: string;
  }>(
    `SELECT id, email, phone, full_name, status, referral_code
       FROM profiles WHERE id = $1 LIMIT 1`,
    [userId]
  );
  if (!row) return null;
  return {
    id: row.id,
    email: row.email || null,
    phone: row.phone || null,
    fullName: row.full_name || null,
    status: row.status,
    // The live profile schema does not store KYC or verification flags yet.
    // Never infer verification from a missing column; keep these conservative.
    kycStatus: 'none',
    referralCode: row.referral_code || null,
    emailVerified: false,
    phoneVerified: false,
  };
}

export function isBlocked(user: SessionUser): boolean {
  return user.status !== 'active';
}

export async function getAdminIdentity(userId: string): Promise<AdminIdentity | null> {
  // The live admin_roles table has no is_active column. Presence of a role
  // row is the current authorization source; revocation is performed by
  // removing that row. Keep isActive in the app contract for UI compatibility.
  const row = await queryOne<{ user_id: string; role: AdminIdentity['role'] }>(
    `SELECT user_id, role FROM admin_roles WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  if (!row) return null;
  return { userId: row.user_id, role: row.role, isActive: true };
}

/** Roles allowed to reach a given admin module. */
export const ADMIN_PERMISSIONS: Record<string, AdminIdentity['role'][]> = {
  stats: ['super_admin', 'admin', 'support', 'finance'],
  users: ['super_admin', 'admin', 'support'],
  agents: ['super_admin', 'admin', 'support'],
  catalog: ['super_admin', 'admin'],
  pricing: ['super_admin', 'admin'],
  commissions: ['super_admin', 'admin', 'finance'],
  referrals: ['super_admin', 'admin', 'support'],
  transactions: ['super_admin', 'admin', 'support', 'finance'],
  payments: ['super_admin', 'admin', 'finance'],
  withdrawals: ['super_admin', 'admin', 'finance'],
  settings: ['super_admin', 'admin'],
  audit: ['super_admin', 'admin', 'finance'],
  admins: ['super_admin'],
};

export function hasPermission(role: AdminIdentity['role'], module: keyof typeof ADMIN_PERMISSIONS | string): boolean {
  const allowed = ADMIN_PERMISSIONS[module];
  if (!allowed) return false;
  return allowed.includes(role);
}
