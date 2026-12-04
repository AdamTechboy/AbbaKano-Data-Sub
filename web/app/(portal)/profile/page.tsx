"use client";

import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { Alert, PageHeader, Spinner } from '@/components/ui/primitives';

interface Profile {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  kycStatus: string;
  referralCode: string;
  referralCount: number;
  platformRole: string;
  agentStatus: string | null;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [pinMode, setPinMode] = useState<'none' | 'set' | 'change'>('none');
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [pinForm, setPinForm] = useState({ currentPin: '', pin: '', confirm: '' });
  const [pinBusy, setPinBusy] = useState(false);

  const [deletePin, setDeletePin] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(() => {
    api.get<Profile>('/api/v1/profile')
      .then((p) => {
        setProfile(p);
        setFullName(p.fullName || '');
        setEmail(p.email || '');
      })
      .catch(() => setMessage({ kind: 'error', text: 'Could not load your profile.' }))
      .finally(() => setLoading(false));
    api.get<{ hasPin: boolean }>('/api/v1/auth/pin')
      .then((p) => {
        setHasPin(p.hasPin);
        setPinMode(p.hasPin ? 'change' : 'set');
      })
      .catch(() => setHasPin(null));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.patch<{ message: string }>('/api/v1/profile', {
        fullName: fullName.trim(),
        email: email.trim() || undefined,
      });
      setMessage({ kind: 'success', text: res.message });
      void load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiClientError ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  }

  async function savePin(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (pinForm.pin !== pinForm.confirm) {
      setMessage({ kind: 'error', text: 'PINs do not match.' });
      return;
    }
    setPinBusy(true);
    try {
      const res = await api.post<{ message: string }>('/api/v1/auth/pin', {
        pin: pinForm.pin,
        currentPin: pinMode === 'change' ? pinForm.currentPin : undefined,
      });
      setMessage({ kind: 'success', text: res.message });
      setPinForm({ currentPin: '', pin: '', confirm: '' });
      setHasPin(true);
      setPinMode('change');
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiClientError ? err.message : 'PIN update failed.' });
    } finally {
      setPinBusy(false);
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteBusy(true);
    try {
      await api.post('/api/v1/profile/delete', { pin: deletePin });
      window.location.href = '/';
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiClientError ? err.message : 'Account deletion failed.' });
    } finally {
      setDeleteBusy(false);
    }
  }

  if (loading) return <Spinner label="Loading profile…" />;

  return (
    <div className="space-y-6">
      <PageHeader title="Profile & security" description="Your account details, transaction PIN and account controls." />
      {message ? <Alert kind={message.kind}>{message.text}</Alert> : null}

      <section className="grid gap-5 md:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-sm font-bold text-slate-900">Account</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Phone</dt><dd className="font-semibold">{profile?.phone || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Email</dt><dd className="font-semibold">{profile?.email || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Referral code</dt><dd className="font-mono font-semibold">{profile?.referralCode}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Platform role</dt><dd className="font-semibold capitalize">{profile?.platformRole}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Account status</dt><dd className="font-semibold capitalize">{profile?.status}</dd></div>
          </dl>
          <form onSubmit={saveProfile} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div>
              <label className="label" htmlFor="fn">Full name</label>
              <input id="fn" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="em">Email</label>
              <input id="em" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
          </form>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-bold text-slate-900">Transaction PIN</h2>
          <p className="mt-1 text-xs text-slate-500">
            {hasPin === null ? 'Checking…' : hasPin ? 'Your PIN authorizes every purchase and withdrawal.' : 'Set a PIN to authorize purchases.'}
          </p>
          {pinMode !== 'none' ? (
            <form onSubmit={savePin} className="mt-4 space-y-3">
              {pinMode === 'change' ? (
                <div>
                  <label className="label" htmlFor="cpin">Current PIN</label>
                  <input id="cpin" type="password" inputMode="numeric" maxLength={6} className="input" value={pinForm.currentPin} onChange={(e) => setPinForm({ ...pinForm, currentPin: e.target.value.replace(/\D/g, '') })} required />
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="npin">New PIN</label>
                  <input id="npin" type="password" inputMode="numeric" maxLength={6} className="input" value={pinForm.pin} onChange={(e) => setPinForm({ ...pinForm, pin: e.target.value.replace(/\D/g, '') })} required />
                </div>
                <div>
                  <label className="label" htmlFor="cpin2">Confirm PIN</label>
                  <input id="cpin2" type="password" inputMode="numeric" maxLength={6} className="input" value={pinForm.confirm} onChange={(e) => setPinForm({ ...pinForm, confirm: e.target.value.replace(/\D/g, '') })} required />
                </div>
              </div>
              <button type="submit" className="btn-primary w-full" disabled={pinBusy}>{pinBusy ? 'Saving…' : pinMode === 'set' ? 'Set PIN' : 'Change PIN'}</button>
            </form>
          ) : null}

          <div className="mt-6 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-red-700">Danger zone</h3>
            <p className="mt-1 text-xs text-slate-500">Closing your account retains financial records for audit and prevents further sign-ins.</p>
            {!confirmDelete ? (
              <button onClick={() => setConfirmDelete(true)} className="btn-danger mt-3 w-full">Close my account</button>
            ) : (
              <form onSubmit={deleteAccount} className="mt-3 space-y-3">
                <div>
                  <label className="label" htmlFor="dpin">Confirm with transaction PIN</label>
                  <input id="dpin" type="password" inputMode="numeric" maxLength={6} className="input" value={deletePin} onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, ''))} required />
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary flex-1" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  <button type="submit" className="btn-danger flex-1" disabled={deleteBusy}>{deleteBusy ? 'Closing…' : 'Confirm closure'}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
