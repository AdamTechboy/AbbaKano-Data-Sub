"use client";

import { useEffect, useState } from 'react';
import { PurchaseForm, BillerOption } from '@/components/portal/purchase-form';
import { Alert } from '@/components/ui/primitives';

export default function CableTvPage() {
  const [billers, setBillers] = useState<BillerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/v1/services/billers?service=cable_tv')
      .then((r) => r.json())
      .then((payload) => {
        if (!alive) return;
        if (payload?.success) {
          setBillers(payload.data.billers as BillerOption[]);
          setNotice(payload.data.billers.length === 0 ? 'No TV packages are enabled yet. The administrator can add them in the dashboard.' : null);
        } else {
          setNotice(payload?.error?.message || 'Could not load TV packages.');
        }
      })
      .catch(() => alive && setNotice('Network error while loading packages.'))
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
        kind="cable"
        title="Cable TV subscription"
        description="DStv, GOtv and Startimes renewals for your smartcard or IUC number."
        needsRecipientLabel="Smartcard / IUC number"
        needsRecipientPlaceholder="Enter smartcard or IUC number"
        showProviderPicker
        billers={billers}
        billersLoading={loading}
      />
    </div>
  );
}
