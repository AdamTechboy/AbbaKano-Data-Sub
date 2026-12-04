"use client";

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { formatNaira, formatDate } from '@/lib/format';
import { Alert, Badge, EmptyState, PageHeader, Spinner } from '@/components/ui/primitives';

interface ReferralData {
  referralCode: string;
  isEnabled: boolean;
  rewardRules: { registrationRewardKobo: number; firstTransactionRewardKobo: number };
  totals: { earnedKobo: number; settledRewards: number };
  referredUsers: { id: string; firstName: string; status: string; joinedAt: string }[];
  rewards: { id: string; trigger: string; amountKobo: number; status: string; transactionReference: string | null; settledAt: string | null; createdAt: string }[];
}

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    api.get<ReferralData>('/api/v1/referrals')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const link = data?.referralCode
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/register?ref=${data.referralCode}`
    : '';

  function copyLink() {
    if (!link) return;
    void navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Refer & earn" description="Invite friends — rewards are separate from agent commissions." />

      {loading ? (
        <Spinner label="Loading referrals…" />
      ) : !data ? (
        <Alert kind="error">Could not load your referral dashboard.</Alert>
      ) : !data.isEnabled ? (
        <Alert kind="info">The referral programme is currently paused by the administrator.</Alert>
      ) : (
        <>
          <section className="card p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Your referral code</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="rounded-lg bg-brand-50 px-4 py-2 font-mono text-lg font-black tracking-widest text-brand-800">
                {data.referralCode}
              </span>
              <button onClick={copyLink} className="btn-secondary">{copied ? 'Copied!' : 'Copy invite link'}</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Registration reward</p>
                <p className="font-bold text-slate-800">{formatNaira(data.rewardRules.registrationRewardKobo)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">First-transaction reward</p>
                <p className="font-bold text-slate-800">{formatNaira(data.rewardRules.firstTransactionRewardKobo)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Total earned</p>
                <p className="font-bold text-emerald-600">{formatNaira(data.totals.earnedKobo)}</p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
              Referred users ({data.referredUsers.length})
            </h2>
            {data.referredUsers.length === 0 ? (
              <EmptyState title="No referrals yet" description="Share your invite link to start earning." />
            ) : (
              <div className="card divide-y divide-slate-100">
                {data.referredUsers.map((u) => (
                  <div key={u.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{u.firstName}</p>
                      <p className="text-xs text-slate-400">Joined {formatDate(u.joinedAt)}</p>
                    </div>
                    <Badge status={u.status} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Reward history</h2>
            {data.rewards.length === 0 ? (
              <EmptyState title="No rewards yet" description="Rewards appear here when your referred users qualify." />
            ) : (
              <div className="card divide-y divide-slate-100">
                {data.rewards.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold capitalize text-slate-800">
                        {r.trigger.replace('_', ' ')} reward
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDate(r.createdAt)}
                        {r.transactionReference ? ` · ${r.transactionReference}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-600">+{formatNaira(r.amountKobo)}</p>
                      <Badge status={r.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
