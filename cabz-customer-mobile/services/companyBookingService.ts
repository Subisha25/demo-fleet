import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { apiRequest } from './api';
import {
  CompanyBookingRecord,
  CompanyBookingStats,
  CompanyCityOption,
  CompanyVehicleItem,
  CompanyVehicleTypeOption,
} from '@/types/booking';

const authHeaders = (tenantId?: string) =>
  tenantId ? { 'X-Tenant-ID': tenantId } : undefined;

export const companyBookingService = {
  getOrderStats: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<CompanyBookingStats & { success?: boolean }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDER_STATS(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getActiveCities: async (
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyCityOption[]; cities?: CompanyCityOption[] }> => {
    return apiRequest(API_ENDPOINTS.CITIES_ACTIVE, {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getAllVehicleTypes: async (
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyVehicleTypeOption[] }> => {
    return apiRequest(API_ENDPOINTS.VEHICLE_TYPES_ALL, {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getVehiclesByType: async (
    vehicleTypeId: string | number,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyVehicleItem[]; vehicles?: CompanyVehicleItem[] }> => {
    return apiRequest(API_ENDPOINTS.VEHICLES_BY_TYPE_WEB(vehicleTypeId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getPackagesByVehicleType: async (
    params: {
      vehicleTypeId: string | number;
      pickupPoint: string;
      companyId: string;
    },
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: any[]; packages?: any[] }> => {
    const query = new URLSearchParams({
      vehicleTypeId: String(params.vehicleTypeId),
      pickupPoint: params.pickupPoint,
      companyId: params.companyId,
    });
    return apiRequest(`${API_ENDPOINTS.PACKAGES_BY_VEHICLE_TYPE}?${query.toString()}`, {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getManagersByUser: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; manager?: any; data?: any }> => {
    return apiRequest(API_ENDPOINTS.USER_MANAGER(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getCompanyManagers: async (
    companyId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: any[]; managers?: any[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_MANAGERS(companyId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getCompanyUsers: async (
    companyId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: any[]; message?: string }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_USERS_BY_COMPANY(companyId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  createBooking: async (
    payload: Record<string, any>,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; message?: string; data?: any; booking?: any }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_CREATE_BOOKING, {
      method: 'POST',
      token,
      headers: authHeaders(tenantId),
      body: payload,
    });
  },

  getAllOrders: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyBookingRecord[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDERS_ALL(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getPendingOrders: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyBookingRecord[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDERS_PENDING(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getPaymentPendingOrders: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyBookingRecord[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDERS_PAYMENT_PENDING(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getClosedOrders: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyBookingRecord[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDERS_CLOSED(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },

  getCompletedOrders: async (
    userId: string,
    token: string,
    tenantId?: string
  ): Promise<{ success?: boolean; data?: CompanyBookingRecord[] }> => {
    return apiRequest(API_ENDPOINTS.COMPANY_ORDERS_COMPLETED(userId), {
      method: 'GET',
      token,
      headers: authHeaders(tenantId),
    });
  },
};
