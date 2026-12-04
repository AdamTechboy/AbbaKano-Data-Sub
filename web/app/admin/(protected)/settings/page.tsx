"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface SettingsData {
  settings: { key: string; value: unknown; updated_at: string }[];
  admins: { user_id: string; role: string; is_active: boolean; full_name: string; email: string; phone: string | null; created_at: string }[];
}

export default function AdminSettingsPage() {
  const { data, loading, error, reload, setError } = useAdminData<SettingsData>('/api/v1/admin/settings');
  const [toggles, setToggles] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantRole, setGrantRole] = useState('admin');
  const [superAdmin, setSuperAdmin] = useState(false);

  function value(key: string, fallback: boolean): boolean {
    if (key in toggles) return toggles[key];
    const row = data?.settings.find((s) => s.key === key);
    return typeof row?.value === 'boolean' ? row.value : fallback;
  }

  async function save() {
    setBusy(true);
    try {
      await api.patch('/api/v1/admin/settings', {
        settings: {
          agents_enabled: value('agents_enabled', true),
          referral_enabled: value('referral_enabled', true),
          maintenance_mode: value('maintenance_mode', false),
        },
      });
      setError(null);
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitGrantRole(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/api/v1/admin/admins', { email: grantEmail.trim().toLowerCase(), role: grantRole });
      setGrantEmail('');
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Grant failed.');
    }
  }

  async function revoke(userId: string) {
    try {
      await api.del(`/api/v1/admin/admins?userId=${userId}`);
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Revoke failed.');
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">System settings</h1>
      <AdminPageState loading={loading} error={error}>
        <section className="card max-w-xl space-y-4 p-5">
          <h2 className="text-sm font-bold text-slate-900">Feature switches</h2>
          {[
            ['agents_enabled', 'Agent system', 'Allow new agent applications and the agent hierarchy.'],
            ['referral_enabled', 'Referral programme', 'Enable referral codes and reward settlement.'],
            ['maintenance_mode', 'Maintenance mode', 'Pause all VTU purchases with a clear customer message.'],
          ].map(([key, title, description]) => (
            <label key={key} className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-slate-200 p-3">
              <span>
                <span className="block text-sm font-semibold text-slate-800">{title}</span>
                <span className="block text-xs text-slate-500">{description}</span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={value(key, key !== 'maintenance_mode')}
                onChange={(e) => setToggles({ ...toggles, [key]: e.target.checked })}
              />
            </label>
          ))}
          <button onClick={save} className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
        </section>

        <section className="card mt-5 p-5">
          <h2 className="text-sm font-bold text-slate-900">Provider configuration</h2>
          <div className="mt-3 grid gap-2 text-sm text-slate-600">
            <p><strong>VTU provider:</strong> sandbox simulator (set <code className="rounded bg-slate-100 px-1">VTU_PROVIDER</code> once a real aggregator adapter is implemented — see docs/VTU_PROVIDER_SETUP.md).</p>
            <p><strong>Payments:</strong> Paystack (set <code className="rounded bg-slate-100 px-1">PAYSTACK_SECRET_KEY</code>; webhook URL <code className="rounded bg-slate-100 px-1">/api/v1/webhooks/paystack</code>).</p>
          </div>
        </section>

        <section className="card mt-5 p-5">
          <h2 className="text-sm font-bold text-slate-900">Administrator roles</h2>
          <p className="mt-1 text-xs text-slate-500">
            Roles are stored in the database and enforced by the backend. Grant roles to users who have already registered.
            The first super_admin is promoted with the SQL snippet in docs/ADMIN_GUIDE.md.
          </p>
          <AdminTable headers={['Administrator', 'Contact', 'Role', 'Status', 'Actions']}>
            {data?.admins.map((a) => (
              <tr key={a.user_id} className="hover:bg-slate-50">
                <td className="table-td font-semibold">{a.full_name}</td>
                <td className="table-td text-xs">{a.email}{a.phone ? <span className="block text-slate-400">{a.phone}</span> : null}</td>
                <td className="table-td capitalize">{a.role.replace('_', ' ')}</td>
                <td className="table-td">{a.is_active ? '✅' : '⛔'}</td>
                <td className="table-td">
                  <button
                    className="btn-danger px-3 py-1.5 text-xs"
                    onClick={() => {
                      if (a.role === 'super_admin') {
                        setSuperAdmin(true);
                        setTimeout(() => setSuperAdmin(false), 2500);
                        return;
                      }
                      void revoke(a.user_id);
                    }}
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            ))}
          </AdminTable>
          {superAdmin ? <div className="mt-3"><Alert kind="warning">Super admins cannot be revoked from the dashboard for safety. Update the admin_roles table directly if required.</Alert></div> : null}
          <form onSubmit={submitGrantRole} className="mt-4 flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1">
              <label className="label">User email</label>
              <input className="input" type="email" value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} required />
            </div>
            <div>
              <label className="label">Role</label>
              <select className="input w-44" value={grantRole} onChange={(e) => setGrantRole(e.target.value)}>
                <option value="admin">Admin</option>
                <option value="support">Support</option>
                <option value="finance">Finance</option>
                <option value="super_admin">Super admin</option>
              </select>
            </div>
            <button type="submit" className="btn-primary">Grant role</button>
          </form>
        </section>
      </AdminPageState>
    </div>
  );
}
