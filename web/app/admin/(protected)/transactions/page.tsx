"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface AdminTx {
  id: string;
  reference: string;
  type: string;
  customerName: string;
  customerPhone: string;
  recipient: string;
  amountKobo: number;
  status: string;
  statusReason: string | null;
  providerCode: string | null;
  providerReference: string | null;
  providerResponse: unknown;
  refundedAt: string | null;
  createdAt: string;
  completedAt: string | null;
}

export default function AdminTransactionsPage() {
  const [reference, setReference] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [service, setService] = useState('');
  const { data, loading, error, reload, setError } = useAdminData<{ transactions: AdminTx[] }>(
    `/api/v1/admin/transactions?reference=${encodeURIComponent(query)}&status=${status}&service=${service}`
  );
  const [selected, setSelected] = useState<AdminTx | null>(null);
  const [busyRef, setBusyRef] = useState<string | null>(null);

  async function refund(tx: AdminTx) {
    if (!window.confirm(`Manually refund ${formatNaira(tx.amountKobo)} for ${tx.reference}? Only do this for transactions that failed at the provider.`)) return;
    setBusyRef(tx.reference);
    try {
      await api.patch('/api/v1/admin/transactions', { reference: tx.reference, reason: 'Manual admin refund' });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Refund failed.');
    } finally {
      setBusyRef(null);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Transactions</h1>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-48 flex-1">
          <label className="label">Reference / provider ref</label>
          <input className="input" placeholder="Search…" value={reference} onChange={(e) => setReference(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setQuery(reference)} />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="successful">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <div>
          <label className="label">Service</label>
          <select className="input w-36" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">All</option>
            {['airtime', 'data', 'electricity', 'cable_tv', 'education'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <button className="btn-secondary" onClick={() => setQuery(reference)}>Filter</button>
      </div>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Reference', 'Customer', 'Service', 'Recipient', 'Amount', 'Status', 'Date', 'Actions']}>
          {data?.transactions.map((t) => (
            <tr key={t.id} className="hover:bg-slate-50">
              <td className="table-td font-mono text-xs">{t.reference}</td>
              <td className="table-td">
                <p className="font-semibold">{t.customerName}</p>
                <p className="text-xs text-slate-400">{t.customerPhone}</p>
              </td>
              <td className="table-td capitalize">{t.type.replace('_', ' ')}</td>
              <td className="table-td text-xs">{t.recipient}</td>
              <td className="table-td font-semibold">{formatNaira(t.amountKobo)}</td>
              <td className="table-td"><Badge status={t.status} /></td>
              <td className="table-td text-xs text-slate-500">{formatDateTime(t.createdAt)}</td>
              <td className="table-td">
                <div className="flex gap-1.5">
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setSelected(t)}>Inspect</button>
                  {t.status === 'failed' && !t.refundedAt ? (
                    busyRef === t.reference ? <span className="text-xs text-slate-400">…</span> : (
                      <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => refund(t)}>Refund</button>
                    )
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>

        {selected ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setSelected(null)}>
            <div className="card max-h-[85vh] w-full max-w-2xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Transaction {selected.reference}</h2>
                <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setSelected(null)}>Close</button>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Customer</dt><dd className="font-semibold">{selected.customerName} ({selected.customerPhone})</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Amount</dt><dd className="font-semibold">{formatNaira(selected.amountKobo)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><Badge status={selected.status} /></dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Provider</dt><dd className="font-semibold">{selected.providerCode || '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Provider reference</dt><dd className="font-mono text-xs">{selected.providerReference || '—'}</dd></div>
                {selected.statusReason ? <div className="flex justify-between"><dt className="text-slate-500">Status reason</dt><dd className="text-xs">{selected.statusReason}</dd></div> : null}
                {selected.refundedAt ? <div className="flex justify-between"><dt className="text-slate-500">Refunded</dt><dd className="text-xs">{formatDateTime(selected.refundedAt)}</dd></div> : null}
              </dl>
              <div className="mt-4">
                <p className="text-xs font-bold uppercase text-slate-500">Provider response</p>
                <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] text-slate-200">
                  {selected.providerResponse ? JSON.stringify(selected.providerResponse, null, 2) : 'No response stored yet.'}
                </pre>
              </div>
            </div>
          </div>
        ) : null}
      </AdminPageState>
    </div>
  );
}
