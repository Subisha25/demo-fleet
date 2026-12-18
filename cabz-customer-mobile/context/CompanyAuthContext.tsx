import React, { createContext, ReactNode, useEffect, useState } from 'react';
import { companyAuthService } from '@/services/companyAuthService';
import { isAuthHttpError } from '@/services/api';
import { CompanyFleetMetadata, CompanyMetadata, CompanyUser } from '@/types/auth';
import {
  deleteStorageItem,
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
} from '@/utils/secureStorage';

export interface CompanyAuthContextType {
  companyUser: CompanyUser | null;
  token: string | null;
  company: CompanyMetadata | null;
  fleet: CompanyFleetMetadata | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signInCompany: (
    userData: CompanyUser,
    accessToken: string,
    companyMeta?: CompanyMetadata | null,
    fleetMeta?: CompanyFleetMetadata | null
  ) => Promise<void>;
  updateCompanyUserState: (userData: CompanyUser) => Promise<void>;
  refreshCompanyContext: () => Promise<void>;
  logoutCompany: () => Promise<void>;
}

export const CompanyAuthContext = createContext<CompanyAuthContextType>({
  companyUser: null,
  token: null,
  company: null,
  fleet: null,
  isAuthenticated: false,
  isLoading: true,
  signInCompany: async () => {},
  updateCompanyUserState: async () => {},
  refreshCompanyContext: async () => {},
  logoutCompany: async () => {},
});

export const CompanyAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [companyUser, setCompanyUser] = useState<CompanyUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [company, setCompany] = useState<CompanyMetadata | null>(null);
  const [fleet, setFleet] = useState<CompanyFleetMetadata | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearCompanyStorage = async () => {
    await deleteStorageItem(STORAGE_KEYS.COMPANY_TOKEN);
    await deleteStorageItem(STORAGE_KEYS.COMPANY_USER);
    await deleteStorageItem(STORAGE_KEYS.COMPANY_META);
    await deleteStorageItem(STORAGE_KEYS.COMPANY_FLEET);
  };

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const storedToken = await getStorageItem(STORAGE_KEYS.COMPANY_TOKEN);
        const storedUserJson = await getStorageItem(STORAGE_KEYS.COMPANY_USER);
        const storedCompanyJson = await getStorageItem(STORAGE_KEYS.COMPANY_META);
        const storedFleetJson = await getStorageItem(STORAGE_KEYS.COMPANY_FLEET);

        if (storedToken && storedUserJson) {
          let parsedUser: CompanyUser | null = null;
          let parsedCompany: CompanyMetadata | null = null;
          let parsedFleet: CompanyFleetMetadata | null = null;
          try {
            parsedUser = JSON.parse(storedUserJson);
            if (storedCompanyJson) parsedCompany = JSON.parse(storedCompanyJson);
            if (storedFleetJson) parsedFleet = JSON.parse(storedFleetJson);
          } catch {
            await clearCompanyStorage();
            return;
          }

          setToken(storedToken);
          setCompanyUser(parsedUser);
          setCompany(parsedCompany);
          setFleet(parsedFleet);

          if (parsedUser?.userId) {
            const tenantId = parsedCompany?.tenantId || parsedUser.tenantId;
            try {
              const profileRes = await companyAuthService.getProfile(
                parsedUser.userId,
                storedToken,
                tenantId
              );
              if (profileRes.success && profileRes.data) {
                setCompanyUser(profileRes.data);
                await setStorageItem(
                  STORAGE_KEYS.COMPANY_USER,
                  JSON.stringify(profileRes.data)
                );
              }
            } catch (err: any) {
              if (isAuthHttpError(err)) {
                await clearCompanyStorage();
                setToken(null);
                setCompanyUser(null);
                setCompany(null);
                setFleet(null);
              }
            }
          }
        }
      } catch (err) {
        console.warn('[CompanyAuthContext] Session restore warning:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const signInCompany = async (
    userData: CompanyUser,
    accessToken: string,
    companyMeta?: CompanyMetadata | null,
    fleetMeta?: CompanyFleetMetadata | null
  ) => {
    setCompanyUser(userData);
    setToken(accessToken);
    setCompany(companyMeta || null);
    setFleet(fleetMeta || null);

    try {
      await setStorageItem(STORAGE_KEYS.COMPANY_TOKEN, accessToken);
      await setStorageItem(STORAGE_KEYS.COMPANY_USER, JSON.stringify(userData));
      if (companyMeta) {
        await setStorageItem(STORAGE_KEYS.COMPANY_META, JSON.stringify(companyMeta));
      } else {
        await deleteStorageItem(STORAGE_KEYS.COMPANY_META);
      }
      if (fleetMeta) {
        await setStorageItem(STORAGE_KEYS.COMPANY_FLEET, JSON.stringify(fleetMeta));
      } else {
        await deleteStorageItem(STORAGE_KEYS.COMPANY_FLEET);
      }
    } catch (err) {
      console.warn('[CompanyAuthContext] Failed to persist company session:', err);
    }
  };

  const updateCompanyUserState = async (userData: CompanyUser) => {
    setCompanyUser(userData);
    try {
      await setStorageItem(STORAGE_KEYS.COMPANY_USER, JSON.stringify(userData));
    } catch (err) {
      console.warn('[CompanyAuthContext] Failed to update cached user:', err);
    }
  };

  const refreshCompanyContext = async () => {
    if (!token || !companyUser?.companyId) return;
    try {
      const tenantId = company?.tenantId || companyUser.tenantId;
      const res = await companyAuthService.getCompanyById(
        companyUser.companyId,
        token,
        tenantId
      );
      if (res.success && res.data) {
        const nextCompany: CompanyMetadata = {
          companyId: res.data.companyId,
          companyName: res.data.companyName,
          companyLogo: res.data.companyLogo,
          seoUrl: res.data.seoUrl,
          tenantId: res.data.tenantId || tenantId,
          isManagerApprovalRequired: Boolean(res.data.isManagerApprovalRequired),
        };
        setCompany(nextCompany);
        await setStorageItem(STORAGE_KEYS.COMPANY_META, JSON.stringify(nextCompany));
      }
    } catch (err) {
      console.warn('[CompanyAuthContext] Failed to refresh company info:', err);
    }
  };

  const logoutCompany = async () => {
    setCompanyUser(null);
    setToken(null);
    setCompany(null);
    setFleet(null);
    try {
      await clearCompanyStorage();
    } catch (err) {
      console.warn('[CompanyAuthContext] Logout cleanup warning:', err);
    }
  };

  return (
    <CompanyAuthContext.Provider
      value={{
        companyUser,
        token,
        company,
        fleet,
        isAuthenticated: Boolean(token && companyUser),
        isLoading,
        signInCompany,
        updateCompanyUserState,
        refreshCompanyContext,
        logoutCompany,
      }}
    >
      {children}
    </CompanyAuthContext.Provider>
  );
};
