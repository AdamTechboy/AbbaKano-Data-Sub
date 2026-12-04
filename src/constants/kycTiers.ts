import { KycTierInfo } from '@/types/records';

/**
 * KYC tier definitions (UI copy describing the platform's verification
 * levels). This replaces the MOCK_KYC_TIERS fixture that used to come from
 * the mock data file — no fake user records involved.
 */
export const KYC_TIERS: KycTierInfo[] = [
  {
    tier: 'Tier 1',
    title: 'Basic Account',
    dailyLimit: '₦50,000 daily',
    maxWalletBalance: '₦50,000',
    virtualAccounts: true,
    status: 'active',
    requirements: ['Verified phone number', 'Nigerian mobile network', 'Active account'],
  },
  {
    tier: 'Tier 2',
    title: 'Verified Account',
    dailyLimit: '₦200,000 daily',
    maxWalletBalance: '₦200,000',
    virtualAccounts: true,
    status: 'locked',
    requirements: ['BVN or valid government ID', 'Selfie verification', 'Tier 1 completed'],
  },
  {
    tier: 'Tier 3',
    title: 'Premium Account',
    dailyLimit: '₦5,000,000 daily',
    maxWalletBalance: '₦5,000,000',
    virtualAccounts: true,
    status: 'locked',
    requirements: ['Proof of address', 'Enhanced due diligence review', 'Tier 2 completed'],
  },
];
