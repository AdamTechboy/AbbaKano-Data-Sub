import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminShell from '@/components/layout/admin-shell';

/**
 * Administrator area guard — server-side, as promised on the admin login page.
 *  1. requires a signed-in session (middleware already redirects anonymous users)
 *  2. verifies an ACTIVE row in admin_roles via RLS (non-admins see nothing)
 *  3. renders the role-aware admin shell
 *
 * Fine-grained per-module permissions (which admin may open pricing, etc.) are
 * enforced by every /api/v1/admin/* route handler with requireAdmin(); this
 * layout only guarantees the person is an administrator at all.
 */
export default async function AdminProtectedLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: roleRow } = await supabase
    .from('admin_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  if (!roleRow?.role) {
    // Signed in, but not an administrator — send back to the customer portal.
    redirect('/dashboard');
  }

  return <AdminShell role={roleRow.role}>{children}</AdminShell>;
}
