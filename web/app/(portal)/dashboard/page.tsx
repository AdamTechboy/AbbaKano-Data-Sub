"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge, EmptyState, Spinner } from '@/components/ui/primitives';

/**
 * Dashboard: wallet balance, quick services, recent transactions.
 * The pending badge reflects real backend status — pending transactions are
 * never displayed as successful.
 */
interface Overview {
  balanceKobo: number;
  pendingTransactions: number;
  referralEarningsKobo: number;
  commissionEarningsKobo: number;
  transactions: {
    id: string;
    direction: string;
    type: string;
    amountKobo: number;
    reference: string;
    description: string;
    status: string;
    createdAt: string;
  }[];
}

const QUICK = [
  { href: '/data', label: 'Buy Data', emoji: '📶' },
  { href: '/airtime', label: 'Airtime', emoji: '📱' },
  { href: '/electricity', label: 'Electricity', emoji: '⚡' },
  { href: '/tv', label: 'Cable TV', emoji: '📺' },
  { href: '/education', label: 'Exam PINs', emoji: '🎓' },
  { href: '/wallet', label: 'Fund Wallet', emoji: '💳' },
];

export default function DashboardPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.get<Overview>('/api/v1/wallet/overview');
      setOverview(data);
      setSetupRequired(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SETUP_REQUIRED') {
        setSetupRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not load your wallet.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="space-y-6">
      {setupRequired ? (
        <Alert kind="warning">
          The platform database is not connected yet. You can browse, but wallet features stay unavailable until the
          administrator completes Supabase setup (see docs/SUPABASE_SETUP.md).
        </Alert>
      ) : null}

      {/* Balance card */}
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 p-6 text-white shadow-card">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-brand-100">Wallet balance</p>
            <p className="mt-1 text-4xl font-black tracking-tight">
              {loading ? '₦ …' : overview ? formatNaira(overview.balanceKobo) : '₦ 0.00'}
            </p>
          </div>
          {overview && overview.pendingTransactions > 0 ? (
            <span className="rounded-full bg-amber-400/90 px-3 py-1 text-xs font-bold text-amber-950">
              {overview.pendingTransactions} pending
            </span>
          ) : null}
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <a href="/wallet" className="btn bg-white px-4 py-2 text-sm font-bold text-brand-700 hover:bg-brand-50">+ Fund wallet</a>
          <a href="/data" className="btn border border-white/40 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">Buy data</a>
          <a href="/transactions" className="btn border border-white/40 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">History</a>
        </div>
      </section>

      {/* Quick services */}
      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Quick services</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {QUICK.map((q) => (
            <a key={q.href} href={q.href} className="card flex flex-col items-center gap-1.5 p-4 text-center transition-shadow hover:shadow-lg">
              <span className="text-2xl">{q.emoji}</span>
              <span className="text-xs font-semibold text-slate-700">{q.label}</span>
            </a>
          ))}
        </div>
      </section>

      {/* Earnings */}
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Referral earnings</p>
          <p className="mt-1 text-xl font-bold text-emerald-600">
            {overview ? formatNaira(overview.referralEarningsKobo) : '—'}
          </p>
          <a href="/referrals" className="mt-1 inline-block text-xs font-semibold text-brand-600 hover:underline">View referral dashboard →</a>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Agent commissions</p>
          <p className="mt-1 text-xl font-bold text-emerald-600">
            {overview ? formatNaira(overview.commissionEarningsKobo) : '—'}
          </p>
          <a href="/agent" className="mt-1 inline-block text-xs font-semibold text-brand-600 hover:underline">Open agent dashboard →</a>
        </div>
      </section>

      {/* Recent activity */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Recent activity</h2>
          <a href="/transactions" className="text-xs font-semibold text-brand-600 hover:underline">See all</a>
        </div>
        {error ? <Alert kind="error">{error}</Alert> : null}
        {!overview && loading ? (
          <Spinner label="Loading transactions…" />
        ) : overview && overview.transactions.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            description="Fund your wallet and make your first purchase to see it here."
            action={<a href="/wallet" className="btn-primary">Fund wallet</a>}
          />
        ) : (
          <div className="card divide-y divide-slate-100">
            {overview?.transactions.slice(0, 8).map((t) => (
              <div key={t.id} className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold capitalize text-slate-800">{t.description}</p>
                  <p className="text-xs text-slate-400">{formatDateTime(t.createdAt)} · {t.reference}</p>
                </div>
                <div className="ml-3 text-right">
                  <p className={`text-sm font-bold ${t.direction === 'credit' ? 'text-emerald-600' : 'text-slate-800'}`}>
                    {t.direction === 'credit' ? '+' : '−'}{formatNaira(t.amountKobo)}
                  </p>
                  <Badge status={t.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
