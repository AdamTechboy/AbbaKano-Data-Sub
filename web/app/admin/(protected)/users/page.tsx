"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDate } from '@/lib/format';
import { Badge, Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface UserRow {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  status: string;
  kycStatus: string;
  referralCode: string | null;
  createdAt: string;
  balanceKobo: number;
  agentStatus: string | null;
  adminRole: string | null;
}

export default function AdminUsersPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const { data, loading, error, reload, setError } = useAdminData<{ users: UserRow[] }>(
    `/api/v1/admin/users?q=${encodeURIComponent(query)}&status=${status}`
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  async function setAccountStatus(userId: string, action: 'suspend' | 'reactivate') {
    setBusyId(userId);
    try {
      await api.patch('/api/v1/admin/users', { userId, action, reason: 'Reviewed from admin dashboard' });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold text-slate-900">Users</h1>
        <div className="flex gap-2">
          <input
            className="input w-56"
            placeholder="Search name, phone, email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && setQuery(q)}
          />
          <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="closed">Closed</option>
          </select>
          <button className="btn-secondary" onClick={() => setQuery(q)}>Search</button>
        </div>
      </div>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Customer', 'Contact', 'Balance', 'Status', 'Roles', 'Joined', 'Actions']}>
          {data?.users.map((u) => (
            <tr key={u.id} className="hover:bg-slate-50">
              <td className="table-td font-semibold text-slate-800">
                {u.fullName}
                <span className="block font-mono text-[10px] text-slate-400">{u.referralCode}</span>
              </td>
              <td className="table-td text-xs">
                {u.phone || '—'}
                <span className="block text-slate-400">{u.email || ''}</span>
              </td>
              <td className="table-td font-semibold">{formatNaira(u.balanceKobo)}</td>
              <td className="table-td"><Badge status={u.status} /></td>
              <td className="table-td text-xs">
                {u.adminRole ? <span className="font-semibold text-brand-700 capitalize">{u.adminRole.replace('_', ' ')}</span> : null}
                {u.agentStatus ? <span className="block text-slate-500">agent: {u.agentStatus}</span> : null}
                {!u.adminRole && !u.agentStatus ? <span className="text-slate-400">customer</span> : null}
              </td>
              <td className="table-td text-xs text-slate-500">{formatDate(u.createdAt)}</td>
              <td className="table-td">
                {busyId === u.id ? (
                  <span className="text-xs text-slate-400">Working…</span>
                ) : u.status === 'active' ? (
                  <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => setAccountStatus(u.id, 'suspend')}>Suspend</button>
                ) : u.status === 'suspended' ? (
                  <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setAccountStatus(u.id, 'reactivate')}>Reactivate</button>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
        {data?.users.length === 0 ? <div className="mt-3"><Alert kind="info">No users matched this search.</Alert></div> : null}
      </AdminPageState>
    </div>
  );
}
