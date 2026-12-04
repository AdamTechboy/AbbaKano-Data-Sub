"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const MODULES = [
  { href: '/admin/dashboard', label: 'Overview', roles: ['super_admin', 'admin', 'support', 'finance'] },
  { href: '/admin/users', label: 'Users', roles: ['super_admin', 'admin', 'support'] },
  { href: '/admin/agents', label: 'Agents', roles: ['super_admin', 'admin', 'support'] },
  { href: '/admin/catalog', label: 'Catalogue', roles: ['super_admin', 'admin'] },
  { href: '/admin/pricing', label: 'Pricing', roles: ['super_admin', 'admin'] },
  { href: '/admin/commissions', label: 'Commissions', roles: ['super_admin', 'admin', 'finance'] },
  { href: '/admin/referrals', label: 'Referrals', roles: ['super_admin', 'admin', 'support'] },
  { href: '/admin/transactions', label: 'Transactions', roles: ['super_admin', 'admin', 'support', 'finance'] },
  { href: '/admin/payments', label: 'Payments', roles: ['super_admin', 'admin', 'finance'] },
  { href: '/admin/withdrawals', label: 'Withdrawals', roles: ['super_admin', 'admin', 'finance'] },
  { href: '/admin/settings', label: 'Settings', roles: ['super_admin', 'admin'] },
  { href: '/admin/audit', label: 'Audit logs', roles: ['super_admin', 'admin', 'finance'] },
];

export default function AdminShell({ role, children }: { role: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function signOut() {
    await supabase.auth.signOut();
    router.push('/admin/login');
    router.refresh();
  }

  const visible = MODULES.filter((m) => m.roles.includes(role));

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 transform bg-slate-900 text-white transition-transform lg:static lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-xs font-black">TBC</span>
          <div>
            <p className="text-sm font-extrabold leading-tight">TECHBOYCOPY Admin</p>
            <p className="text-[11px] capitalize text-slate-400">{role.replace('_', ' ')}</p>
          </div>
        </div>
        <nav className="mt-2 space-y-0.5 px-3 pb-6">
          {visible.map((m) => {
            const active = pathname === m.href;
            return (
              <Link
                key={m.href}
                href={m.href}
                className={`block rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {m.label}
              </Link>
            );
          })}
          <div className="mt-4 border-t border-slate-800 pt-4">
            <Link href="/dashboard" className="block rounded-lg px-3.5 py-2.5 text-sm text-slate-400 hover:bg-slate-800">
              ← Customer portal
            </Link>
            <button onClick={signOut} className="mt-1 block w-full rounded-lg px-3.5 py-2.5 text-left text-sm text-red-400 hover:bg-slate-800">
              Sign out
            </button>
          </div>
        </nav>
      </aside>

      {open ? <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} /> : null}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(true)} className="btn-secondary px-3 py-1.5 text-xs">☰ Menu</button>
          <span className="text-sm font-bold">Admin</span>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
