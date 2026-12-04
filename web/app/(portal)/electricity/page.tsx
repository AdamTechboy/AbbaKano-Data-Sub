"use client";

import { useEffect, useState } from 'react';
import { PurchaseForm, BillerOption } from '@/components/portal/purchase-form';
import { Alert } from '@/components/ui/primitives';

export default function ElectricityPage() {
  const [billers, setBillers] = useState<BillerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/v1/services/billers?service=electricity')
      .then((r) => r.json())
      .then((payload) => {
        if (!alive) return;
        if (payload?.success) {
          setBillers(payload.data.billers as BillerOption[]);
          setNotice(payload.data.billers.length === 0 ? 'No electricity providers are enabled yet. The administrator can add them in the dashboard.' : null);
        } else {
          setNotice(payload?.error?.message || 'Could not load electricity providers.');
        }
      })
      .catch(() => alive && setNotice('Network error while loading providers.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      {notice ? (
        <div className="mx-auto max-w-lg"><Alert kind="warning">{notice}</Alert></div>
      ) : null}
      <PurchaseForm
        kind="electricity"
        title="Electricity payment"
        description="Prepaid and postpaid meter top-ups. Your token is generated on confirmation."
        needsRecipientLabel="Meter number"
        needsRecipientPlaceholder="Enter your meter number"
        showProviderPicker
        showMeterType
        showAmount
        minAmount={100_000}   // ₦1,000
        maxAmount={5_000_000} // ₦50,000
        billers={billers}
        billersLoading={loading}
      />
    </div>
  );
}
