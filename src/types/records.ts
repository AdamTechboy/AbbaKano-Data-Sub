import { TelcoNetworkId } from '@/constants/telco';

/**
 * Shared record types used across screens, contexts and services.
 * These moved out of `constants/mockData.ts` so production code never needs
 * to import from a mock fixtures file.
 */

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  kycTier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  tierLabel: string;
  agentDiscount: number;
  referralCode: string;
  referralCount: number;
  referralEarnings: number;
  notificationCount: number;
  avatarUrl: string;
}

export interface VirtualAccount {
  bankName: string;
  accountNumber: string;
  accountName: string;
  logoColor?: string;
  feeInfo?: string;
  recommended?: boolean;
}

export interface DataPlan {
  id: string;
  network: TelcoNetworkId;
  type: 'SME' | 'CORPORATE' | 'DIRECT' | 'GENERAL';
  /** Legacy alias of `type` kept for existing screens. */
  planType?: string;
  dataAmount: string;
  validity: string;
  price: number;
  resellerDiscount: number;
  /** Backend plan code (server-authoritative pricing key). */
  planToken?: string;
  purchaseAvailable?: boolean;
}

export interface UtilityBiller {
  id: string;
  category: 'ELECTRICITY' | 'CABLE_TV' | 'EDUCATION';
  name: string;
  code: string;
  logo?: any;
  brandColor?: string;
  packages?: { id: string; name: string; price: number }[];
}

export type TransactionStatus = 'SUCCESSFUL' | 'PENDING' | 'FAILED';
export type TransactionType =
  | 'DATA'
  | 'AIRTIME'
  | 'ELECTRICITY'
  | 'CABLE_TV'
  | 'EDUCATION'
  | 'FUND_WALLET';

export interface TransactionRecord {
  id: string;
  reference: string;
  type: TransactionType;
  title: string;
  description: string;
  amount: number;
  fee: number;
  status: TransactionStatus;
  date: string;
  timestamp: number;
  network?: TelcoNetworkId | string;
  recipient: string;
  billerName?: string;
  token?: string;
  serialNumber?: string;
  units?: string;
  metadata?: Record<string, any>;
}

export interface KycTierInfo {
  tier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  title: string;
  dailyLimit: string;
  maxWalletBalance: string;
  virtualAccounts: boolean;
  status: 'active' | 'pending' | 'locked';
  requirements: string[];
}

/** Purchase API result (web/app/api/v1/services/*). */
export interface PurchaseResult {
  reference: string;
  status: 'successful' | 'failed' | 'pending';
  message: string;
  amountNaira: number;
  balanceKobo: number;
  token?: string;
  units?: string;
  serialNumber?: string;
  receipt?: {
    productName: string;
    recipient: string;
    createdAt: string;
    providerReference?: string;
  };
}
