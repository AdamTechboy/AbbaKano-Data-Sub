"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface PricingData {
  rules: { id: string; name: string; pricing_model: string; price_kobo: number | null; fixed_markup_kobo: number | null; percent_markup: string | null; agent_level_id: string | null; product_id: string | null; user_id: string | null; service_type: string | null; priority: number; is_active: boolean; level_name: string | null; user_name: string | null; product_name: string | null }[];
  levels: { id: string; code: string; name: string }[];
  products: { id: string; sku: string; name: string; service_type: string }[];
}

export default function AdminPricingPage() {
  const { data, loading, error, reload, setError } = useAdminData<PricingData>('/api/v1/admin/pricing');
  const [form, setForm] = useState({ name: '', pricingModel: 'percent_markup', percentMarkup: '2', fixedMarkupKobo: '', priceKobo: '', agentLevelId: '', productId: '', serviceType: '', priority: '10' });
  const [busy, setBusy] = useState(false);

  async function createRule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/v1/admin/pricing', {
        name: form.name || 'Pricing rule',
        pricingModel: form.pricingModel,
        percentMarkup: form.pricingModel === 'percent_markup' ? Number(form.percentMarkup) : null,
        fixedMarkupKobo: form.pricingModel === 'fixed_markup' ? Number(form.fixedMarkupKobo) : null,
        priceKobo: form.pricingModel === 'fixed_price' ? Number(form.priceKobo) : null,
        agentLevelId: form.agentLevelId || null,
        productId: form.productId || null,
        serviceType: form.serviceType || null,
        priority: Number(form.priority) || 10,
      });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Create failed.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(ruleId: string, isActive: boolean) {
    try {
      await api.patch('/api/v1/admin/pricing', { id: ruleId, isActive: !isActive });
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed.');
    }
  }

  async function remove(ruleId: string) {
    try {
      await api.del(`/api/v1/admin/pricing?id=${ruleId}`);
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Agent pricing rules</h1>
      <p className="text-sm text-slate-500">
        Precedence: user override → agent level + product → agent level (service) → product rule → stored retail price.
        All purchase prices are computed on the backend.
      </p>

      <AdminPageState loading={loading} error={error}>
        <AdminTable headers={['Rule', 'Applies to', 'Model', 'Value', 'Priority', 'Active', 'Actions']}>
          {data?.rules.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="table-td font-semibold text-slate-800">{r.name}</td>
              <td className="table-td text-xs">
                {r.user_name ? <span className="font-semibold">user: {r.user_name}</span> : null}
                {r.level_name ? <span className="block">level: {r.level_name}</span> : null}
                {r.product_name ? <span className="block">product: {r.product_name}</span> : null}
                {r.service_type ? <span className="block">service: {r.service_type}</span> : null}
                {!r.user_name && !r.level_name && !r.product_name && !r.service_type ? <span className="text-slate-400">global</span> : null}
              </td>
              <td className="table-td capitalize">{r.pricing_model.replace('_', ' ')}</td>
              <td className="table-td font-semibold">
                {r.pricing_model === 'percent_markup' ? `${Number(r.percent_markup)}%`
                  : r.pricing_model === 'fixed_markup' ? `+₦${(r.fixed_markup_kobo ?? 0) / 100}`
                  : r.pricing_model === 'fixed_price' ? `₦${(r.price_kobo ?? 0) / 100}`
                  : 'retail price'}
              </td>
              <td className="table-td">{r.priority}</td>
              <td className="table-td">{r.is_active ? '✅' : '⛔'}</td>
              <td className="table-td">
                <div className="flex gap-1.5">
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => toggle(r.id, r.is_active)}>{r.is_active ? 'Disable' : 'Enable'}</button>
                  <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => remove(r.id)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>

        <form onSubmit={createRule} className="card mt-5 grid gap-3 p-5 sm:grid-cols-3">
          <h2 className="sm:col-span-3 text-sm font-bold text-slate-900">New pricing rule</h2>
          <div>
            <label className="label">Rule name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Model</label>
            <select className="input" value={form.pricingModel} onChange={(e) => setForm({ ...form, pricingModel: e.target.value })}>
              <option value="retail">Use retail price</option>
              <option value="percent_markup">Cost + percentage markup</option>
              <option value="fixed_markup">Cost + fixed markup</option>
              <option value="fixed_price">Fixed price</option>
            </select>
          </div>
          {form.pricingModel === 'percent_markup' ? (
            <div>
              <label className="label">Markup (%)</label>
              <input className="input" type="number" step="0.01" value={form.percentMarkup} onChange={(e) => setForm({ ...form, percentMarkup: e.target.value })} />
            </div>
          ) : form.pricingModel === 'fixed_markup' ? (
            <div>
              <label className="label">Markup (kobo)</label>
              <input className="input" type="number" value={form.fixedMarkupKobo} onChange={(e) => setForm({ ...form, fixedMarkupKobo: e.target.value })} />
            </div>
          ) : form.pricingModel === 'fixed_price' ? (
            <div>
              <label className="label">Price (kobo)</label>
              <input className="input" type="number" value={form.priceKobo} onChange={(e) => setForm({ ...form, priceKobo: e.target.value })} />
            </div>
          ) : null}
          <div>
            <label className="label">Agent level (optional)</label>
            <select className="input" value={form.agentLevelId} onChange={(e) => setForm({ ...form, agentLevelId: e.target.value })}>
              <option value="">Any</option>
              {data?.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Product (optional)</label>
            <select className="input" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
              <option value="">Any</option>
              {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Priority (higher wins)</label>
            <input className="input" type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
          </div>
          <div className="sm:col-span-3">
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create rule'}</button>
          </div>
        </form>
      </AdminPageState>
    </div>
  );
}
