import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { apiRequest } from './api';
import {
  CustomerSessionResponse,
  CustomerUser,
  OtpResponse,
  VerifyOtpResponse,
} from '@/types/auth';

export const publicAuthService = {
  sendOtp: async (phone: string, slug?: string): Promise<OtpResponse> => {
    return apiRequest<OtpResponse>(API_ENDPOINTS.SEND_OTP, {
      method: 'POST',
      body: { phone, ...(slug ? { slug } : {}) },
    });
  },

  verifyOtp: async (
    phone: string,
    otp: string,
    sessionId: string,
    slug?: string
  ): Promise<VerifyOtpResponse> => {
    return apiRequest<VerifyOtpResponse>(API_ENDPOINTS.VERIFY_OTP, {
      method: 'POST',
      body: { phone, otp, sessionId, ...(slug ? { slug } : {}) },
    });
  },

  createSession: async (
    verificationToken: string,
    name?: string,
    email?: string
  ): Promise<CustomerSessionResponse> => {
    return apiRequest<CustomerSessionResponse>(API_ENDPOINTS.CUSTOMER_SESSION, {
      method: 'POST',
      body: { verificationToken, name, email },
    });
  },

  getProfile: async (
    token: string
  ): Promise<{ success: boolean; customer?: CustomerUser; message?: string }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_PROFILE, {
      method: 'GET',
      token,
    });
  },

  updateProfile: async (
    name: string,
    email: string | null,
    token: string
  ): Promise<{ success: boolean; customer?: CustomerUser; message?: string }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_PROFILE, {
      method: 'PUT',
      token,
      body: { name, email },
    });
  },

  logout: async (token: string): Promise<{ success: boolean; message?: string }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_LOGOUT, {
      method: 'POST',
      token,
    });
  },
};
