"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/primitives';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
      // The admin area layout verifies the admin_roles table server-side.
      const next = new URLSearchParams(window.location.search).get('next') || '/admin/dashboard';
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-base font-black text-white">TBC</span>
          <h1 className="mt-3 text-lg font-bold text-white">Administrator sign-in</h1>
          <p className="mt-1 text-sm text-slate-400">Roles are verified against the admin_roles table.</p>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-xl">
          {error ? <Alert kind="error">{error}</Alert> : null}
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="email">Admin email</label>
              <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in to dashboard'}
            </button>
          </form>
          <p className="mt-4 text-center text-xs text-slate-400">
            Not an administrator? <Link href="/login" className="text-brand-600 hover:underline">Customer sign-in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
