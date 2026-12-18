import React, { createContext, ReactNode, useEffect, useState } from 'react';
import { publicAuthService } from '@/services/publicAuthService';
import { isAuthHttpError } from '@/services/api';
import { CustomerUser } from '@/types/auth';
import {
  deleteStorageItem,
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
} from '@/utils/secureStorage';

export interface PublicAuthContextType {
  customer: CustomerUser | null;
  token: string | null;
  verificationToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  storageNotice: string | null;
  signInCustomer: (
    userData: CustomerUser,
    authToken: string,
    verifyToken?: string
  ) => Promise<void>;
  updateCustomerProfileState: (userData: CustomerUser) => Promise<void>;
  logoutPublic: () => Promise<void>;
}

export const PublicAuthContext = createContext<PublicAuthContextType>({
  customer: null,
  token: null,
  verificationToken: null,
  isAuthenticated: false,
  isLoading: true,
  storageNotice: null,
  signInCustomer: async () => {},
  updateCustomerProfileState: async () => {},
  logoutPublic: async () => {},
});

export const PublicAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const storedToken = await getStorageItem(STORAGE_KEYS.PUBLIC_TOKEN);
        const storedUserJson = await getStorageItem(STORAGE_KEYS.PUBLIC_USER);
        const storedVerify = await getStorageItem(STORAGE_KEYS.PUBLIC_VERIFY_TOKEN);

        if (storedToken && storedUserJson) {
          let parsedUser: CustomerUser | null = null;
          try {
            parsedUser = JSON.parse(storedUserJson);
          } catch {
            await deleteStorageItem(STORAGE_KEYS.PUBLIC_TOKEN);
            await deleteStorageItem(STORAGE_KEYS.PUBLIC_USER);
            return;
          }

          setToken(storedToken);
          setCustomer(parsedUser);
          setVerificationToken(storedVerify);

          try {
            const profileRes = await publicAuthService.getProfile(storedToken);
            if (profileRes.success && profileRes.customer) {
              setCustomer(profileRes.customer);
              await setStorageItem(
                STORAGE_KEYS.PUBLIC_USER,
                JSON.stringify(profileRes.customer)
              );
            }
          } catch (err: any) {
            if (isAuthHttpError(err)) {
              await deleteStorageItem(STORAGE_KEYS.PUBLIC_TOKEN);
              await deleteStorageItem(STORAGE_KEYS.PUBLIC_USER);
              await deleteStorageItem(STORAGE_KEYS.PUBLIC_VERIFY_TOKEN);
              setToken(null);
              setCustomer(null);
              setVerificationToken(null);
            }
          }
        }
      } catch (err) {
        console.warn('[PublicAuthContext] Session restore warning:', err);
        setStorageNotice('Unable to access local device storage.');
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const signInCustomer = async (
    userData: CustomerUser,
    authToken: string,
    verifyToken?: string
  ) => {
    setCustomer(userData);
    setToken(authToken);
    if (verifyToken) {
      setVerificationToken(verifyToken);
    }

    try {
      await setStorageItem(STORAGE_KEYS.PUBLIC_TOKEN, authToken);
      await setStorageItem(STORAGE_KEYS.PUBLIC_USER, JSON.stringify(userData));
      if (verifyToken) {
        await setStorageItem(STORAGE_KEYS.PUBLIC_VERIFY_TOKEN, verifyToken);
      }
    } catch (err) {
      console.warn('[PublicAuthContext] Failed to persist public session:', err);
    }
  };

  const updateCustomerProfileState = async (userData: CustomerUser) => {
    setCustomer(userData);
    try {
      await setStorageItem(STORAGE_KEYS.PUBLIC_USER, JSON.stringify(userData));
    } catch (err) {
      console.warn('[PublicAuthContext] Failed to update cached customer:', err);
    }
  };

  const logoutPublic = async () => {
    const activeToken = token;
    setCustomer(null);
    setToken(null);
    setVerificationToken(null);

    try {
      if (activeToken) {
        await publicAuthService.logout(activeToken).catch(() => {});
      }
      await deleteStorageItem(STORAGE_KEYS.PUBLIC_TOKEN);
      await deleteStorageItem(STORAGE_KEYS.PUBLIC_USER);
      await deleteStorageItem(STORAGE_KEYS.PUBLIC_VERIFY_TOKEN);
    } catch (err) {
      console.warn('[PublicAuthContext] Logout cleanup warning:', err);
    }
  };

  return (
    <PublicAuthContext.Provider
      value={{
        customer,
        token,
        verificationToken,
        isAuthenticated: Boolean(token && customer),
        isLoading,
        storageNotice,
        signInCustomer,
        updateCustomerProfileState,
        logoutPublic,
      }}
    >
      {children}
    </PublicAuthContext.Provider>
  );
};
