"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatNaira } from '@/lib/format';

const CUSTOMER_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: '🏠' },
  { href: '/data', label: 'Data', icon: '📶' },
  { href: '/airtime', label: 'Airtime', icon: '📱' },
  { href: '/electricity', label: 'Electricity', icon: '⚡' },
  { href: '/tv', label: 'Cable TV', icon: '📺' },
  { href: '/education', label: 'Exam PINs', icon: '🎓' },
  { href: '/wallet', label: 'Wallet', icon: '💳' },
  { href: '/transactions', label: 'History', icon: '🧾' },
  { href: '/referrals', label: 'Referrals', icon: '🎁' },
  { href: '/agent', label: 'Agent', icon: '🤝' },
  { href: '/profile', label: 'Profile', icon: '⚙️' },
];

export default function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [balance, setBalance] = useState<number | null>(null);
  const [name, setName] = useState<string>('');

  useEffect(() => {
    let alive = true;
    fetch('/api/v1/wallet/overview')
      .then((r) => r.json())
      .then((p) => {
        if (alive && p?.success) {
          setBalance(p.data.balanceKobo);
        }
      })
      .catch(() => {});
    fetch('/api/v1/profile')
      .then((r) => r.json())
      .then((p) => {
        if (alive && p?.success) setName((p.data.fullName || 'Account').split(' ')[0]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pathname]);

  async function signOut() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-xs font-black text-white">TBC</span>
            <span className="text-base font-extrabold text-slate-900">TBC VTU</span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden rounded-lg bg-brand-50 px-3.5 py-1.5 text-sm sm:block">
              <span className="text-xs text-brand-700">Balance: </span>
              <span className="font-bold text-brand-800">{balance === null ? '…' : formatNaira(balance)}</span>
            </div>
            <span className="hidden text-sm font-medium text-slate-600 md:block">{name}</span>
            <button onClick={signOut} className="btn-secondary px-3 py-1.5 text-xs">Sign out</button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6">
        {/* Sidebar (desktop) */}
        <aside className="hidden w-52 shrink-0 md:block">
          <nav className="card sticky top-20 p-2">
            {CUSTOMER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive(link.href) ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{link.icon}</span>
                {link.label}
              </Link>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="min-w-0 flex-1 pb-20 md:pb-6">{children}</main>
      </div>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <div className="grid grid-cols-5">
          {CUSTOMER_LINKS.slice(0, 5).map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
                isActive(link.href) ? 'text-brand-600' : 'text-slate-500'
              }`}
            >
              <span className="text-base">{link.icon}</span>
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
