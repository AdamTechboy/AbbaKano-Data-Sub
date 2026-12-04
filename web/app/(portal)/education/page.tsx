"use client";

import { useEffect, useState } from 'react';
import { PurchaseForm, BillerOption } from '@/components/portal/purchase-form';
import { Alert } from '@/components/ui/primitives';

export default function EducationPage() {
  const [billers, setBillers] = useState<BillerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/v1/services/billers?service=education')
      .then((r) => r.json())
      .then((payload) => {
        if (!alive) return;
        if (payload?.success) {
          setBillers(payload.data.billers as BillerOption[]);
          setNotice(payload.data.billers.length === 0 ? 'No exam PIN products are enabled yet. The administrator can add them in the dashboard.' : null);
        } else {
          setNotice(payload?.error?.message || 'Could not load exam products.');
        }
      })
      .catch(() => alive && setNotice('Network error while loading exam products.'))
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
        kind="education"
        title="Exam PINs"
        description="WAEC, NECO, NABTEB and JAMB result checker / registration PINs."
        needsRecipientLabel="Phone number to receive PINs"
        needsRecipientPlaceholder="08012345678"
        showProviderPicker
        showQuantity
        billers={billers}
        billersLoading={loading}
      />
    </div>
  );
}
