"use client";

import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge, EmptyState, PageHeader, Spinner } from '@/components/ui/primitives';

interface Tx {
  id: string;
  reference: string;
  type: string;
  network: string | null;
  recipient: string;
  amountKobo: number;
  status: string;
  statusReason: string | null;
  token: string | null;
  units: string | null;
  createdAt: string;
}

export default function TransactionsPage() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [service, setService] = useState('');
  const [reference, setReference] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '100' });
      if (status) qs.set('status', status);
      if (service) qs.set('service', service);
      if (reference.trim()) qs.set('reference', reference.trim());
      const data = await api.get<{ transactions: Tx[] }>(`/api/v1/transactions?${qs.toString()}`);
      setTxs(data.transactions);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not load transactions.');
    } finally {
      setLoading(false);
    }
  }, [status, service, reference]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader title="Transaction history" description="Every purchase and its authoritative status." />

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="ref">Search reference</label>
          <input id="ref" className="input" placeholder="TBC-…" value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="successful">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="service">Service</label>
          <select id="service" className="input" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">All</option>
            <option value="airtime">Airtime</option>
            <option value="data">Data</option>
            <option value="electricity">Electricity</option>
            <option value="cable_tv">Cable TV</option>
            <option value="education">Education</option>
          </select>
        </div>
        <button onClick={load} className="btn-secondary">Filter</button>
      </div>

      {error ? <Alert kind="error">{error}</Alert> : null}

      {loading ? (
        <Spinner label="Loading transactions…" />
      ) : txs.length === 0 ? (
        <EmptyState title="No transactions found" description="Adjust your filters or make your first purchase." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead>
              <tr>
                <th className="table-th">Reference</th>
                <th className="table-th">Service</th>
                <th className="table-th">Recipient</th>
                <th className="table-th">Amount</th>
                <th className="table-th">Status</th>
                <th className="table-th">Date</th>
                <th className="table-th">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txs.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="table-td font-mono text-xs">{t.reference}</td>
                  <td className="table-td capitalize">{t.network ? `${t.network} ` : ''}{t.type.replace('_', ' ')}</td>
                  <td className="table-td">{t.recipient}</td>
                  <td className="table-td font-semibold">{formatNaira(t.amountKobo)}</td>
                  <td className="table-td"><Badge status={t.status} /></td>
                  <td className="table-td text-xs text-slate-500">{formatDateTime(t.createdAt)}</td>
                  <td className="table-td text-xs">
                    {t.token ? <span className="font-mono font-semibold text-emerald-700">PIN: {t.token}</span> : null}
                    {t.units ? <span className="block text-slate-500">{t.units}</span> : null}
                    {t.statusReason ? <span className="block text-slate-400">{t.statusReason}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
