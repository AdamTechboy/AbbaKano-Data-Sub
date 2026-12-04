"use client";

import { useState } from 'react';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface LogRow {
  id: number;
  actor_name: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export default function AdminAuditPage() {
  const [action, setAction] = useState('');
  const [query, setQuery] = useState('');
  const { data, loading, error } = useAdminData<{ logs: LogRow[] }>(
    `/api/v1/admin/audit-logs?action=${encodeURIComponent(query)}&limit=150`
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold text-slate-900">Audit logs</h1>
        <div className="flex gap-2">
          <input
            className="input w-56"
            placeholder="Filter by action (e.g. admin.)"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && setQuery(action)}
          />
          <button className="btn-secondary" onClick={() => setQuery(action)}>Filter</button>
        </div>
      </div>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Time', 'Actor', 'Action', 'Entity', 'Details', 'IP']}>
          {data?.logs.map((l) => (
            <tr key={l.id} className="hover:bg-slate-50">
              <td className="table-td whitespace-nowrap text-xs text-slate-500">{formatDateTime(l.created_at)}</td>
              <td className="table-td text-xs font-semibold">{l.actor_name || l.actor_user_id?.slice(0, 8) || 'system'}</td>
              <td className="table-td"><Badge status={l.action.includes('fail') ? 'failed' : l.action.includes('admin') ? 'pending' : 'active'}>{l.action}</Badge></td>
              <td className="table-td text-xs">{l.entity_type}{l.entity_id ? <span className="block font-mono text-[10px] text-slate-400">{l.entity_id.slice(0, 18)}</span> : null}</td>
              <td className="table-td max-w-xs truncate text-[11px] text-slate-500">
                {l.metadata ? JSON.stringify(l.metadata).slice(0, 120) : '—'}
              </td>
              <td className="table-td font-mono text-[10px] text-slate-400">{l.ip_address || '—'}</td>
            </tr>
          ))}
        </AdminTable>
      </AdminPageState>
    </div>
  );
}
