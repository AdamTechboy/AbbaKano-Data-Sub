"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/primitives';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
      setTimeout(() => router.push('/dashboard'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password. The reset link may have expired.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-sm font-black text-white">TBC</span>
          <span className="text-xl font-extrabold text-slate-900">TBC VTU</span>
        </Link>
        <div className="card p-6">
          <h1 className="text-lg font-bold text-slate-900">Choose a new password</h1>
          {done ? (
            <div className="mt-4"><Alert kind="success">Password updated. Redirecting you to your dashboard…</Alert></div>
          ) : (
            <>
              {error ? <div className="mt-4"><Alert kind="error">{error}</Alert></div> : null}
              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="label" htmlFor="password">New password</label>
                  <input id="password" type="password" className="input" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <div>
                  <label className="label" htmlFor="confirm">Confirm password</label>
                  <input id="confirm" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
                </div>
                <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                  {busy ? 'Updating…' : 'Update password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
