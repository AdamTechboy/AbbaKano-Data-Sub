"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDate } from '@/lib/format';
import { Badge, Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface CommissionData {
  rules: { id: string; name: string; applies_to: string; calc_type: string; value: string; settlement_mode: string; service_type: string | null; is_active: boolean; level_name: string | null; product_name: string | null }[];
  entries: { id: string; rule_name: string; beneficiary_name: string; beneficiary_phone: string; transaction_reference: string; transaction_type: string; amount_kobo: string; status: string; created_at: string }[];
  levels: { id: string; name: string }[];
  products: { id: string; name: string }[];
}

export default function AdminCommissionsPage() {
  const [tab, setTab] = useState<'entries' | 'rules'>('entries');
  const { data, loading, error, reload, setError } = useAdminData<CommissionData>('/api/v1/admin/commissions');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', appliesTo: 'buyer_agent', calcType: 'percentage', value: '2', settlementMode: 'instant', serviceType: '', productId: '', agentLevelId: '' });

  async function entryAction(entryId: string, action: 'settle' | 'reverse') {
    setBusyId(entryId);
    try {
      await api.post('/api/v1/admin/commissions', { action, entryId });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function createRule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/api/v1/admin/commissions', { action: 'create', ...form, value: Number(form.value) });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Create failed.');
    }
  }

  async function toggleRule(ruleId: string, isActive: boolean) {
    try {
      await api.post('/api/v1/admin/commissions', { action: 'update', id: ruleId, isActive: !isActive });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Commission management</h1>
        <div className="flex gap-2">
          <button className={tab === 'entries' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('entries')}>Entries</button>
          <button className={tab === 'rules' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('rules')}>Rules</button>
        </div>
      </div>

      <AdminPageState loading={loading} error={error}>
        {tab === 'entries' ? (
          <AdminTable headers={['Beneficiary', 'Rule', 'Transaction', 'Amount', 'Status', 'Date', 'Actions']}>
            {data?.entries.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="table-td">
                  <p className="font-semibold text-slate-800">{e.beneficiary_name}</p>
                  <p className="text-xs text-slate-400">{e.beneficiary_phone}</p>
                </td>
                <td className="table-td text-xs">{e.rule_name}</td>
                <td className="table-td">
                  <p className="font-mono text-xs">{e.transaction_reference}</p>
                  <p className="text-[11px] capitalize text-slate-400">{e.transaction_type.replace('_', ' ')}</p>
                </td>
                <td className="table-td font-bold text-emerald-700">{formatNaira(Number(e.amount_kobo))}</td>
                <td className="table-td"><Badge status={e.status} /></td>
                <td className="table-td text-xs text-slate-500">{formatDate(e.created_at)}</td>
                <td className="table-td">
                  {busyId === e.id ? (
                    <span className="text-xs text-slate-400">…</span>
                  ) : e.status === 'pending' ? (
                    <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => entryAction(e.id, 'settle')}>Settle</button>
                  ) : e.status === 'settled' ? (
                    <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => entryAction(e.id, 'reverse')}>Reverse</button>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </AdminTable>
        ) : (
          <>
            <AdminTable headers={['Rule', 'Applies to', 'Calculation', 'Settlement', 'Scope', 'Active', 'Actions']}>
              {data?.rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="table-td font-semibold text-slate-800">{r.name}</td>
                  <td className="table-td text-xs capitalize">{r.applies_to.replace('_', ' ')}</td>
                  <td className="table-td text-xs">
                    {r.calc_type === 'percentage' ? `${Number(r.value)}% of amount` : `${formatNaira(Number(r.value))} fixed`}
                  </td>
                  <td className="table-td text-xs capitalize">{r.settlement_mode.replace('_', ' ')}</td>
                  <td className="table-td text-xs">
                    {r.product_name ? `product: ${r.product_name}` : r.service_type ? `service: ${r.service_type}` : 'all services'}
                    {r.level_name ? <span className="block text-slate-400">level: {r.level_name}</span> : null}
                  </td>
                  <td className="table-td">{r.is_active ? '✅' : '⛔'}</td>
                  <td className="table-td">
                    <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => toggleRule(r.id, r.is_active)}>{r.is_active ? 'Disable' : 'Enable'}</button>
                  </td>
                </tr>
              ))}
            </AdminTable>

            <form onSubmit={createRule} className="card mt-5 grid gap-3 p-5 sm:grid-cols-3">
              <h2 className="sm:col-span-3 text-sm font-bold text-slate-900">New commission rule</h2>
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Beneficiary</label>
                <select className="input" value={form.appliesTo} onChange={(e) => setForm({ ...form, appliesTo: e.target.value })}>
                  <option value="buyer_agent">Buying agent</option>
                  <option value="parent_agent">Parent agent (override)</option>
                </select>
              </div>
              <div>
                <label className="label">Calculation</label>
                <select className="input" value={form.calcType} onChange={(e) => setForm({ ...form, calcType: e.target.value })}>
                  <option value="percentage">Percentage of amount</option>
                  <option value="fixed">Fixed amount</option>
                </select>
              </div>
              <div>
                <label className="label">{form.calcType === 'percentage' ? 'Percent (%)' : 'Fixed (kobo)'}</label>
                <input className="input" type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} required />
              </div>
              <div>
                <label className="label">Settlement</label>
                <select className="input" value={form.settlementMode} onChange={(e) => setForm({ ...form, settlementMode: e.target.value })}>
                  <option value="instant">Instant to wallet</option>
                  <option value="manual_approval">Admin approval first</option>
                </select>
              </div>
              <div>
                <label className="label">Agent level (optional)</label>
                <select className="input" value={form.agentLevelId} onChange={(e) => setForm({ ...form, agentLevelId: e.target.value })}>
                  <option value="">Any level</option>
                  {data?.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Service type (optional)</label>
                <select className="input" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
                  <option value="">All services</option>
                  {['airtime', 'data', 'electricity', 'cable_tv', 'education'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Product (optional)</label>
                <select className="input" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
                  <option value="">Any product</option>
                  {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-3">
                <button type="submit" className="btn-primary">Create rule</button>
                <p className="mt-2 text-xs text-slate-400">Commissions are only calculated for successful transactions and cannot be paid twice for the same order.</p>
              </div>
            </form>
          </>
        )}
      </AdminPageState>
    </div>
  );
}
