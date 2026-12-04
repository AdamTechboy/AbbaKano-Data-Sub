import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BRAND, brandAliasEmail } from '@/constants/brand';
import * as Linking from 'expo-linking';
import { supabase, extractFunctionError } from '@/lib/supabase';
import { api, apiData, ApiError, isApiConfigured, getApiConfigError } from '@/lib/api';
import {
  authenticateBiometric,
  getBiometricLogin,
  saveBiometricLogin,
  clearBiometricLogin,
  saveBiometricTransactionPin,
  clearBiometricTransactionPin,
  clearAppLockPin,
} from '@/services/biometricService';

export interface AuthUser {
  id: string;
  fullName?: string;
  name?: string;
  phone: string;
  email?: string | null;
  username?: string;
  role: string;
  tierLabel?: string;
  referralCode?: string;
  referralCount?: number;
  referralEarnings?: number;
  referralCommissionBalance?: number;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  isPasswordRecovery: boolean;
  hydrate: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  biometricLogin: () => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (pin?: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  updatePassword: (password: string) => Promise<void>;
}

export interface RegisterPayload {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  pin: string;
  referralCode?: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isSyntheticEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.endsWith(`@${BRAND.aliasEmailDomain}`) || email.endsWith('@tbcvtu.internal');
}

function mapUser(user: {
  id: string;
  email?: string | null;
  phone?: string | null;
  user_metadata?: Record<string, unknown>;
}): AuthUser {
  const metadata = user.user_metadata || {};
  const rawPhone = (typeof metadata.phone === 'string' && metadata.phone)
    ? metadata.phone
    : (typeof (user as any).phone === 'string' && (user as any).phone)
      ? (user as any).phone
      : '';
  const fullName = typeof metadata.full_name === 'string'
    ? metadata.full_name
    : typeof metadata.name === 'string'
      ? metadata.name
      : undefined;

  const displayEmail = isSyntheticEmail(user.email) ? null : (user.email || null);

  return {
    id: user.id,
    fullName,
    name: fullName,
    phone: rawPhone,
    email: displayEmail,
    username: rawPhone || displayEmail || '',
    // NOTE: role is display-only. Platform roles are enforced by the backend
    // from the admin_roles table — never from client metadata.
    role: 'user',
  };
}

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('234')
    ? digits.slice(3)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits;
  if (!/^[789]\d{9}$/.test(local)) {
    throw new Error('Enter a valid Nigerian phone number.');
  }
  return `+234${local}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const hydrate = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        setUser(null);
      } else {
        const mapped = mapUser(data.user);
        // Profile details come from the platform API (server source of truth).
        if (isApiConfigured()) {
          try {
            const profile = await apiData<{
              fullName: string; phone: string | null; email: string | null; referralCode: string | null;
            }>('/api/v1/profile');
            if (profile) {
              mapped.fullName = profile.fullName || mapped.fullName;
              mapped.name = profile.fullName || mapped.name;
              mapped.phone = profile.phone || mapped.phone;
              mapped.referralCode = profile.referralCode || mapped.referralCode;
              mapped.email = profile.email && !isSyntheticEmail(profile.email) ? profile.email : mapped.email;
            }
          } catch {
            // profile endpoint unavailable — keep auth-level data
          }
        }
        setUser(mapped);
      }
    } catch (err) {
      setUser(null);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void hydrate();
    const applyRecoveryUrl = async (url: string | null) => {
      if (!url) return;
      const fragment = url.split('#')[1];
      if (!fragment) return;
      const params = new URLSearchParams(fragment);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (accessToken && refreshToken) {
        setIsPasswordRecovery(true);
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) console.error('Could not establish password recovery session:', error);
      }
    };
    void Linking.getInitialURL().then(applyRecoveryUrl);
    const urlSubscription = Linking.addEventListener('url', ({ url }: { url: string }) => {
      void applyRecoveryUrl(url);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
      setUser(session?.user ? mapUser(session.user) : null);
      setIsLoading(false);
    });
    return () => {
      subscription.subscription.unsubscribe();
      urlSubscription.remove();
    };
  }, [hydrate]);

  const login = useCallback(async (identifier: string, password: string) => {
    const normalizedIdentifier = identifier.trim();
    let credentials: { email: string; password: string } | { phone: string; password: string };
    try {
      credentials = normalizedIdentifier.includes('@')
        ? { email: normalizedIdentifier.toLowerCase(), password }
        : { phone: normalizePhone(normalizedIdentifier), password };
    } catch {
      throw new Error('Please enter a valid Nigerian phone number (e.g. 08012345678) or email address.');
    }
    let { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error && !normalizedIdentifier.includes('@')) {
      const cleanPhone = normalizedIdentifier.replace(/\D/g, '');
      if (cleanPhone) {
        const fallbackRes = await supabase.auth.signInWithPassword({
          email: brandAliasEmail(cleanPhone.slice(-10)),
          password,
        });
        if (fallbackRes.data?.user) {
          data = fallbackRes.data;
          error = null;
        }
      }
    }
    if (error || !data.user) {
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('network') || msg.includes('fetch') || msg.includes('timeout') || msg.includes('failed to fetch')) {
        throw new Error('Network connection error. Please check your internet connection and try again.');
      }
      throw new Error('Incorrect email/phone number or password. Please verify your login details and try again.');
    }
    await saveBiometricLogin(normalizedIdentifier, password);
    setUser(mapUser(data.user));
  }, []);

  const biometricLogin = useCallback(async () => {
    await authenticateBiometric('Sign in to TBC VTU');
    const credentials = await getBiometricLogin();
    if (!credentials) throw new Error('Sign in with your email and password once before using biometrics.');
    const normalizedIdentifier = credentials.identifier.trim();
    const signInCredentials = normalizedIdentifier.includes('@')
      ? { email: normalizedIdentifier.toLowerCase(), password: credentials.password }
      : { phone: normalizePhone(normalizedIdentifier), password: credentials.password };
    let { data, error } = await supabase.auth.signInWithPassword(signInCredentials);
    if (error && !normalizedIdentifier.includes('@')) {
      const cleanPhone = normalizedIdentifier.replace(/\D/g, '');
      if (cleanPhone) {
        const fallbackRes = await supabase.auth.signInWithPassword({
          email: brandAliasEmail(cleanPhone.slice(-10)),
          password: credentials.password,
        });
        if (fallbackRes.data?.user) {
          data = fallbackRes.data;
          error = null;
        }
      }
    }
    if (error || !data.user) {
      await clearBiometricLogin();
      throw error || new Error('Biometric sign-in could not be completed.');
    }
    setUser(mapUser(data.user));
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const rawEmail = payload.email?.trim().toLowerCase();
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      throw new Error('Please enter a valid email address or leave it blank.');
    }

    const cleanPhone = payload.phone.replace(/\D/g, '');
    const normalizedPhone = normalizePhone(payload.phone);

    // Registration runs through the platform backend (server-side validation,
    // profile + wallet creation, PIN hashing and referral linking).
    try {
      await api.post('/api/v1/auth/register', {
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        email: rawEmail || undefined,
        password: payload.password,
        pin: payload.pin,
        referralCode: payload.referralCode?.trim().toUpperCase() || undefined,
      });
    } catch (err) {
      if (err instanceof ApiError) throw new Error(err.message);
      if (!isApiConfigured()) throw new Error(getApiConfigError() || 'API is not configured.');
      throw new Error('Registration failed. Please check your connection and try again.');
    }

    // Sign in with the exact identity used at registration.
    const signInCredentials: { email: string; password: string } | { phone: string; password: string } = rawEmail
      ? { email: rawEmail, password: payload.password }
      : { phone: normalizedPhone, password: payload.password };

    let { data, error } = await supabase.auth.signInWithPassword(signInCredentials);
    if (error && !rawEmail) {
      const fallbackRes = await supabase.auth.signInWithPassword({
        email: brandAliasEmail(cleanPhone.slice(-10)),
        password: payload.password,
      });
      if (fallbackRes.data?.user) {
        data = fallbackRes.data;
        error = null;
      }
    }

    if (error || !data.user) throw error || new Error('Account created, but sign in failed.');
    await saveBiometricLogin(rawEmail || payload.phone, payload.password);
    await saveBiometricTransactionPin(payload.pin);
    setUser(mapUser(data.user));
  }, []);

  const logout = useCallback(async () => {
    await clearBiometricTransactionPin().catch(() => {});
    await clearAppLockPin().catch(() => {});
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async (pin?: string) => {
    if (!isApiConfigured()) {
      throw new Error(getApiConfigError() || 'API is not configured.');
    }
    try {
      await api.post('/api/v1/profile/delete', { pin });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'VALIDATION_ERROR' && !pin) {
          throw new Error('Enter your transaction PIN to confirm account deletion.');
        }
        throw new Error(err.message);
      }
      throw err;
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
    setUser(null);
    if (signOutError) {
      throw new Error('Your account was deleted, but this device could not clear its session. Please restart the app.');
    }
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<string> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) {
      throw new Error('Enter the email address linked to your account to reset your password.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: Linking.createURL('reset-password'),
    });
    if (error) throw error;
    return 'Password reset instructions have been sent. Open the email link in this app to choose a new password.';
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setIsPasswordRecovery(false);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, isPasswordRecovery, hydrate, login, biometricLogin, register, logout, deleteAccount, requestPasswordReset, updatePassword }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { extractFunctionError };
