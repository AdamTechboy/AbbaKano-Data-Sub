"use client";

import { useState } from 'react';
import { brandAliasEmail } from '@/lib/brand';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/primitives';

export default function LoginPage() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const trimmed = identifier.trim();
      const digits = trimmed.replace(/\D/g, '');
      const phoneE164 = digits.startsWith('234')
        ? `+${digits}`
        : `+234${digits.startsWith('0') ? digits.slice(1) : digits}`;

      const credentials = trimmed.includes('@')
        ? { email: trimmed.toLowerCase(), password }
        : { phone: phoneE164, password };

      const { error: authError } = await supabase.auth.signInWithPassword(credentials);
      if (authError) {
        // Phone users created with the alias email can still sign in by phone digits.
        if (!trimmed.includes('@')) {
          const fallback = await supabase.auth.signInWithPassword({
            email: brandAliasEmail(digits.slice(-10)),
            password,
          });
          if (fallback.error) throw fallback.error;
        } else {
          throw authError;
        }
      }
      const next = new URLSearchParams(window.location.search).get('next') || '/dashboard';
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not sign in. Check your details and try again.');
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
          <h1 className="text-lg font-bold text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in with your email or Nigerian phone number.</p>
          {error ? <div className="mt-4"><Alert kind="error">{error}</Alert></div> : null}
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="identifier">Email or phone number</label>
              <input
                id="identifier"
                className="input"
                placeholder="you@example.com or 08012345678"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <div className="mt-5 flex items-center justify-between text-sm">
            <Link href="/forgot-password" className="text-brand-600 hover:underline">Forgot password?</Link>
            <Link href="/register" className="font-semibold text-slate-700 hover:text-brand-600">Create account</Link>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          Protected by transaction PIN verification and rate limiting.
        </p>
      </div>
    </div>
  );
}
