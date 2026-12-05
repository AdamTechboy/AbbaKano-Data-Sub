import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminShell from '@/components/layout/admin-shell';

/**
 * Server-side administrator guard.
 * The live TBC VTU admin_roles table has user_id and role; it does not have
 * the is_active column used by the earlier repository schema. RLS limits this
 * query to active administrators through the private.is_admin() policy.
 * Fine-grained permissions remain enforced by each admin API route.
 */
export default async function AdminProtectedLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/admin/login');

  const { data: roleRow, error } = await supabase
    .from('admin_roles')
    .select('role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (error || !roleRow?.role) {
    redirect('/dashboard');
  }

  return <AdminShell role={roleRow.role}>{children}</AdminShell>;
}
