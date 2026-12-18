import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { apiRequest } from './api';
import {
  CompanyLoginPayload,
  CompanyLoginResponse,
  CompanyMetadata,
  CompanyUser,
} from '@/types/auth';

export const companyAuthService = {
  login: async (payload: CompanyLoginPayload): Promise<CompanyLoginResponse> => {
    return apiRequest<CompanyLoginResponse>(API_ENDPOINTS.COMPANY_USER_LOGIN, {
      method: 'POST',
      body: {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      },
    });
  },

  getProfile: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success: boolean; data?: CompanyUser; message?: string }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_USER_PROFILE(userId), {
      method: 'GET',
      token,
      headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
    });
  },

  updateProfile: async (
    userId: string,
    payload: Partial<CompanyUser>,
    token: string,
    tenantId?: string
  ): Promise<{ success: boolean; data?: CompanyUser; message?: string }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_USER_UPDATE(userId), {
      method: 'PUT',
      token,
      body: payload,
      headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
    });
  },

  getCompanyById: async (
    companyId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success: boolean; data?: CompanyMetadata & Record<string, any>; message?: string }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_BY_ID(companyId), {
      method: 'GET',
      token,
      headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
    });
  },

  sendForgotPasswordOtp: async (
    email: string,
    token?: string | null
  ): Promise<{
    success: boolean;
    message: string;
    expiresInMinutes?: number;
    cooldownSeconds?: number;
    retryAfterSeconds?: number;
  }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_FORGOT_PASSWORD_SEND_OTP, {
      method: 'POST',
      token: token || undefined,
      body: {
        email: email.trim().toLowerCase(),
      },
    });
  },

  verifyForgotPasswordOtp: async (
    email: string,
    otp: string,
    token?: string | null
  ): Promise<{
    success: boolean;
    message: string;
    resetToken?: string;
    expiresInMinutes?: number;
    remainingAttempts?: number;
  }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_FORGOT_PASSWORD_VERIFY_OTP, {
      method: 'POST',
      token: token || undefined,
      body: {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      },
    });
  },

  resetForgotPassword: async (
    payload: {
      email: string;
      resetToken: string;
      newPassword: string;
      confirmPassword: string;
    },
    token?: string | null
  ): Promise<{
    success: boolean;
    message: string;
    requireReauth?: boolean;
  }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_FORGOT_PASSWORD_RESET, {
      method: 'POST',
      token: token || undefined,
      body: {
        email: payload.email.trim().toLowerCase(),
        resetToken: payload.resetToken,
        newPassword: payload.newPassword,
        confirmPassword: payload.confirmPassword,
      },
    });
  },
};
