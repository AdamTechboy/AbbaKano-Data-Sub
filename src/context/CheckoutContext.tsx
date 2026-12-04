import React, { createContext, useContext, useState, useCallback } from 'react';
import { TransactionRecord, TransactionType, PurchaseResult } from '@/types/records';
import { TelcoNetworkId } from '@/constants/telco';
import { api, ApiError, isApiConfigured, getApiConfigError } from '@/lib/api';
import { useApp } from './AppContext';
import { authenticateBiometric, getBiometricTransactionPin, clearBiometricTransactionPin } from '@/services/biometricService';

export interface CheckoutDraft {
  type: TransactionType;
  title: string;
  serviceName: string;
  network?: TelcoNetworkId | string;
  recipient: string;
  planName?: string;
  planId?: string;
  amount: number;
  fee: number;
  billerName?: string;
  units?: string;
  /** Backend plan/product code (from /api/v1/services/data/plans or biller catalogue) */
  planToken?: string;
  /** Meter / smartcard / decoder number for electricity & cable */
  meterNumber?: string;
  /** Electricity meter type (prepaid / postpaid) */
  meterType?: string;
  /** Unique idempotency key pinned to this specific checkout instance */
  idempotencyKey?: string;
  metadata?: Record<string, any>;
  onSuccess?: () => void;
}

interface CheckoutContextType {
  isSheetOpen: boolean;
  isPinModalOpen: boolean;
  isReceiptOpen: boolean;
  isProcessing: boolean;
  paymentSuccessCount: number;
  draft: CheckoutDraft | null;
  activeReceipt: TransactionRecord | null;
  purchaseError: string | null;
  startCheckout: (draft: CheckoutDraft) => void;
  closeSheet: () => void;
  proceedToPin: () => void;
  cancelPin: () => void;
  verifyPinAndExecute: (pin: string) => Promise<{ success: boolean; error?: string }>;
  verifyBiometricAndExecute: () => Promise<{ success: boolean; error?: string }>;
  closeReceipt: () => void;
  quickRepeatLast: () => void;
}

const CheckoutContext = createContext<CheckoutContextType | undefined>(undefined);

export const CheckoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { refreshData, setMainBalance } = useApp();
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [paymentSuccessCount, setPaymentSuccessCount] = useState(0);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const isExecutingRef = React.useRef(false);
  const [activeReceipt, setActiveReceipt] = useState<TransactionRecord | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const startCheckout = (newDraft: CheckoutDraft) => {
    const withIdempotency: CheckoutDraft = {
      ...newDraft,
      idempotencyKey: newDraft.idempotencyKey || `mob-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
    };
    setDraft(withIdempotency);
    setPurchaseError(null);
    setIsProcessing(false);
    isExecutingRef.current = false;
    setIsSheetOpen(true);
    setIsPinModalOpen(false);
    setIsReceiptOpen(false);
  };

  const closeSheet = () => {
    if (isExecutingRef.current) return;
    setIsSheetOpen(false);
  };

  const proceedToPin = () => {
    setIsSheetOpen(false);
    setIsPinModalOpen(true);
  };

  const cancelPin = () => {
    if (isExecutingRef.current) return; // Disallow cancelling while transaction in-flight
    setIsPinModalOpen(false);
  };

  const executePurchase = useCallback(async (draft: CheckoutDraft, pin: string): Promise<PurchaseResult> => {
    // Amounts are computed server-side; the client amount is display-only.
    const body: Record<string, unknown> = {
      pin,
      idempotencyKey: draft.idempotencyKey,
    };

    switch (draft.type) {
      case 'AIRTIME':
        body.network = String(draft.network || '').toUpperCase();
        body.phone = draft.recipient;
        body.amount = Math.round(draft.amount);
        return api.postData<PurchaseResult>('/api/v1/services/airtime', body, {
          headers: { 'Idempotency-Key': draft.idempotencyKey || '' },
        });
      case 'DATA':
        body.planCode = draft.planToken || draft.planId || '';
        body.phone = draft.recipient;
        return api.postData<PurchaseResult>('/api/v1/services/data', body, {
          headers: { 'Idempotency-Key': draft.idempotencyKey || '' },
        });
      case 'ELECTRICITY':
        body.disco = String(draft.network || '').toUpperCase();
        body.meterNumber = draft.meterNumber || draft.recipient;
        body.meterType = draft.meterType || 'prepaid';
        body.amount = Math.round(draft.amount);
        body.phone = draft.metadata?.customerPhone || draft.recipient;
        return api.postData<PurchaseResult>('/api/v1/services/electricity', body, {
          headers: { 'Idempotency-Key': draft.idempotencyKey || '' },
        });
      case 'CABLE_TV':
        body.provider = draft.billerName || String(draft.network || '');
        body.packageCode = draft.planToken || draft.planId || '';
        body.smartcardNumber = draft.meterNumber || draft.recipient;
        body.phone = draft.metadata?.customerPhone || draft.recipient;
        return api.postData<PurchaseResult>('/api/v1/services/cable', body, {
          headers: { 'Idempotency-Key': draft.idempotencyKey || '' },
        });
      case 'EDUCATION':
        body.examBody = String(draft.network || '').toUpperCase();
        body.quantity = draft.metadata?.quantity || 1;
        body.phone = draft.recipient;
        return api.postData<PurchaseResult>('/api/v1/services/education', body, {
          headers: { 'Idempotency-Key': draft.idempotencyKey || '' },
        });
      default:
        throw new Error('Unsupported transaction type.');
    }
  }, []);

  const verifyPinAndExecute = useCallback(async (pin: string): Promise<{ success: boolean; error?: string }> => {
    if (!draft || pin.length < 4) return { success: false, error: 'Enter your transaction PIN.' };
    if (isExecutingRef.current) return { success: false, error: 'Transaction is already being processed.' };

    isExecutingRef.current = true;
    setIsProcessing(true);
    setPurchaseError(null);

    try {
      if (!isApiConfigured()) {
        throw new Error(getApiConfigError() || 'API is not configured for this build.');
      }

      const result = await executePurchase(draft, pin);
      const statusLower = String(result.status || '').toLowerCase();

      const newTx: TransactionRecord = {
        id: result.reference,
        reference: result.reference,
        type: draft.type,
        title: draft.title,
        description: `${draft.serviceName} to ${draft.recipient}`,
        amount: result.amountNaira ?? draft.amount,
        fee: draft.fee,
        // The backend status is authoritative. Pending is shown as PENDING —
        // never upgraded to successful on the client.
        status:
          statusLower === 'successful' ? 'SUCCESSFUL'
          : statusLower === 'failed' ? 'FAILED'
          : 'PENDING',
        date: 'Just now',
        timestamp: Date.now(),
        network: draft.network,
        recipient: draft.recipient,
        billerName: draft.billerName,
        token: result.token,
        serialNumber: result.serialNumber,
        units: result.units,
        metadata: result.receipt ? { ...result.receipt } : draft.metadata,
      };

      if (statusLower === 'failed') {
        // Failed transactions are refunded server-side.
        setActiveReceipt(newTx);
        setIsPinModalOpen(false);
        setIsReceiptOpen(true);
        setPurchaseError(null);
        void refreshData();
        return { success: false, error: result.message || 'Purchase failed. Your wallet has been refunded.' };
      }

      setActiveReceipt(newTx);
      setIsPinModalOpen(false);
      setIsReceiptOpen(true);
      if (statusLower === 'successful') {
        setPaymentSuccessCount((prev) => prev + 1);
      }

      if (typeof result.balanceKobo === 'number') {
        setMainBalance(result.balanceKobo / 100);
      }

      void refreshData();

      if (draft.onSuccess) {
        try { draft.onSuccess(); } catch {}
      }
      return { success: statusLower !== 'failed' };
    } catch (err) {
      let msg = 'Purchase failed. Please try again.';
      if (err instanceof ApiError) {
        msg = err.message;
        if (err.code === 'INVALID_PIN') {
          msg = 'Incorrect transaction PIN. Please try again.';
          await clearBiometricTransactionPin().catch(() => {});
        } else if (err.code === 'PIN_LOCKED') {
          msg = 'Your transaction PIN is locked after too many attempts. Try again in a few minutes.';
        }
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      setPurchaseError(msg);
      return { success: false, error: msg };
    } finally {
      isExecutingRef.current = false;
      setIsProcessing(false);
    }
  }, [draft, executePurchase, refreshData, setMainBalance]);

  const verifyBiometricAndExecute = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    if (isExecutingRef.current) return { success: false, error: 'Transaction is already being processed.' };
    try {
      await authenticateBiometric('Authorize this payment');
      const pin = await getBiometricTransactionPin();
      if (!pin) {
        const msg = 'Please enter your 4-digit transaction payment PIN on the keypad once to enable biometric checkout.';
        setPurchaseError(msg);
        return { success: false, error: msg };
      }
      const res = await verifyPinAndExecute(pin);
      if (!res.success) {
        const errLower = (res.error || '').toLowerCase();
        if (errLower.includes('pin') || errLower.includes('password') || errLower.includes('unauthorized')) {
          await clearBiometricTransactionPin();
          const cleanErr = 'Incorrect transaction PIN. Please enter your 4-digit PIN on the keypad to link fingerprint.';
          setPurchaseError(cleanErr);
          return { success: false, error: cleanErr };
        }
      }
      return res;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Biometric authorization was not completed.';
      setPurchaseError(msg);
      return { success: false, error: msg };
    }
  }, [verifyPinAndExecute]);

  const closeReceipt = () => {
    setIsReceiptOpen(false);
    setDraft(null);
    setPurchaseError(null);
  };

  const quickRepeatLast = () => {
    if (activeReceipt) {
      setIsReceiptOpen(false);
      startCheckout({
        type: activeReceipt.type,
        title: activeReceipt.title,
        serviceName: activeReceipt.title,
        network: activeReceipt.network,
        recipient: activeReceipt.recipient,
        amount: activeReceipt.amount,
        fee: activeReceipt.fee,
        billerName: activeReceipt.billerName,
      });
    }
  };

  return (
    <CheckoutContext.Provider
      value={{
        isSheetOpen,
        isPinModalOpen,
        isReceiptOpen,
        isProcessing,
        paymentSuccessCount,
        draft,
        activeReceipt,
        purchaseError,
        startCheckout,
        closeSheet,
        proceedToPin,
        cancelPin,
        verifyPinAndExecute,
        verifyBiometricAndExecute,
        closeReceipt,
        quickRepeatLast,
      }}
    >
      {children}
    </CheckoutContext.Provider>
  );
};

export function useCheckout() {
  const context = useContext(CheckoutContext);
  if (!context) throw new Error('useCheckout must be used within a CheckoutProvider');
  return context;
}
