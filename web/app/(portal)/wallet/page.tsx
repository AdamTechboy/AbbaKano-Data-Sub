"use client";

import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge, EmptyState, PageHeader, Spinner } from '@/components/ui/primitives';

interface Deposit {
  reference: string;
  authorizationUrl: string;
  amountKobo: number;
}

interface OverviewTx {
  id: string;
  direction: string;
  type: string;
  amountKobo: number;
  balanceAfterKobo: number;
  reference: string;
  description: string;
  status: string;
  createdAt: string;
}

export default function WalletPage() {
  const [amount, setAmount] = useState('2000');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [txs, setTxs] = useState<OverviewTx[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [loadingTxs, setLoadingTxs] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [virtual, setVirtual] = useState<{ available: boolean; accounts: { bankName: string; accountNumber: string; accountName: string }[]; message?: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ balanceKobo: number; transactions: OverviewTx[] }>('/api/v1/wallet/overview');
      setBalance(data.balanceKobo);
      setTxs(data.transactions);
      setSetupRequired(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SETUP_REQUIRED') setSetupRequired(true);
    } finally {
      setLoadingTxs(false);
    }
  }, []);

  useEffect(() => {
    void load();
    api.get<{ available: boolean; accounts: { bankName: string; accountNumber: string; accountName: string }[]; message?: string }>('/api/v1/wallet/virtual-accounts')
      .then(setVirtual)
      .catch(() => setVirtual({ available: false, accounts: [], message: 'Virtual account funding is not configured.' }));

    // If returning from Paystack, verify the reference automatically.
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference') || params.get('trxref');
    if (reference) {
      setVerifying(true);
      api.post<{ status: string; message: string }>('/api/v1/wallet/fund/verify', { reference })
        .then((res) => {
          setVerifyMessage(res.message);
          void load();
        })
        .catch((err) => setVerifyMessage(err instanceof Error ? err.message : 'Verification failed.'))
        .finally(() => {
          setVerifying(false);
          window.history.replaceState({}, '', '/wallet');
        });
    }
  }, [load]);

  async function fund(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setVerifyMessage(null);
    const naira = Number(amount);
    if (!naira || naira < 100 || naira > 50_000) {
      setError('Enter an amount between ₦100 and ₦50,000.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.post<Deposit>('/api/v1/wallet/fund', { amount: naira * 100 });
      setDeposit(data);
      // Redirect to Paystack checkout immediately.
      window.location.href = data.authorizationUrl;
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not start payment.');
      if (err instanceof ApiClientError && err.code === 'SETUP_REQUIRED') setSetupRequired(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Wallet" description="Fund your wallet and review every movement in your account." />

      {setupRequired ? (
        <Alert kind="warning">Wallet features are unavailable until the platform database is configured. See docs/SUPABASE_SETUP.md.</Alert>
      ) : null}
      {verifyMessage ? <Alert kind="info">{verifyMessage}</Alert> : null}
      {verifying ? <Spinner label="Verifying your payment…" /> : null}

      <section className="grid gap-5 md:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-medium uppercase text-slate-500">Available balance</p>
          <p className="mt-1 text-3xl font-black text-slate-900">{balance === null ? '—' : formatNaira(balance)}</p>
          <form onSubmit={fund} className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="amount">Fund amount (₦100 – ₦50,000)</label>
              <input id="amount" type="number" className="input" min={100} max={50000} value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            {error ? <Alert kind="error">{error}</Alert> : null}
            <button type="submit" className="btn-primary w-full py-3" disabled={busy || setupRequired}>
              {busy ? 'Starting payment…' : 'Fund with Paystack'}
            </button>
            <p className="text-xs text-slate-400">
              You will be redirected to a secure Paystack checkout. This wallet credits only after server-side payment verification.
            </p>
          </form>
        </div>

        <div className="card p-5">
          <p className="text-sm font-bold text-slate-900">Bank transfer (virtual account)</p>
          {virtual === null ? (
            <p className="mt-2 text-sm text-slate-400">Checking…</p>
          ) : virtual.available && virtual.accounts.length > 0 ? (
            <div className="mt-3 space-y-2">
              {virtual.accounts.map((a) => (
                <div key={a.accountNumber} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="font-bold text-slate-800">{a.bankName}</p>
                  <p className="font-mono text-lg tracking-wide">{a.accountNumber}</p>
                  <p className="text-xs text-slate-500">{a.accountName}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2 rounded-lg border border-dashed border-slate-200 p-3">
              <p className="text-sm text-slate-500">{virtual.message || 'Not available.'}</p>
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Wallet history</h2>
        {loadingTxs ? (
          <Spinner label="Loading…" />
        ) : txs.length === 0 ? (
          <EmptyState title="No wallet movements yet" description="Fund your wallet or make a purchase to see entries here." />
        ) : (
          <div className="card divide-y divide-slate-100">
            {txs.map((t) => (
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
