"use client";

import { PurchaseForm } from '@/components/portal/purchase-form';

export default function AirtimePage() {
  return (
    <PurchaseForm
      kind="airtime"
      title="Buy airtime"
      description="Top up any Nigerian network instantly. Minimum ₦50 per recharge."
      needsRecipientLabel="Phone number"
      needsRecipientPlaceholder="08012345678"
      showNetworkPicker
      showAmount
      minAmount={5_000}    // ₦50 in kobo
      maxAmount={1_000_000} // ₦10,000
    />
  );
}
