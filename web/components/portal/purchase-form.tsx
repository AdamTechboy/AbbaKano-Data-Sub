"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { formatNaira } from '@/lib/format';
import { Alert, Badge } from '@/components/ui/primitives';

/**
 * Shared VTU purchase form with PIN authorization and receipt.
 * Prices displayed come from the server catalogue — the client never sends an
 * amount for plan-based services.
 */

export interface PlanOption {
  planCode: string;
  name: string;
  priceKobo: number;
  priceNaira: number;
  network?: string;
  validityDays?: number;
  category?: string;
}

export interface BillerOption {
  code: string;
  name: string;
  amountType: 'fixed' | 'variable';
  fixedPriceKobo?: number | null;
  minAmountKobo?: number | null;
  maxAmountKobo?: number | null;
  priceKobo?: number;
  metadata?: Record<string, unknown>;
}

export interface PurchaseReceipt {
  reference: string;
  status: 'successful' | 'failed' | 'pending';
  message: string;
  amountNaira: number;
  balanceKobo: number;
  token?: string;
  units?: string;
  serialNumber?: string;
}

export type ServiceKind = 'airtime' | 'data' | 'electricity' | 'cable' | 'education';

export function PurchaseForm(props: {
  kind: ServiceKind;
  title: string;
  description: string;
  plans?: PlanOption[];
  plansLoading?: boolean;
  billers?: BillerOption[];
  billersLoading?: boolean;
  needsRecipientLabel: string;
  needsRecipientPlaceholder: string;
  showNetworkPicker?: boolean;
  onNetworkChange?: (network: string) => void;
  showAmount?: boolean;
  minAmount?: number;
  maxAmount?: number;
  showMeterType?: boolean;
  showProviderPicker?: boolean;
  showQuantity?: boolean;
  onDone?: () => void;
}) {
  const [network, setNetwork] = useState('MTN');
  const [selectedPlan, setSelectedPlan] = useState<string>('');
  const [selectedBiller, setSelectedBiller] = useState<string>('');
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [meterType, setMeterType] = useState<'prepaid' | 'postpaid'>('prepaid');
  const [quantity, setQuantity] = useState(1);
  const [pin, setPin] = useState('');
  const [stage, setStage] = useState<'form' | 'pin' | 'receipt'>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [receipt, setReceipt] = useState<PurchaseReceipt | null>(null);
  const [failedReceipt, setFailedReceipt] = useState<{ message: string; refunded: boolean; reference?: string } | null>(null);
  const [idempotencyKey] = useState(() => `${props.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const NETWORKS = ['MTN', 'AIRTEL', 'GLO', '9MOBILE'];

  const plan = props.plans?.find((p) => p.planCode === selectedPlan);
  const biller = props.billers?.find((b) => b.code === selectedBiller);

  const computedTotal = useMemo(() => {
    if (props.kind === 'data' && plan) return plan.priceKobo;
    if (props.kind === 'cable' && biller?.fixedPriceKobo) return biller.fixedPriceKobo;
    if (props.kind === 'education' && biller?.priceKobo) return biller.priceKobo * quantity;
    if (props.showAmount && amount) {
      const naira = Number(amount) || 0;
      if (props.kind === 'education' && biller?.priceKobo) return biller.priceKobo * quantity;
      return naira * 100;
    }
    return null;
  }, [props.kind, plan, biller, amount, quantity, props.showAmount]);

  function validateForm(): boolean {
    setError(null);
    setFieldErrors({});
    if (props.showNetworkPicker && !network) {
      setError('Select a network.');
      return false;
    }
    if (props.plans && !selectedPlan) {
      setError('Select a data plan.');
      return false;
    }
    if (props.billers && !selectedBiller) {
      setError('Select an option.');
      return false;
    }
    if (!recipient.trim()) {
      setError(`Enter the ${props.needsRecipientLabel.toLowerCase()}.`);
      return false;
    }
    if (props.showAmount) {
      const naira = Number(amount);
      const min = (props.minAmount ?? 50) / 100;
      const max = (props.maxAmount ?? 500000) / 100;
      if (!naira || naira < min || naira > max) {
        setError(`Amount must be between ₦${min.toLocaleString()} and ₦${max.toLocaleString()}.`);
        return false;
      }
    }
    return true;
  }

  async function submitPurchase(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length < 4) {
      setError('Enter your 4–6 digit transaction PIN.');
      return;
    }
    setBusy(true);
    setError(null);
    setFailedReceipt(null);
    try {
      let data: PurchaseReceipt | null = null;

      if (props.kind === 'airtime') {
        data = await api.post<PurchaseReceipt>('/api/v1/services/airtime', {
          network, phone: recipient.trim(), amount: Number(amount), pin, idempotencyKey,
        });
      } else if (props.kind === 'data') {
        data = await api.post<PurchaseReceipt>('/api/v1/services/data', {
          planCode: selectedPlan, phone: recipient.trim(), pin, idempotencyKey,
        });
      } else if (props.kind === 'electricity') {
        data = await api.post<PurchaseReceipt>('/api/v1/services/electricity', {
          disco: selectedBiller, meterNumber: recipient.trim(), meterType, amount: Number(amount), phone: recipient.trim(), pin, idempotencyKey,
        });
      } else if (props.kind === 'cable') {
        data = await api.post<PurchaseReceipt>('/api/v1/services/cable', {
          provider: biller?.name || selectedBiller, packageCode: selectedBiller, smartcardNumber: recipient.trim(), phone: recipient.trim(), pin, idempotencyKey,
        });
      } else {
        data = await api.post<PurchaseReceipt>('/api/v1/services/education', {
          examBody: selectedBiller, quantity, phone: recipient.trim(), pin, idempotencyKey,
        });
      }

      setReceipt(data);
      setStage('receipt');
      setPin('');
      props.onDone?.();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'VALIDATION_ERROR' && err.details) {
          setFieldErrors(err.details as Record<string, string[]>);
          setError(err.message);
        } else if (err.code === 'TRANSACTION_FAILED') {
          const details = err.details as { refunded?: boolean; reference?: string } | undefined;
          setFailedReceipt({ message: err.message, refunded: Boolean(details?.refunded), reference: details?.reference });
          setStage('receipt');
          setPin('');
        } else {
          setError(err.message);
        }
      } else {
        setError('Purchase failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  // ── Receipt stage ──────────────────────────────────────────────────────
  if (stage === 'receipt') {
    const pending = receipt?.status === 'pending';
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl ${
          pending ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
        }`}>
          {pending ? '⏳' : '✓'}
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          {pending ? 'Transaction processing' : 'Transaction successful'}
        </h2>
        {receipt ? (
          <>
            <p className="mt-1 text-sm text-slate-500">{receipt.message}</p>
            <div className="mt-5 space-y-2.5 rounded-xl bg-slate-50 p-4 text-left text-sm">
              <Row label="Reference"><span className="font-mono text-xs">{receipt.reference}</span></Row>
              <Row label="Amount">{formatNaira(receipt.amountNaira * 100)}</Row>
              {receipt.token ? <Row label="Token/PIN"><span className="font-mono font-bold">{receipt.token}</span></Row> : null}
              {receipt.units ? <Row label="Units">{receipt.units}</Row> : null}
              {receipt.serialNumber ? <Row label="Serial">{receipt.serialNumber}</Row> : null}
              <Row label="Status"><Badge status={receipt.status} /></Row>
            </div>
          </>
        ) : failedReceipt ? (
          <>
            <p className="mt-1 text-sm text-red-600">{failedReceipt.message}</p>
            {failedReceipt.refunded ? (
              <div className="mt-4"><Alert kind="success">Your wallet has been refunded automatically.</Alert></div>
            ) : null}
            {failedReceipt.reference ? (
              <p className="mt-2 font-mono text-xs text-slate-400">{failedReceipt.reference}</p>
            ) : null}
          </>
        ) : null}
        <div className="mt-6 flex gap-3">
          <button className="btn-secondary flex-1 py-2.5" onClick={() => { setStage('form'); setReceipt(null); setFailedReceipt(null); }}>
            New purchase
          </button>
          <a href="/transactions" className="btn-primary flex-1 py-2.5 text-center">History</a>
        </div>
      </div>
    );
  }

  // ── PIN stage ──────────────────────────────────────────────────────────
  if (stage === 'pin') {
    return (
      <div className="card mx-auto max-w-md p-6">
        <button className="mb-3 text-xs font-semibold text-slate-500 hover:underline" onClick={() => setStage('form')}>← Back</button>
        <h2 className="text-lg font-bold text-slate-900">Authorize with PIN</h2>
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
          <Row label="Total"><span className="font-bold">{computedTotal !== null ? formatNaira(computedTotal) : '—'}</span></Row>
        </div>
        {error ? <div className="mt-3"><Alert kind="error">{error}</Alert></div> : null}
        <form onSubmit={submitPurchase} className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="pin">Transaction PIN</label>
            <input
              id="pin"
              className="input text-center text-2xl tracking-[0.5em]"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              autoFocus
              required
            />
            <p className="mt-1.5 text-xs text-slate-400">
              Your PIN is verified server-side with attempt limits — five wrong tries locks authorization for 15 minutes.
            </p>
          </div>
          <button type="submit" className="btn-primary w-full py-3" disabled={busy || pin.length < 4}>
            {busy ? 'Processing…' : `Pay ${computedTotal !== null ? formatNaira(computedTotal) : ''}`}
          </button>
        </form>
      </div>
    );
  }

  // ── Form stage ────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-xl font-bold text-slate-900">{props.title}</h1>
      <p className="mt-1 text-sm text-slate-500">{props.description}</p>
      {error ? <div className="mt-4"><Alert kind="error">{error}</Alert></div> : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (validateForm()) setStage('pin');
        }}
        className="card mt-4 space-y-4 p-5"
      >
        {props.showNetworkPicker ? (
          <div>
            <span className="label">Network</span>
            <div className="grid grid-cols-4 gap-2">
              {NETWORKS.map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => { setNetwork(n); setSelectedPlan(''); props.onNetworkChange?.(n); }}
                  className={`rounded-lg border px-2 py-2.5 text-xs font-bold transition-colors ${
                    network === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300'
                  }`}
                >
                  {n === '9MOBILE' ? '9mobile' : n}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {props.showProviderPicker && props.billers ? (
          <div>
            <label className="label" htmlFor="biller">Provider</label>
            {props.billersLoading ? (
              <p className="text-sm text-slate-400">Loading providers…</p>
            ) : (
              <select id="biller" className="input" value={selectedBiller} onChange={(e) => setSelectedBiller(e.target.value)} required>
                <option value="">Select a provider…</option>
                {props.billers!.map((b) => (
                  <option key={b.code} value={b.code}>{b.name}</option>
                ))}
              </select>
            )}
          </div>
        ) : null}

        {props.plans ? (
          <div>
            <label className="label" htmlFor="plan">Data plan</label>
            {props.plansLoading ? (
              <p className="text-sm text-slate-400">Loading plans…</p>
            ) : props.plans.length === 0 ? (
              <p className="text-sm text-slate-400">No plans available for this network yet.</p>
            ) : (
              <select id="plan" className="input" value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)} required>
                <option value="">Select a plan…</option>
                {props.plans!.map((p) => (
                  <option key={p.planCode} value={p.planCode}>
                    {p.name} — {formatNaira(p.priceKobo)}{p.validityDays ? ` · ${p.validityDays} days` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : null}

        {props.showQuantity ? (
          <div>
            <label className="label" htmlFor="qty">Quantity</label>
            <input id="qty" type="number" min={1} max={10} className="input" value={quantity} onChange={(e) => setQuantity(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
          </div>
        ) : null}

        <div>
          <label className="label" htmlFor="recipient">{props.needsRecipientLabel}</label>
          <input
            id="recipient"
            className="input"
            placeholder={props.needsRecipientPlaceholder}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            required
          />
        </div>

        {props.showMeterType ? (
          <div>
            <span className="label">Meter type</span>
            <div className="grid grid-cols-2 gap-2">
              {(['prepaid', 'postpaid'] as const).map((mt) => (
                <button
                  type="button"
                  key={mt}
                  onClick={() => setMeterType(mt)}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold capitalize transition-colors ${
                    meterType === mt ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {props.showAmount ? (
          <div>
            <label className="label" htmlFor="amount">Amount (₦)</label>
            <input
              id="amount"
              type="number"
              className="input"
              min={1}
              placeholder="e.g. 1000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            {fieldErrors.amount ? <p className="mt-1 text-xs text-red-600">{fieldErrors.amount[0]}</p> : null}
          </div>
        ) : null}

        <div className="rounded-xl bg-brand-50 p-4 text-sm">
          <Row label="Total to pay">
            <span className="font-bold text-brand-800">
              {computedTotal !== null ? formatNaira(computedTotal) : 'Select an option'}
            </span>
          </Row>
        </div>

        <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
          Continue to PIN
        </button>
        <p className="text-center text-xs text-slate-400">
          Prices are verified on the server at purchase time. Failed purchases are refunded automatically.
        </p>
      </form>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-800">{children}</span>
    </div>
  );
}
