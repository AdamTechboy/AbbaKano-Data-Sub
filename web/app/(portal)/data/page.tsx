"use client";

import { useEffect, useState } from 'react';
import { PurchaseForm, PlanOption } from '@/components/portal/purchase-form';
import { Alert } from '@/components/ui/primitives';

const NETWORKS = ['MTN', 'AIRTEL', 'GLO', '9MOBILE'];

export default function DataPage() {
  const [network, setNetwork] = useState('MTN');
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch(`/api/v1/services/data/plans?network=${network}`)
      .then((r) => r.json())
      .then((payload) => {
        if (!alive) return;
        if (payload?.success) {
          setPlans(payload.data.plans as PlanOption[]);
          setError(null);
          setSetupRequired(false);
        } else {
          setSetupRequired(payload?.error?.code === 'SETUP_REQUIRED');
          setError(payload?.error?.message || 'Could not load plans.');
          setPlans([]);
        }
      })
      .catch(() => alive && setError('Network error while loading plans.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [network]);

  return (
    <div className="space-y-4">
      {setupRequired || error ? (
        <div className="mx-auto max-w-lg">
          <Alert kind="warning">{setupRequired ? 'The data catalogue is unavailable until the platform database is configured.' : error}</Alert>
        </div>
      ) : null}
      <PurchaseForm
        kind="data"
        title="Buy data"
        description="Instant bundles for all four Nigerian networks. Prices come from the live catalogue."
        needsRecipientLabel="Recipient phone number"
        needsRecipientPlaceholder="08012345678"
        showNetworkPicker
        onNetworkChange={setNetwork}
        plans={plans}
        plansLoading={loading}
      />
      <p className="hidden">{NETWORKS.join(',')}</p>
    </div>
  );
}
