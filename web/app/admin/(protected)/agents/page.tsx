"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { Badge, Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface AgentRow {
  id: string;
  user_id: string;
  status: string;
  business_name: string | null;
  business_address: string | null;
  created_at: string;
  full_name: string;
  phone: string;
  email: string | null;
  level_code: string;
  level_name: string;
  parent_name: string | null;
}

interface Levels {
  agents: AgentRow[];
  levels: { id: string; code: string; name: string; rank: number; is_active: boolean }[];
  possibleParents: { id: string; user_id: string; full_name: string }[];
}

export default function AdminAgentsPage() {
  const [statusFilter, setStatusFilter] = useState('pending');
  const { data, loading, error, reload, setError } = useAdminData<Levels>(
    `/api/v1/admin/agents${statusFilter ? `?status=${statusFilter}` : ''}`
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [levelChoice, setLevelChoice] = useState<Record<string, string>>({});
  const [parentChoice, setParentChoice] = useState<Record<string, string>>({});

  async function act(agentProfileId: string, body: Record<string, unknown>) {
    setBusyId(agentProfileId);
    try {
      await api.patch('/api/v1/admin/agents', { agentProfileId, ...body });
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
        <h1 className="text-xl font-bold text-slate-900">Agents &amp; resellers</h1>
        <select className="input w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="pending">Pending approval</option>
          <option value="approved">Approved</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
          <option value="">All</option>
        </select>
      </div>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Agent', 'Level', 'Parent', 'Status', 'Applied', 'Actions']}>
          {data?.agents.map((a) => (
            <tr key={a.id} className="align-top hover:bg-slate-50">
              <td className="table-td">
                <p className="font-semibold text-slate-800">{a.full_name}</p>
                <p className="text-xs text-slate-500">{a.business_name}</p>
                <p className="text-xs text-slate-400">{a.phone}</p>
              </td>
              <td className="table-td">
                <select
                  className="input w-36 py-1.5 text-xs"
                  value={levelChoice[a.id] ?? a.level_code}
                  onChange={(e) => setLevelChoice({ ...levelChoice, [a.id]: e.target.value })}
                >
                  {data.levels.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
                <button
                  className="mt-1.5 text-[11px] font-semibold text-brand-600 hover:underline"
                  onClick={() => act(a.id, { action: 'set_level', levelId: levelChoice[a.id] })}
                >
                  Save level
                </button>
              </td>
              <td className="table-td">
                <select
                  className="input w-40 py-1.5 text-xs"
                  value={parentChoice[a.id] ?? ''}
                  onChange={(e) => setParentChoice({ ...parentChoice, [a.id]: e.target.value })}
                >
                  <option value="">{a.parent_name ? a.parent_name : 'No parent'}</option>
                  {data.possibleParents.filter((p) => p.id !== a.id).map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name}</option>
                  ))}
                </select>
                <button
                  className="mt-1.5 text-[11px] font-semibold text-brand-600 hover:underline"
                  onClick={() => act(a.id, { action: 'set_parent', parentAgentProfileId: parentChoice[a.id] || null })}
                >
                  Save parent
                </button>
              </td>
              <td className="table-td"><Badge status={a.status} /></td>
              <td className="table-td text-xs text-slate-500">{formatDate(a.created_at)}</td>
              <td className="table-td">
                {busyId === a.id ? (
                  <span className="text-xs text-slate-400">Working…</span>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {a.status !== 'approved' ? (
                      <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => act(a.id, { action: 'approve' })}>Approve</button>
                    ) : (
                      <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => act(a.id, { action: 'suspend' })}>Suspend</button>
                    )}
                    {a.status === 'pending' ? (
                      <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => act(a.id, { action: 'reject' })}>Reject</button>
                    ) : null}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
        {data?.agents.length === 0 ? <div className="mt-3"><Alert kind="info">No agents with this status.</Alert></div> : null}
      </AdminPageState>
    </div>
  );
}
