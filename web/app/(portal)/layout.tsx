import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PortalShell from '@/components/layout/portal-shell';

/**
 * Authenticated customer portal shell. Admin role checks are enforced by the
 * backend APIs; this layout only guarantees a signed-in session.
 */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');
  return <PortalShell>{children}</PortalShell>;
}
