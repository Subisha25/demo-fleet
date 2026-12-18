export interface PublicPackageItem {
  packageDataId: string;
  packageName?: string;
  packageType: string;
  vehicleTypeId?: string | null;
  vehicleType: string;
  vehicleModelName?: string | null;
  vehicleNumber?: string | null;
  vehicleMasterId?: string | null;
  vehicleId?: string | null;
  vehicleImg?: string | null;
  seatCapacity: number;
  amountPerKm: number;
  estimatedDistance?: number | null;
  estimatedFare?: number | null;
  advanceBookingHours?: number | null;
  description?: string;
  tenantId: string;
  fleetName: string;
  fleetSlug: string;
  fleetLogo?: string | null;
  city?: string | null;
  companyId?: string | null;
  companyName?: string | null;
}

export interface FleetOption {
  tenantId: string;
  name: string;
  displayName?: string;
  slug: string;
  logoUrl?: string | null;
  city?: string;
  state?: string;
  shortDescription?: string;
  primaryColor?: string;
}

export interface FleetCompanyOption {
  companyId: string;
  companyName: string;
  companyCode?: string;
  companyLogo?: string | null;
  seoUrl?: string | null;
  companyAddress?: string | null;
}

export interface FleetVehicleOption {
  vehicleTypeId: string;
  vehicleType: string;
  seatCapacity: number;
  advanceBookingHours?: number | null;
  perKmRate: number;
  packageDataId?: string | null;
  vehicleImg?: string | null;
}

export interface LocationPoint {
  address: string;
  latitude?: number;
  longitude?: number;
}

export interface PublicBookingDraft {
  selectedFleet?: FleetOption | null;
  selectedCompany?: FleetCompanyOption | null;
  selectedVehicleType?: FleetVehicleOption | null;
  selectedPackage?: PublicPackageItem | null;
  pickup: LocationPoint;
  dropoff: LocationPoint;
  pickupDate: string;
  pickupTime: string;
  passengers: number;
  distanceKm?: number;
  estimatedFare?: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  notes?: string;
}

export interface BookingRecord {
  id: string;
  bookingCode: string;
  pickupAddress: string;
  dropoffAddress: string;
  status: string;
  statusCode?: string;
  statusLabel?: string;
  vehicleCategory: string;
  fareAmount: number;
  fleetName?: string;
  driverName?: string;
  driverPhone?: string;
  vehicleNumber?: string;
  createdAt: string;
  bookingDate?: string;
  bookingTime?: string;
  travellersCount?: number;
  ratePerKm?: number;
  estimatedDistanceKm?: number;
  fleet?: {
    name: string;
    slug?: string;
    logoUrl?: string | null;
  };
  vehicle?: {
    type?: string;
    model?: string | null;
    number?: string | null;
  } | null;
  driver?: {
    name?: string | null;
    phone?: string | null;
  } | null;
  pickup?: LocationPoint;
  dropoff?: LocationPoint;
}

// Company User Booking Types (aligned with UserInvoice.tsx & MyorderDetails.tsx)
export interface CompanyCityOption {
  cityId: string | number;
  cityName?: string;
  pickupCity?: string;
  status?: number | string;
}

export interface CompanyVehicleTypeOption {
  vehicleTypeId: string | number;
  vehicleType: string;
  priorMinutes: number;
  AdvanceBookingHours?: string | number | null;
  seatCapacity: number;
  bookingType?: string;
}

export interface CompanyVehicleItem {
  vehicleId: string | number;
  vehicleName: string;
  vehicleNumber?: string | null;
  vehicleImg?: string | string[] | null;
  vehicleTypeId: string | number;
  localPerHour?: number | null;
  localPerKm?: number | null;
  OutstationPerKm?: number | null;
  OSDriverBata?: number | null;
  availableStatus?: boolean | string;
}

export interface CompanyLocalPackageItem {
  packageId: string;
  title: string;
  hours: number;
  km: number;
  amount: number;
  extraKmRate?: number;
  extraHourRate?: number;
}

export interface CompanyBookingStats {
  confirmPending?: number;
  paymentPending?: number;
  closePending?: number;
  completedOrders?: number;
}

export interface CompanyBookingRecord {
  bookingId: string;
  bookingCode?: string;
  bookingDate?: string;
  bookingTime?: string;
  pickupCity?: string;
  pickupPoint?: string;
  dropPoint?: string;
  pickupArea?: string;
  preferredType?: string;
  travellersCount?: number;
  maleCount?: number;
  femaleCount?: number;
  confirmStatus?: string;
  bookingStatus?: string;
  purpose?: string;
  remarks?: string;
  notes?: string;
  behalfOfName?: string;
  behalfOfPhone?: string;
  createdAt?: string;
  invoice?: any[];
}

export type BookingDraft = PublicBookingDraft;
