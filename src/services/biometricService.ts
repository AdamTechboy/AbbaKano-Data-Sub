import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { api, apiData, ApiError } from '@/lib/api';

const LOGIN_CREDENTIALS_KEY = 'abbakano.biometric.login';
const TRANSACTION_PIN_KEY = 'abbakano.biometric.transaction-pin';
const APP_LOCK_PIN_KEY = 'abbakano.biometric.app-lock-pin';

export async function authenticateBiometric(promptMessage: string) {
  const supported = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (!supported || !enrolled) {
    throw new Error('Set up Face ID or fingerprint on this device first.');
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    disableDeviceFallback: false,
    cancelLabel: 'Cancel',
  });
  if (!result.success) {
    throw new Error('Biometric verification was not completed.');
  }
}

export async function saveBiometricLogin(identifier: string, password: string) {
  await SecureStore.setItemAsync(
    LOGIN_CREDENTIALS_KEY,
    JSON.stringify({ identifier, password }),
  );
}

export async function getBiometricLogin(): Promise<{ identifier: string; password: string } | null> {
  const value = await SecureStore.getItemAsync(LOGIN_CREDENTIALS_KEY);
  if (!value) return null;
  try {
    const credentials = JSON.parse(value) as { identifier?: unknown; password?: unknown };
    if (typeof credentials.identifier !== 'string' || typeof credentials.password !== 'string') return null;
    return { identifier: credentials.identifier, password: credentials.password };
  } catch {
    return null;
  }
}

export async function clearBiometricLogin() {
  await SecureStore.deleteItemAsync(LOGIN_CREDENTIALS_KEY);
}

export async function saveBiometricTransactionPin(pin: string) {
  await SecureStore.setItemAsync(TRANSACTION_PIN_KEY, pin);
}

export async function getBiometricTransactionPin() {
  return SecureStore.getItemAsync(TRANSACTION_PIN_KEY);
}

export async function clearBiometricTransactionPin() {
  await SecureStore.deleteItemAsync(TRANSACTION_PIN_KEY);
}

export async function saveAppLockPin(pin: string) {
  await SecureStore.setItemAsync(APP_LOCK_PIN_KEY, pin);
}

export async function getAppLockPin() {
  return SecureStore.getItemAsync(APP_LOCK_PIN_KEY);
}

export async function clearAppLockPin() {
  await SecureStore.deleteItemAsync(APP_LOCK_PIN_KEY);
}

const APP_LOCK_ENABLED_KEY = 'abbakano.security.app-lock-enabled';
const BIOMETRICS_ENABLED_KEY = 'abbakano.security.biometrics-enabled';

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const supported = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return supported && enrolled;
  } catch {
    return false;
  }
}

export async function isAppLockEnabled(): Promise<boolean> {
  try {
    const val = await SecureStore.getItemAsync(APP_LOCK_ENABLED_KEY);
    // Defaults to true if user hasn't toggled it off
    return val !== 'false';
  } catch {
    return true;
  }
}

export async function setAppLockEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(APP_LOCK_ENABLED_KEY, enabled ? 'true' : 'false');
}

export async function isBiometricsEnabled(): Promise<boolean> {
  try {
    const val = await SecureStore.getItemAsync(BIOMETRICS_ENABLED_KEY);
    // Defaults to true if user hasn't toggled it off
    return val !== 'false';
  } catch {
    return true;
  }
}

export async function setBiometricsEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRICS_ENABLED_KEY, enabled ? 'true' : 'false');
}


export async function checkUserHasPin(): Promise<boolean> {
  const localPin = await getBiometricTransactionPin();
  if (localPin && localPin.length === 4) return true;

  try {
    const data = await apiData<{ hasPin: boolean }>('/api/v1/auth/pin');
    return Boolean(data?.hasPin);
  } catch {
    return false;
  }
}

export async function verifyAppLockPin(pin: string): Promise<{ success: boolean; noPinSet?: boolean; message?: string }> {
  if (!pin || pin.length !== 4) {
    return { success: false, message: 'Enter a valid 4-digit PIN.' };
  }

  // 1. Check local App Lock PIN first (dedicated to app lock & login)
  const storedAppLockPin = await getAppLockPin();
  if (storedAppLockPin && storedAppLockPin.length === 4) {
    if (storedAppLockPin === pin) {
      return { success: true };
    }
    return { success: false, message: 'Incorrect PIN. Please try again.' };
  }

  // 2. Validate against the platform backend (server-side hash check with
  //    attempt limiting) if no local app-lock PIN matched.
  try {
    const payload = await api.putData<{ verified?: boolean }>('/api/v1/auth/pin', { pin });
    if (payload?.verified) {
      // Save for fast app unlock and also sync validated transaction PIN for biometric checkout
      await saveAppLockPin(pin);
      await saveBiometricTransactionPin(pin);
      return { success: true };
    }
    return { success: false, message: 'Incorrect PIN. Please try again.' };
  } catch (err) {
    if (err instanceof ApiError && err.code === 'INVALID_PIN') {
      return { success: false, message: 'Incorrect PIN. Please try again.' };
    }
    if (err instanceof ApiError && err.code === 'PIN_LOCKED') {
      return { success: false, message: 'Too many attempts. Your PIN is locked for a few minutes.' };
    }
    if (err instanceof ApiError && err.status === 404) {
      return {
        success: false,
        noPinSet: true,
        message: 'No PIN is set on this account. Unlock with biometrics, then tap Set PIN in Profile.',
      };
    }
    return { success: false, message: 'Could not verify your PIN right now. Please try again.' };
  }
}
