"use client";

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira, formatDate } from '@/lib/format';
import { Alert, Badge } from '@/components/ui/primitives';
import { AdminPageState, AdminTable, useAdminData } from '@/components/admin/shared';

interface ReferralAdminData {
  config: { is_enabled: boolean; registration_reward_kobo: number; first_transaction_reward_kobo: number; min_first_transaction_amount_kobo: number; require_phone_verified_for_registration: boolean } | null;
  rewards: { id: string; referrer_name: string; referred_name: string; trigger_event: string; amount_kobo: string; status: string; created_at: string }[];
  referrals: { id: string; referrer_name: string; referred_name: string; referred_phone: string; code_used: string; status: string; referred_joined_at: string }[];
}

export default function AdminReferralsPage() {
  const { data, loading, error, reload, setError } = useAdminData<ReferralAdminData>('/api/v1/admin/referrals');
  const [form, setForm] = useState<{
    isEnabled?: boolean; registrationRewardKobo: string; firstTransactionRewardKobo: string;
    minFirstTransactionAmountKobo: string; requirePhoneVerified?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const cfg = data?.config;
  const current = form ?? {
    isEnabled: cfg?.is_enabled,
    registrationRewardKobo: String(cfg?.registration_reward_kobo ?? 0),
    firstTransactionRewardKobo: String(cfg?.first_transaction_reward_kobo ?? 0),
    minFirstTransactionAmountKobo: String(cfg?.min_first_transaction_amount_kobo ?? 0),
    requirePhoneVerified: cfg?.require_phone_verified_for_registration,
  };

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch('/api/v1/admin/referrals', {
        isEnabled: current.isEnabled,
        registrationRewardKobo: Number(current.registrationRewardKobo),
        firstTransactionRewardKobo: Number(current.firstTransactionRewardKobo),
        minFirstTransactionAmountKobo: Number(current.minFirstTransactionAmountKobo),
        requirePhoneVerified: current.requirePhoneVerified,
      });
      setError(null);
      void reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Referral management</h1>

      <AdminPageState loading={loading} error={error}>
        <form onSubmit={saveConfig} className="card grid gap-3 p-5 sm:grid-cols-3">
          <h2 className="sm:col-span-3 text-sm font-bold text-slate-900">Reward configuration</h2>
          <div>
            <label className="label">Programme status</label>
            <select
              className="input"
              value={current.isEnabled ? 'on' : 'off'}
              onChange={(e) => setForm({ ...current, isEnabled: e.target.value === 'on' })}
            >
              <option value="on">Enabled</option>
              <option value="off">Disabled</option>
            </select>
          </div>
          <div>
            <label className="label">Registration reward (kobo)</label>
            <input className="input" type="number" value={current.registrationRewardKobo} onChange={(e) => setForm({ ...current, registrationRewardKobo: e.target.value })} />
          </div>
          <div>
            <label className="label">First-transaction reward (kobo)</label>
            <input className="input" type="number" value={current.firstTransactionRewardKobo} onChange={(e) => setForm({ ...current, firstTransactionRewardKobo: e.target.value })} />
          </div>
          <div>
            <label className="label">Minimum first-transaction amount (kobo)</label>
            <input className="input" type="number" value={current.minFirstTransactionAmountKobo} onChange={(e) => setForm({ ...current, minFirstTransactionAmountKobo: e.target.value })} />
          </div>
          <div>
            <label className="label">Require phone verification for registration reward</label>
            <select
              className="input"
              value={current.requirePhoneVerified ? 'yes' : 'no'}
              onChange={(e) => setForm({ ...current, requirePhoneVerified: e.target.value === 'yes' })}
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save configuration'}</button>
          </div>
        </form>

        <h2 className="mb-2 mt-6 text-sm font-bold uppercase text-slate-500">Referral rewards</h2>
        <AdminTable headers={['Referrer', 'Referred user', 'Trigger', 'Amount', 'Status', 'Date']}>
          {data?.rewards.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="table-td font-semibold">{r.referrer_name}</td>
              <td className="table-td">{r.referred_name}</td>
              <td className="table-td capitalize">{r.trigger_event.replace('_', ' ')}</td>
              <td className="table-td font-bold text-emerald-700">{formatNaira(Number(r.amount_kobo))}</td>
              <td className="table-td"><Badge status={r.status} /></td>
              <td className="table-td text-xs text-slate-500">{formatDate(r.created_at)}</td>
            </tr>
          ))}
        </AdminTable>

        <h2 className="mb-2 mt-6 text-sm font-bold uppercase text-slate-500">Referral links</h2>
        <AdminTable headers={['Referrer', 'Referred user', 'Code used', 'Status', 'Joined']}>
          {data?.referrals.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="table-td font-semibold">{r.referrer_name}</td>
              <td className="table-td">{r.referred_name} <span className="block text-xs text-slate-400">{r.referred_phone}</span></td>
              <td className="table-td font-mono text-xs">{r.code_used}</td>
              <td className="table-td"><Badge status={r.status} /></td>
              <td className="table-td text-xs text-slate-500">{formatDate(r.referred_joined_at)}</td>
            </tr>
          ))}
        </AdminTable>
      </AdminPageState>
    </div>
  );
}
