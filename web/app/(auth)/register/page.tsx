"use client";

import { useState } from 'react';
import { brandAliasEmail } from '@/lib/brand';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/primitives';

export default function RegisterPage() {
  const router = useRouter();

  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '', pin: '', referralCode: '' });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      const supabase = createClient();
      const cleanPhone = form.phone.replace(/\D/g, '');
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `reg-${Date.now()}` },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          password: form.password,
          pin: form.pin,
          referralCode: form.referralCode.trim().toUpperCase() || undefined,
        }),
      });
      const payload = await res.json();
      if (!res.ok || payload.success === false) {
        setError(payload?.error?.message || 'Registration failed. Please try again.');
        if (payload?.error?.details) setFieldErrors(payload.error.details);
        return;
      }
      // Auto sign-in with the exact identity used at registration.
      const emailForAuth = form.email.trim().toLowerCase() || brandAliasEmail(cleanPhone.slice(-10));
      const signIn = await supabase.auth.signInWithPassword({ email: emailForAuth, password: form.password });
      if (signIn.error) {
        router.push('/login');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please check your connection and try again.');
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
          <h1 className="text-lg font-bold text-slate-900">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">Email is optional — a Nigerian phone number is enough.</p>
          {error ? <div className="mt-4"><Alert kind="error">{error}</Alert></div> : null}
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="fullName">Full name</label>
              <input id="fullName" className="input" value={form.fullName} onChange={(e) => update('fullName', e.target.value)} required />
              {fieldErrors.fullName ? <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName[0]}</p> : null}
            </div>
            <div>
              <label className="label" htmlFor="phone">Phone number</label>
              <input id="phone" className="input" placeholder="08012345678" inputMode="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} required />
              {fieldErrors.phone ? <p className="mt-1 text-xs text-red-600">{fieldErrors.phone[0]}</p> : null}
            </div>
            <div>
              <label className="label" htmlFor="email">Email (optional)</label>
              <input id="email" type="email" className="input" value={form.email} onChange={(e) => update('email', e.target.value)} />
              {fieldErrors.email ? <p className="mt-1 text-xs text-red-600">{fieldErrors.email[0]}</p> : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input id="password" type="password" className="input" minLength={8} value={form.password} onChange={(e) => update('password', e.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="pin">Transaction PIN</label>
                <input id="pin" className="input" inputMode="numeric" pattern="\d{4,6}" maxLength={6} placeholder="4–6 digits" value={form.pin} onChange={(e) => update('pin', e.target.value.replace(/\D/g, ''))} required />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="referral">Referral code (optional)</label>
              <input id="referral" className="input uppercase" placeholder="TBCXXXXXX" value={form.referralCode} onChange={(e) => update('referralCode', e.target.value.toUpperCase())} />
              {fieldErrors.referralCode ? <p className="mt-1 text-xs text-red-600">{fieldErrors.referralCode[0]}</p> : null}
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="mt-5 text-center text-sm text-slate-500">
            Already registered? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
