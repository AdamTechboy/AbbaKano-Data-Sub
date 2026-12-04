"use client";

import { formatNaira } from '@/lib/format';
import { Badge, StatCard, Alert } from '@/components/ui/primitives';
import { AdminPageState, useAdminData } from '@/components/admin/shared';

interface Stats {
  users: { total: number; active: number; suspended: number };
  agents: { total: number; active: number; pendingApproval: number };
  wallet: { totalBalanceKobo: number };
  transactions: { total: number; successful: number; pending: number; failed: number; volumeKobo: number };
  commissions: { totalKobo: number; pendingKobo: number };
  referralRewardsKobo: number;
  deposits: { successfulCount: number; totalKobo: number };
  withdrawals: { pendingCount: number; pendingKobo: number };
  dailyActivity: { day: string; count: number; volumeKobo: number }[];
  recentTransactions: { id: string; reference: string; type: string; amountKobo: number; status: string; createdAt: string; customerName: string }[];
}

export default function AdminDashboardPage() {
  const { data, loading, error } = useAdminData<Stats>('/api/v1/admin/stats');

  const maxVolume = Math.max(1, ...(data?.dailyActivity.map((d) => d.volumeKobo) ?? [1]));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Platform overview</h1>
      <AdminPageState loading={loading} error={error}>
        {data ? (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Customers" value={data.users.total} hint={`${data.users.active} active · ${data.users.suspended} suspended`} />
              <StatCard label="Agents" value={data.agents.total} hint={`${data.agents.active} approved · ${data.agents.pendingApproval} pending`} />
              <StatCard label="Wallet balances" value={formatNaira(data.wallet.totalBalanceKobo, { compact: true })} hint="Across all customers" />
              <StatCard label="Transaction volume" value={formatNaira(data.transactions.volumeKobo, { compact: true })} hint={`${data.transactions.successful} successful`} />
              <StatCard label="Pending transactions" value={data.transactions.pending} tone={data.transactions.pending > 0 ? 'warning' : 'default'} hint="Awaiting provider confirmation" />
              <StatCard label="Failed transactions" value={data.transactions.failed} tone={data.transactions.failed > 0 ? 'danger' : 'default'} />
              <StatCard label="Commissions" value={formatNaira(data.commissions.totalKobo, { compact: true })} hint={`${formatNaira(data.commissions.pendingKobo)} pending`} />
              <StatCard label="Referral rewards" value={formatNaira(data.referralRewardsKobo, { compact: true })} hint={`${data.withdrawals.pendingCount} withdrawal requests pending`} />
            </section>

            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Daily volume (14 days)</h2>
              <div className="mt-4 flex h-36 items-end gap-1.5">
                {data.dailyActivity.length === 0 ? (
                  <p className="text-sm text-slate-400">No activity yet.</p>
                ) : (
                  data.dailyActivity.map((d) => (
                    <div key={d.day} className="group relative flex-1" title={`${d.day}: ${formatNaira(d.volumeKobo)}`}>
                      <div
                        className="w-full rounded-t bg-brand-500 transition-colors group-hover:bg-brand-600"
                        style={{ height: `${Math.max(4, (d.volumeKobo / maxVolume) * 130)}px` }}
                      />
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="card">
              <h2 className="px-4 pt-4 text-sm font-bold text-slate-900">Recent transactions</h2>
              <div className="mt-2 divide-y divide-slate-100">
                {data.recentTransactions.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-slate-400">No transactions yet.</p>
                ) : (
                  data.recentTransactions.map((t) => (
                    <div key={t.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold capitalize text-slate-800">{t.type.replace('_', ' ')} — {t.customerName}</p>
                        <p className="font-mono text-xs text-slate-400">{t.reference}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold">{formatNaira(t.amountKobo)}</span>
                        <Badge status={t.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        ) : (
          <Alert kind="info">No statistics available yet.</Alert>
        )}
      </AdminPageState>
    </div>
  );
}
