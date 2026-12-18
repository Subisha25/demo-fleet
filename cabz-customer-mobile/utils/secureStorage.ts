import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const STORAGE_KEYS = {
  // Public Customer Portal (strictly isolated)
  PUBLIC_TOKEN: 'cabz_public_customer_token',
  PUBLIC_USER: 'cabz_public_customer_user',
  PUBLIC_VERIFY_TOKEN: 'cabz_public_verification_token',

  // Company User Portal (strictly isolated)
  COMPANY_TOKEN: 'cabz_company_token',
  COMPANY_USER: 'cabz_company_user',
  COMPANY_META: 'cabz_company_meta',
  COMPANY_FLEET: 'cabz_company_fleet_meta',
};

const webMemoryStore: Record<string, string> = {};

const isWebPlatform = (): boolean => Platform.OS === 'web';

const canUseWebLocalStorage = (): boolean => {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.localStorage !== 'undefined' &&
      window.localStorage !== null
    );
  } catch {
    return false;
  }
};

export async function getStorageItem(key: string): Promise<string | null> {
  if (isWebPlatform()) {
    if (canUseWebLocalStorage()) {
      try {
        return window.localStorage.getItem(key);
      } catch (err) {
        console.warn('[secureStorage] Web localStorage read failed, using memory fallback:', err);
      }
    }
    return Object.prototype.hasOwnProperty.call(webMemoryStore, key)
      ? webMemoryStore[key]
      : null;
  }

  return await SecureStore.getItemAsync(key);
}

export async function setStorageItem(key: string, value: string): Promise<void> {
  if (isWebPlatform()) {
    webMemoryStore[key] = value;
    if (canUseWebLocalStorage()) {
      try {
        window.localStorage.setItem(key, value);
      } catch (err) {
        console.warn('[secureStorage] Web localStorage write failed, kept in memory:', err);
      }
    }
    return;
  }

  await SecureStore.setItemAsync(key, value);
}

export async function deleteStorageItem(key: string): Promise<void> {
  if (isWebPlatform()) {
    delete webMemoryStore[key];
    if (canUseWebLocalStorage()) {
      try {
        window.localStorage.removeItem(key);
      } catch (err) {
        console.warn('[secureStorage] Web localStorage delete failed:', err);
      }
    }
    return;
  }

  await SecureStore.deleteItemAsync(key);
}
