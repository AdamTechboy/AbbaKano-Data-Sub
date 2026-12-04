"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDateTime } from '@/lib/format';
import { Alert, Badge } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface WithdrawalRow {
  id: string;
  customerName: string;
  customerPhone: string;
  amountKobo: number;
  walletBalanceKobo: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  note: string | null;
  status: string;
  reviewedAt: string | null;
  payoutReference: string | null;
  createdAt: string;
}

export default function AdminWithdrawalsPage() {
  const [statusFilter, setStatusFilter] = useState('pending');
  const { data, loading, error, reload, setError } = useAdminData<{ withdrawals: WithdrawalRow[] }>(
    `/api/v1/admin/withdrawals${statusFilter ? `?status=${statusFilter}` : ''}`
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payoutRef, setPayoutRef] = useState<Record<string, string>>({});

  async function act(id: string, action: 'approve' | 'reject' | 'mark_paid') {
    setBusyId(id);
    try {
      await api.patch('/api/v1/admin/withdrawals', {
        id,
        action,
        payoutReference: action === 'mark_paid' ? payoutRef[id] || undefined : undefined,
      });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Withdrawal requests</h1>
        <select className="input w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="paid">Paid</option>
          <option value="rejected">Rejected</option>
          <option value="">All</option>
        </select>
      </div>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Requester', 'Amount', 'Bank details', 'Wallet balance', 'Status', 'Requested', 'Actions']}>
          {data?.withdrawals.map((w) => (
            <tr key={w.id} className="align-top hover:bg-slate-50">
              <td className="table-td">
                <p className="font-semibold text-slate-800">{w.customerName}</p>
                <p className="text-xs text-slate-400">{w.customerPhone}</p>
              </td>
              <td className="table-td font-bold">{formatNaira(w.amountKobo)}</td>
              <td className="table-td text-xs">
                <p className="font-semibold">{w.bankName}</p>
                <p className="font-mono">{w.accountNumber}</p>
                <p className="text-slate-400">{w.accountName}</p>
              </td>
              <td className="table-td text-xs">{formatNaira(w.walletBalanceKobo)}</td>
              <td className="table-td"><Badge status={w.status} /></td>
              <td className="table-td text-xs text-slate-500">{formatDateTime(w.createdAt)}</td>
              <td className="table-td">
                {busyId === w.id ? (
                  <span className="text-xs text-slate-400">Working…</span>
                ) : w.status === 'pending' ? (
                  <div className="flex gap-1.5">
                    <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => act(w.id, 'approve')}>Approve &amp; debit</button>
                    <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => act(w.id, 'reject')}>Reject</button>
                  </div>
                ) : w.status === 'approved' ? (
                  <div className="flex flex-col gap-1.5">
                    <input
                      className="input w-40 py-1.5 text-xs"
                      placeholder="Payout reference"
                      value={payoutRef[w.id] ?? ''}
                      onChange={(e) => setPayoutRef({ ...payoutRef, [w.id]: e.target.value })}
                    />
                    <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => act(w.id, 'mark_paid')}>Mark paid</button>
                    <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => act(w.id, 'reject')}>Reject (refund)</button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">{w.payoutReference || '—'}</span>
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
        {data?.withdrawals.length === 0 ? <div className="mt-3"><Alert kind="info">No requests with this status.</Alert></div> : null}
      </AdminPageState>
    </div>
  );
}
