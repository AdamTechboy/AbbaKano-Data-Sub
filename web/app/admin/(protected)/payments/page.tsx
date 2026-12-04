"use client";

import { formatNaira, formatDateTime } from '@/lib/format';
import { Badge, Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface PaymentsData {
  deposits: { id: string; reference: string; customerName: string; customerPhone: string; amountKobo: number; feesKobo: number; status: string; creditedAt: string | null; createdAt: string }[];
  webhookEvents: { id: number; provider: string; event_id: string; processed_at: string | null; created_at: string }[];
}

export default function AdminPaymentsPage() {
  const { data, loading, error } = useAdminData<PaymentsData>('/api/v1/admin/payments');

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Payments &amp; wallet deposits</h1>
      <AdminPageState loading={loading} error={error}>
        <h2 className="mb-2 text-sm font-bold uppercase text-slate-500">Deposit intents</h2>
        <AdminTable headers={['Reference', 'Customer', 'Amount', 'Fees', 'Status', 'Credited at', 'Created']}>
          {data?.deposits.map((d) => (
            <tr key={d.id} className="hover:bg-slate-50">
              <td className="table-td font-mono text-xs">{d.reference}</td>
              <td className="table-td">
                <p className="font-semibold">{d.customerName}</p>
                <p className="text-xs text-slate-400">{d.customerPhone}</p>
              </td>
              <td className="table-td font-semibold">{formatNaira(d.amountKobo)}</td>
              <td className="table-td text-xs text-slate-500">{formatNaira(d.feesKobo)}</td>
              <td className="table-td"><Badge status={d.status} /></td>
              <td className="table-td text-xs text-slate-500">{d.creditedAt ? formatDateTime(d.creditedAt) : '—'}</td>
              <td className="table-td text-xs text-slate-500">{formatDateTime(d.createdAt)}</td>
            </tr>
          ))}
        </AdminTable>

        <h2 className="mb-2 mt-6 text-sm font-bold uppercase text-slate-500">Webhook event log (deduplicated)</h2>
        {data?.webhookEvents.length === 0 ? (
          <Alert kind="info">No webhook events received yet. Configure the Paystack webhook URL to https://your-domain/api/v1/webhooks/paystack.</Alert>
        ) : (
          <AdminTable headers={['Provider', 'Event', 'Processed', 'Received']}>
            {data?.webhookEvents.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="table-td capitalize">{e.provider}</td>
                <td className="table-td font-mono text-xs">{e.event_id}</td>
                <td className="table-td text-xs">{e.processed_at ? formatDateTime(e.processed_at) : <Badge status="pending" />}</td>
                <td className="table-td text-xs text-slate-500">{formatDateTime(e.created_at)}</td>
              </tr>
            ))}
          </AdminTable>
        )}
      </AdminPageState>
    </div>
  );
}
