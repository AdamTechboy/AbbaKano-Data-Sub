"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira } from '@/lib/format';
import { Alert, Badge } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface Catalog {
  networks: { id: string; code: string; name: string; is_active: boolean }[];
  dataPlans: { id: string; network_code: string; plan_code: string; name: string; volume_mb: number; validity_days: number; category: string; cost_price_kobo: number; retail_price_kobo: number; is_active: boolean }[];
  products: { id: string; sku: string; service_type: string; name: string; amount_type: string; fixed_price_kobo: number | null; min_amount_kobo: number | null; max_amount_kobo: number | null; cost_price_kobo: number; retail_price_kobo: number; is_active: boolean }[];
}

export default function AdminCatalogPage() {
  const { data, loading, error, reload, setError } = useAdminData<Catalog>('/api/v1/admin/catalog');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, { retail: string; cost: string }>>({});
  const [newPlan, setNewPlan] = useState({ networkCode: 'MTN', planCode: '', name: '', volumeMb: '', validityDays: '30', costPriceKobo: '', retailPriceKobo: '' });
  const [showNewPlan, setShowNewPlan] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusyId(String(body.id));
    try {
      await api.patch('/api/v1/admin/catalog', body);
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function createPlan(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/api/v1/admin/catalog', { entity: 'data_plan', ...newPlan });
      setShowNewPlan(false);
      setNewPlan({ networkCode: 'MTN', planCode: '', name: '', volumeMb: '', validityDays: '30', costPriceKobo: '', retailPriceKobo: '' });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Create failed.');
    }
  }

  function toggle(id: string, key: 'retail' | 'cost', value: string) {
    setEdits((e) => ({ ...e, [id]: { ...(e[id] || { retail: '', cost: '' }), [key]: value } }));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Product catalogue</h1>
        <button className="btn-primary" onClick={() => setShowNewPlan((s) => !s)}>+ New data plan</button>
      </div>

      {showNewPlan ? (
        <form onSubmit={createPlan} className="card grid gap-3 p-5 sm:grid-cols-4">
          <div>
            <label className="label">Network</label>
            <select className="input" value={newPlan.networkCode} onChange={(e) => setNewPlan({ ...newPlan, networkCode: e.target.value })}>
              {['MTN', 'AIRTEL', 'GLO', '9MOBILE'].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Plan code (unique)</label>
            <input className="input" value={newPlan.planCode} onChange={(e) => setNewPlan({ ...newPlan, planCode: e.target.value })} required />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Name</label>
            <input className="input" placeholder="MTN 1GB (30 days)" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} required />
          </div>
          <div>
            <label className="label">Volume (MB)</label>
            <input className="input" type="number" value={newPlan.volumeMb} onChange={(e) => setNewPlan({ ...newPlan, volumeMb: e.target.value })} required />
          </div>
          <div>
            <label className="label">Validity (days)</label>
            <input className="input" type="number" value={newPlan.validityDays} onChange={(e) => setNewPlan({ ...newPlan, validityDays: e.target.value })} />
          </div>
          <div>
            <label className="label">Cost price (kobo)</label>
            <input className="input" type="number" value={newPlan.costPriceKobo} onChange={(e) => setNewPlan({ ...newPlan, costPriceKobo: e.target.value })} required />
          </div>
          <div>
            <label className="label">Retail price (kobo)</label>
            <input className="input" type="number" value={newPlan.retailPriceKobo} onChange={(e) => setNewPlan({ ...newPlan, retailPriceKobo: e.target.value })} required />
          </div>
          <div className="sm:col-span-4">
            <button type="submit" className="btn-primary">Create plan</button>
          </div>
        </form>
      ) : null}

      <AdminPageState loading={loading} error={error}>
        <section>
          <h2 className="mb-2 text-sm font-bold uppercase text-slate-500">Data plans ({data?.dataPlans.length ?? 0})</h2>
          <AdminTable headers={['Plan', 'Network', 'Volume', 'Cost', 'Retail', 'Active', 'Save']}>
            {data?.dataPlans.map((p) => {
              const edit = edits[p.id] || { retail: String(p.retail_price_kobo), cost: String(p.cost_price_kobo) };
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="table-td">
                    <p className="font-semibold text-slate-800">{p.name}</p>
                    <p className="font-mono text-[10px] text-slate-400">{p.plan_code}</p>
                  </td>
                  <td className="table-td font-semibold">{p.network_code}</td>
                  <td className="table-td">{p.volume_mb >= 1024 ? `${(p.volume_mb / 1024).toFixed(1)}GB` : `${p.volume_mb}MB`} · {p.validity_days}d</td>
                  <td className="table-td">
                    <input className="input w-28 py-1.5 text-xs" value={edit.cost} onChange={(e) => toggle(p.id, 'cost', e.target.value)} />
                  </td>
                  <td className="table-td">
                    <input className="input w-28 py-1.5 text-xs" value={edit.retail} onChange={(e) => toggle(p.id, 'retail', e.target.value)} />
                  </td>
                  <td className="table-td"><Badge status={p.is_active ? 'active' : 'closed'} /></td>
                  <td className="table-td">
                    {busyId === p.id ? (
                      <span className="text-xs text-slate-400">…</span>
                    ) : (
                      <div className="flex gap-1.5">
                        <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => patch({ entity: 'data_plan', id: p.id, costPriceKobo: Number(edit.cost), retailPriceKobo: Number(edit.retail) })}>Save</button>
                        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => patch({ entity: 'data_plan', id: p.id, isActive: !p.is_active })}>
                          {p.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </AdminTable>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold uppercase text-slate-500">Biller products ({data?.products.length ?? 0})</h2>
          <AdminTable headers={['Product', 'Service', 'Pricing', 'Cost', 'Retail', 'Active', 'Save']}>
            {data?.products.map((p) => {
              const edit = edits[p.id] || { retail: String(p.retail_price_kobo), cost: String(p.cost_price_kobo) };
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="table-td">
                    <p className="font-semibold text-slate-800">{p.name}</p>
                    <p className="font-mono text-[10px] text-slate-400">{p.sku}</p>
                  </td>
                  <td className="table-td capitalize">{p.service_type.replace('_', ' ')}</td>
                  <td className="table-td text-xs text-slate-500">
                    {p.amount_type === 'fixed' ? `fixed ${formatNaira(p.fixed_price_kobo ?? 0)}` : `₦${(p.min_amount_kobo ?? 0) / 100} – ₦${(p.max_amount_kobo ?? 0) / 100}`}
                  </td>
                  <td className="table-td">
                    <input className="input w-24 py-1.5 text-xs" value={edit.cost} onChange={(e) => toggle(p.id, 'cost', e.target.value)} />
                  </td>
                  <td className="table-td">
                    <input className="input w-24 py-1.5 text-xs" value={edit.retail} onChange={(e) => toggle(p.id, 'retail', e.target.value)} />
                  </td>
                  <td className="table-td"><Badge status={p.is_active ? 'active' : 'closed'} /></td>
                  <td className="table-td">
                    {busyId === p.id ? (
                      <span className="text-xs text-slate-400">…</span>
                    ) : (
                      <div className="flex gap-1.5">
                        <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => patch({ entity: 'product', id: p.id, costPriceKobo: Number(edit.cost), retailPriceKobo: Number(edit.retail) })}>Save</button>
                        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => patch({ entity: 'product', id: p.id, isActive: !p.is_active })}>
                          {p.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </AdminTable>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold uppercase text-slate-500">Networks</h2>
          <div className="flex flex-wrap gap-2">
            {data?.networks.map((n) => (
              <span key={n.id} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${n.is_active ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-400'}`}>
                {n.name}
              </span>
            ))}
          </div>
        </section>
      </AdminPageState>
    </div>
  );
}
