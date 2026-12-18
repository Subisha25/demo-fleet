import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { API_CONFIG } from '@/config/api';
import { apiRequest } from './api';
import {
  BookingRecord,
  FleetCompanyOption,
  FleetOption,
  FleetVehicleOption,
  PublicPackageItem,
} from '@/types/booking';

export const resolveMediaUrl = (raw?: string | null): string | null => {
  if (!raw) return null;
  const clean = String(raw).trim();
  if (
    !clean ||
    clean === 'null' ||
    clean === 'undefined' ||
    clean.includes('default_car.svg') ||
    clean.includes('fleetflow_logo.svg')
  ) {
    return null;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:')) {
    return clean;
  }
  const base = API_CONFIG.BASE_URL.replace(/\/+$/, '');
  const stripped = clean.replace(/^\/+/, '');
  if (stripped.startsWith('uploads/')) return `${base}/${stripped}`;
  return `${base}/uploads/vehicleImg/${stripped}`;
};

export const publicBookingService = {
  getPublicPackages: async (params?: {
    slug?: string;
    seatCapacity?: number;
    distance?: number;
  }): Promise<{
    success: boolean;
    count?: number;
    fleet?: FleetOption | null;
    packages?: PublicPackageItem[];
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.slug) query.set('slug', params.slug);
    if (params?.seatCapacity && params.seatCapacity > 0) {
      query.set('seatCapacity', String(params.seatCapacity));
    }
    if (params?.distance && params.distance > 0) {
      query.set('distance', String(params.distance));
    }

    const qs = query.toString();
    const url = qs
      ? `${API_ENDPOINTS.PUBLIC_BOOKING_PACKAGES}?${qs}`
      : API_ENDPOINTS.PUBLIC_BOOKING_PACKAGES;

    return apiRequest(url, { method: 'GET' });
  },

  getPublicFleets: async (): Promise<{
    success: boolean;
    count?: number;
    fleets?: FleetOption[];
    message?: string;
  }> => {
    return apiRequest(API_ENDPOINTS.PUBLIC_BOOKING_FLEETS, { method: 'GET' });
  },

  getFleetCompanies: async (
    fleetSlug: string
  ): Promise<{
    success: boolean;
    fleet?: FleetOption;
    companies?: FleetCompanyOption[];
    message?: string;
  }> => {
    return apiRequest(API_ENDPOINTS.PUBLIC_BOOKING_FLEET_COMPANIES(fleetSlug), {
      method: 'GET',
    });
  },

  getFleetVehicles: async (
    fleetSlug: string,
    companyId?: string
  ): Promise<{
    success: boolean;
    fleet?: FleetOption;
    vehicles?: FleetVehicleOption[];
    message?: string;
  }> => {
    const base = API_ENDPOINTS.PUBLIC_BOOKING_FLEET_VEHICLES(fleetSlug);
    const url = companyId ? `${base}?companyId=${encodeURIComponent(companyId)}` : base;
    return apiRequest(url, { method: 'GET' });
  },

  createBooking: async (
    payload: {
      packageDataId: string;
      customerName: string;
      customerEmail?: string;
      phone: string;
      verificationToken?: string;
      pickupPoint: string;
      dropPoint: string;
      pickupLatitude?: number | null;
      pickupLongitude?: number | null;
      dropLatitude?: number | null;
      dropLongitude?: number | null;
      pickupDate: string;
      pickupTime: string;
      travellersCount: number;
      distance?: number;
      vehicleMasterId?: string | null;
      vehicleId?: string | null;
      vehicleTypeId?: string | null;
      vehicleType?: string | null;
      vehicleModelName?: string | null;
      fleetSlug?: string;
      companyId?: string | null;
      notes?: string;
    },
    token: string
  ): Promise<{
    success: boolean;
    message?: string;
    bookingCode?: string;
    bookingId?: string;
    fleetName?: string;
    companyName?: string;
    agreedRate?: number;
    estimatedDistance?: number | null;
    estimatedFare?: number | null;
    booking?: {
      bookingId?: string;
      bookingCode: string;
      status: string;
      statusLabel?: string;
      fleetName?: string;
      fleetSlug?: string;
      estimatedFare?: number;
    };
  }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_BOOKINGS, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  getMyRides: async (
    token: string
  ): Promise<{
    success: boolean;
    rides?: BookingRecord[];
    total?: number;
    message?: string;
  }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_RIDES, {
      method: 'GET',
      token,
    });
  },

  getRideDetails: async (
    bookingCode: string,
    token: string
  ): Promise<{ success: boolean; ride?: BookingRecord; message?: string }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_RIDE_DETAILS(bookingCode), {
      method: 'GET',
      token,
    });
  },

  trackRide: async (
    bookingCode: string,
    token: string
  ): Promise<BookingRecord & { success: boolean }> => {
    return apiRequest(API_ENDPOINTS.CUSTOMER_RIDE_TRACK(bookingCode), {
      method: 'GET',
      token,
    });
  },
};
