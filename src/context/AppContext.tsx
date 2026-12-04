import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Appearance, AppState, AppStateStatus } from 'react-native';
import { VirtualAccount, TransactionRecord, KycTierInfo } from '@/types/records';
import { KYC_TIERS } from '@/constants/kycTiers';
import { getPalette, setActiveThemeMode, PaletteType } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { api, apiData, ApiError, isApiConfigured } from '@/lib/api';
import { preloadDataPlans } from '@/services/dataService';
import { useAuth, AuthUser } from './AuthContext';

export type ThemePreference = 'system' | 'dark' | 'light';

interface AppContextType {
  user: AuthUser;
  mainBalance: number;
  setMainBalance: React.Dispatch<React.SetStateAction<number>>;
  referralCommissionBalance: number;
  isBalanceMasked: boolean;
  toggleBalanceMask: () => void;
  virtualAccounts: VirtualAccount[];
  loadVirtualAccounts: () => Promise<void>;
  requiresNin: boolean;
  generateVirtualAccountsWithNin: (nin: string) => Promise<{ success: boolean; accounts?: VirtualAccount[]; error?: string }>;
  transactions: TransactionRecord[];
  kycTiers: KycTierInfo[];
  refreshData: (force?: boolean) => Promise<void>;
  withdrawCommission: () => Promise<boolean>;
  updateKycTier: (tier: KycTierInfo | KycTierInfo['tier']) => void;
  unreadNotifications: number;
  clearNotifications: () => void;
  // Theme
  themePreference: ThemePreference;
  effectiveTheme: 'dark' | 'light';
  isDark: boolean;
  setThemePreference: (pref: ThemePreference) => void;
  cycleTheme: () => void;
  theme: PaletteType;
}

export function formatBeneficiaryAccountName(rawAccountName?: string, userFullName?: string): string {
  const PREFIX = 'TECHBOYCOPY- '; // BRAND-CONFIG: final registered account-holder name pending owner input (docs/LAUNCH_CHECKLIST.md)
  const raw = (rawAccountName || '').trim();
  if (raw) {
    const namePart = raw
      .replace(/^ABBA\s*KANO\s*INVESTMENTS?\s*(?:LIMITED|LMITED)?\s*[-–:]*\s*/i, '')
      .replace(/^(?:TBC\s*VTU|TECHBOYCOPY|AbbaKano)\s*[-–:]*\s*/i, '')
      .replace(/\s*\([^)]*\)$/, '')
      .trim();
    const first = namePart.split(/\s+/)[0] || '';
    if (first) {
      return `${PREFIX}${first.toUpperCase()}`;
    }
  }
  const fallbackFirst = (userFullName || 'CUSTOMER').trim().split(/\s+/)[0] || 'CUSTOMER';
  return `${PREFIX}${fallbackFirst.toUpperCase()}`;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/**
 * Maps a server wallet movement to a UI transaction record.
 *
 * SECURITY FIX: statuses come from the backend verbatim. The previous
 * client-side mapping marked old PENDING transactions as SUCCESSFUL based on
 * elapsed time or the presence of a provider reference — that is forbidden.
 * A pending transaction stays PENDING until the backend confirms a final
 * status from the provider.
 */
function mapWalletMovement(m: {
  id: string;
  direction: string;
  type: string;
  amountKobo: number;
  reference: string;
  description: string;
  status: string;
  createdAt: string;
}): TransactionRecord {
  const statusMap: Record<string, TransactionRecord['status']> = {
    successful: 'SUCCESSFUL',
    success: 'SUCCESSFUL',
    pending: 'PENDING',
    failed: 'FAILED',
  };
  const typeMap: Record<string, TransactionRecord['type']> = {
    funding: 'FUND_WALLET',
    refund: 'FUND_WALLET',
    commission: 'FUND_WALLET',
    referral_reward: 'FUND_WALLET',
    purchase: 'DATA',
  };
  return {
    id: m.id,
    reference: m.reference,
    type: typeMap[m.type] || 'DATA',
    title: m.description || 'Wallet activity',
    description: m.description,
    amount: m.amountKobo / 100,
    fee: 0,
    status: statusMap[String(m.status || '').toLowerCase()] || 'PENDING',
    date: m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-NG') : 'Recently',
    timestamp: m.createdAt ? new Date(m.createdAt).getTime() : Date.now(),
    recipient: '',
    metadata: { direction: m.direction, movementType: m.type },
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const contextUser: AuthUser = user || { id: 'guest', name: 'Guest', phone: '', email: null, role: 'user' };

  const [mainBalance, setMainBalance] = useState<number>(0);
  const [referralCommissionBalance, setReferralCommissionBalance] = useState<number>(0);
  const [isBalanceMasked, setIsBalanceMasked] = useState<boolean>(false);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [virtualAccounts, setVirtualAccounts] = useState<VirtualAccount[]>([]);
  const [requiresNin, setRequiresNin] = useState<boolean>(false);
  const [kycTiers, setKycTiers] = useState<KycTierInfo[]>(KYC_TIERS);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);

  // ── Theme State ──────────────────────────────────────────────────────────
  const [themePreference, setThemePreference] = useState<ThemePreference>('system');
  const [systemScheme, setSystemScheme] = useState<'dark' | 'light'>(
    Appearance.getColorScheme() === 'light' ? 'light' : 'dark'
  );

  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme === 'light' ? 'light' : 'dark');
    });
    return () => subscription.remove();
  }, []);

  const effectiveTheme: 'dark' | 'light' =
    themePreference === 'system' ? systemScheme : themePreference;
  setActiveThemeMode(effectiveTheme);
  const theme = getPalette(effectiveTheme);

  const cycleTheme = () => {
    setThemePreference((curr) => {
      if (curr === 'system') return 'dark';
      if (curr === 'dark') return 'light';
      return 'system';
    });
  };

  // ── Refresh throttle refs ────────────────────────────────────────────────
  const lastRefreshRef = useRef<number>(0);
  const refreshInFlightRef = useRef<boolean>(false);

  // ── Virtual accounts (direct bank-transfer funding) ──────────────────────
  const loadVirtualAccounts = useCallback(async () => {
    if (!user?.id || !isApiConfigured()) return;
    try {
      const data = await apiData<{
        available: boolean;
        accounts: { bankName: string; accountNumber: string; accountName: string }[];
        message?: string;
      }>('/api/v1/wallet/virtual-accounts');

      if (data?.available && Array.isArray(data.accounts) && data.accounts.length > 0) {
        const userFullName = (user.fullName || user.name || 'Customer').trim();
        setVirtualAccounts(
          data.accounts
            .filter((a) => a.bankName && a.accountNumber)
            .map((a) => ({
              bankName: a.bankName,
              accountNumber: a.accountNumber,
              accountName: formatBeneficiaryAccountName(a.accountName, userFullName),
              recommended: true,
            }))
        );
        setRequiresNin(false);
      } else {
        // No provider configured — show an honest empty state, never fake accounts.
        setVirtualAccounts([]);
        setRequiresNin(false);
      }
    } catch (err) {
      console.warn('Virtual accounts unavailable:', err instanceof Error ? err.message : err);
      setVirtualAccounts([]);
    }
  }, [user]);

  const generateVirtualAccountsWithNin = useCallback(
    async (_nin: string): Promise<{ success: boolean; accounts?: VirtualAccount[]; error?: string }> => {
      return {
        success: false,
        error:
          'Dedicated virtual accounts are not enabled yet. Wallet funding via Paystack is available; the platform owner can enable bank-transfer funding later.',
      };
    },
    []
  );

  // ── Fetch live data from backend (throttled) ─────────────────────────
  const refreshData = useCallback(async (force = false) => {
    if (!user || !isApiConfigured()) return;
    const now = Date.now();
    if (!force && now - lastRefreshRef.current < 2500) return;
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    lastRefreshRef.current = now;

    try {
      const overview = await apiData<{
        balanceKobo: number;
        pendingTransactions: number;
        referralEarningsKobo: number;
        commissionEarningsKobo: number;
        transactions: {
          id: string;
          direction: string;
          type: string;
          amountKobo: number;
          reference: string;
          description: string;
          status: string;
          createdAt: string;
        }[];
      }>('/api/v1/wallet/overview');

      setMainBalance((overview.balanceKobo ?? 0) / 100);
      setReferralCommissionBalance((overview.referralEarningsKobo ?? 0) / 100);
      setTransactions((overview.transactions || []).map(mapWalletMovement));
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        // Backend not configured yet — keep previous state; do not fake data.
        console.warn('[tbc-vtu] backend not configured yet');
      }
      // Keep previous state on other errors
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [user]);

  // Stable reference to refreshData for subscriptions
  const refreshDataRef = useRef(refreshData);
  useEffect(() => {
    refreshDataRef.current = refreshData;
  }, [refreshData]);

  // Preload data bundle plans, virtual accounts, and refresh on user login
  useEffect(() => {
    let isSubscribed = true;
    if (user) {
      queueMicrotask(() => {
        if (!isSubscribed) return;
        void refreshData(true);
        void loadVirtualAccounts();
        void preloadDataPlans();
      });
    } else {
      setMainBalance(0);
      setTransactions([]);
      setVirtualAccounts([]);
    }
    return () => {
      isSubscribed = false;
    };
  }, [user, refreshData, loadVirtualAccounts]);

  // Realtime balance and transaction sync with AppState lifecycle management
  useEffect(() => {
    if (!user?.id) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;

    const subscribeChannel = () => {
      if (channel) return;
      channel = supabase
        .channel(`realtime-user-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'wallets', filter: `user_id=eq.${user.id}` },
          () => {
            void refreshDataRef.current?.();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'vtu_transactions', filter: `user_id=eq.${user.id}` },
          () => {
            void refreshDataRef.current?.();
          }
        )
        .subscribe();
    };

    const unsubscribeChannel = () => {
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };

    if (AppState.currentState === 'active') {
      subscribeChannel();
    }

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        subscribeChannel();
        void refreshDataRef.current?.(true);
      } else {
        unsubscribeChannel();
      }
    });

    return () => {
      appStateSub.remove();
      unsubscribeChannel();
    };
  }, [user?.id]);

  const toggleBalanceMask = () => setIsBalanceMasked((prev) => !prev);
  const clearNotifications = () => setUnreadNotifications(0);

  // Referral rewards are credited to the wallet directly by the backend when
  // they settle — no separate "commission balance withdrawal" step exists.
  const withdrawCommission = useCallback(async () => {
    await refreshData(true);
    return true;
  }, [refreshData]);

  const updateKycTier = useCallback((tier: KycTierInfo | KycTierInfo['tier']) => {
    setKycTiers((current) => typeof tier === 'string'
      ? current.map((item) => item.tier === tier ? { ...item, status: 'active' } : item)
      : current.map((item) => item.tier === tier.tier ? tier : item));
  }, []);

  return (
    <AppContext.Provider
      value={{
        user: contextUser,
        mainBalance,
        setMainBalance,
        referralCommissionBalance,
        isBalanceMasked,
        toggleBalanceMask,
        virtualAccounts,
        loadVirtualAccounts,
        requiresNin,
        generateVirtualAccountsWithNin,
        transactions,
        kycTiers,
        refreshData,
        withdrawCommission,
        updateKycTier,
        unreadNotifications,
        clearNotifications,
        themePreference,
        effectiveTheme,
        isDark: effectiveTheme === 'dark',
        setThemePreference,
        cycleTheme,
        theme,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
}

export function useTheme() {
  return useApp().theme;
}
