"use client";

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.');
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
          <h1 className="text-lg font-bold text-slate-900">Reset your password</h1>
          {sent ? (
            <div className="mt-4 space-y-4">
              <Alert kind="success">
                Password reset instructions have been sent. Open the link in the email to choose a new password.
              </Alert>
              <Link href="/login" className="btn-secondary w-full py-3 text-center">Back to sign in</Link>
            </div>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-500">Enter the email address linked to your account.</p>
              {error ? <div className="mt-4"><Alert kind="error">{error}</Alert></div> : null}
              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="label" htmlFor="email">Email address</label>
                  <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                  {busy ? 'Sending…' : 'Send reset instructions'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
