"use client";

import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge, EmptyState, PageHeader, Spinner } from '@/components/ui/primitives';

interface AgentStats {
  profile: { id: string; status: string; business_name: string | null; level: { code: string; name: string } | null };
  sales: { totalSalesKobo: number; totalTransactions: number; monthSalesKobo: number };
  commissions: { totalKobo: number; pendingKobo: number; settledKobo: number };
  downlines: number;
}

interface Downline {
  id: string;
  status: string;
  created_at: string;
  full_name: string;
  phone: string;
  level_name: string;
}

interface Withdrawal {
  id: string;
  amountKobo: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: string;
  createdAt: string;
}

export default function AgentPage() {
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [downlines, setDownlines] = useState<Downline[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [notAgent, setNotAgent] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [wd, setWd] = useState({ amount: '', bankName: '', accountNumber: '', accountName: '' });
  const [wdError, setWdError] = useState<string | null>(null);
  const [wdOk, setWdOk] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.allSettled([
      api.get<AgentStats>('/api/v1/agents/me'),
      api.get<{ downlines: Downline[] }>('/api/v1/agents/downlines'),
      api.get<{ withdrawals: Withdrawal[] }>('/api/v1/withdrawals'),
    ]).then(([s, d, w]) => {
      if (s.status === 'fulfilled') setStats(s.value);
      else if (s.reason instanceof ApiClientError && s.reason.code === 'NOT_FOUND') setNotAgent(true);
      if (d.status === 'fulfilled') setDownlines(d.value.downlines);
      if (w.status === 'fulfilled') setWithdrawals(w.value.withdrawals);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    setApplyError(null);
    setApplying(true);
    try {
      await api.post('/api/v1/agents/apply', { businessName });
      void load();
    } catch (err) {
      setApplyError(err instanceof ApiClientError ? err.message : 'Application failed.');
    } finally {
      setApplying(false);
    }
  }

  async function submitWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setWdError(null);
    setWdOk(null);
    try {
      const res = await api.post<{ message: string }>('/api/v1/withdrawals', {
        amount: Number(wd.amount) * 100,
        bankName: wd.bankName,
        accountNumber: wd.accountNumber,
        accountName: wd.accountName,
      });
      setWdOk(res.message);
      setWd({ amount: '', bankName: '', accountNumber: '', accountName: '' });
      setShowWithdraw(false);
      void load();
    } catch (err) {
      setWdError(err instanceof ApiClientError ? err.message : 'Withdrawal request failed.');
    }
  }

  if (loading) return <Spinner label="Loading agent dashboard…" />;

  if (notAgent || !stats) {
    return (
      <div className="space-y-6">
        <PageHeader title="Agent programme" description="Apply to become an AbbaKano agent and earn on every sale." />
        <div className="card mx-auto max-w-md p-6">
          <h2 className="text-base font-bold text-slate-900">Agent application</h2>
          <p className="mt-1 text-sm text-slate-500">
            Agents get dedicated pricing and commissions configured by the administrator. Applications are reviewed before approval.
          </p>
          {applyError ? <div className="mt-3"><Alert kind="error">{applyError}</Alert></div> : null}
          <form onSubmit={apply} className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="biz">Business / shop name</label>
              <input id="biz" className="input" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={applying}>
              {applying ? 'Submitting…' : 'Submit application'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingProfile = stats.profile.status !== 'approved';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agent dashboard"
        description={stats.profile.business_name || undefined}
        actions={
          !pendingProfile ? (
            <button onClick={() => setShowWithdraw((s) => !s)} className="btn-primary">Request withdrawal</button>
          ) : undefined
        }
      />

      {pendingProfile ? (
        <Alert kind="warning">
          Your agent account is <strong>{stats.profile.status}</strong>. The administrator reviews applications — sales
          pricing and commissions unlock after approval.
        </Alert>
      ) : null}

      {wdOk ? <Alert kind="success">{wdOk}</Alert> : null}

      {showWithdraw ? (
        <div className="card mx-auto max-w-md p-5">
          <h2 className="text-base font-bold text-slate-900">Withdrawal request</h2>
          {wdError ? <div className="mt-3"><Alert kind="error">{wdError}</Alert></div> : null}
          <form onSubmit={submitWithdrawal} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="wamount">Amount (₦)</label>
                <input id="wamount" type="number" className="input" value={wd.amount} onChange={(e) => setWd({ ...wd, amount: e.target.value })} required />
              </div>
              <div>
                <label className="label" htmlFor="wbank">Bank</label>
                <input id="wbank" className="input" value={wd.bankName} onChange={(e) => setWd({ ...wd, bankName: e.target.value })} required />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="wacct">Account number</label>
              <input id="wacct" className="input" inputMode="numeric" maxLength={10} value={wd.accountNumber} onChange={(e) => setWd({ ...wd, accountNumber: e.target.value.replace(/\D/g, '') })} required />
            </div>
            <div>
              <label className="label" htmlFor="wname">Account name</label>
              <input id="wname" className="input" value={wd.accountName} onChange={(e) => setWd({ ...wd, accountName: e.target.value })} required />
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={() => setShowWithdraw(false)}>Cancel</button>
              <button type="submit" className="btn-primary flex-1">Submit request</button>
            </div>
          </form>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Level</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{stats.profile.level?.name || '—'}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Total sales</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatNaira(stats.sales.totalSalesKobo)}</p>
          <p className="text-xs text-slate-400">{stats.sales.totalTransactions} successful orders</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">This month</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatNaira(stats.sales.monthSalesKobo)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Commissions</p>
          <p className="mt-1 text-lg font-bold text-emerald-600">{formatNaira(stats.commissions.settledKobo)}</p>
          <p className="text-xs text-amber-600">{formatNaira(stats.commissions.pendingKobo)} pending approval</p>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Sub-agents ({downlines.length})</h2>
          {downlines.length === 0 ? (
            <EmptyState title="No sub-agents yet" description="Approved agents can manage downline agents assigned by the administrator." />
          ) : (
            <div className="card divide-y divide-slate-100">
              {downlines.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{d.full_name}</p>
                    <p className="text-xs text-slate-400">{d.level_name} · joined {formatDateTime(d.created_at)}</p>
                  </div>
                  <Badge status={d.status} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Withdrawal requests</h2>
          {withdrawals.length === 0 ? (
            <EmptyState title="No withdrawals" description="Request a payout from your wallet balance." />
          ) : (
            <div className="card divide-y divide-slate-100">
              {withdrawals.map((w) => (
                <div key={w.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-slate-800">{formatNaira(w.amountKobo)}</p>
                    <p className="text-xs text-slate-400">{w.bankName} · {w.accountNumber} · {formatDateTime(w.createdAt)}</p>
                  </div>
                  <Badge status={w.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
