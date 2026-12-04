/**
 * Shared record types.
 *
 * This file previously held fabricated users, balances, transactions and
 * virtual accounts ("MOCK_*" fixtures). All fake financial data has been
 * REMOVED — production flows read real records from the backend API.
 * The types now live in `src/types/records.ts` and are re-exported here for
 * compatibility with existing imports.
 */

export type {
  UserProfile,
  VirtualAccount,
  DataPlan,
  UtilityBiller,
  TransactionStatus,
  TransactionType,
  TransactionRecord,
  KycTierInfo,
  PurchaseResult,
} from '@/types/records';
