import React, { createContext, ReactNode, useState } from 'react';
import {
  FleetCompanyOption,
  FleetOption,
  FleetVehicleOption,
  LocationPoint,
  PublicBookingDraft,
  PublicPackageItem,
} from '@/types/booking';

const getTodayDate = () => new Date().toISOString().split('T')[0];

const getDefaultPickupTime = () => {
  const now = new Date(Date.now() + 90 * 60 * 1000);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const createInitialDraft = (): PublicBookingDraft => ({
  selectedFleet: null,
  selectedCompany: null,
  selectedVehicleType: null,
  selectedPackage: null,
  pickup: { address: '' },
  dropoff: { address: '' },
  pickupDate: getTodayDate(),
  pickupTime: getDefaultPickupTime(),
  passengers: 1,
  distanceKm: undefined,
  estimatedFare: undefined,
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  notes: '',
});

interface BookingContextType {
  draft: PublicBookingDraft;
  setPickup: (location: LocationPoint) => void;
  setDropoff: (location: LocationPoint) => void;
  updateDraft: (partial: Partial<PublicBookingDraft>) => void;
  selectFleet: (fleet: FleetOption | null, company?: FleetCompanyOption | null) => void;
  selectPackage: (
    pkg: PublicPackageItem | null,
    distanceKm?: number,
    vehicleType?: FleetVehicleOption | null
  ) => void;
  resetDraft: () => void;
}

export const BookingContext = createContext<BookingContextType>({
  draft: createInitialDraft(),
  setPickup: () => {},
  setDropoff: () => {},
  updateDraft: () => {},
  selectFleet: () => {},
  selectPackage: () => {},
  resetDraft: () => {},
});

export const BookingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [draft, setDraft] = useState<PublicBookingDraft>(createInitialDraft);

  const setPickup = (location: LocationPoint) => {
    setDraft((prev) => ({ ...prev, pickup: location }));
  };

  const setDropoff = (location: LocationPoint) => {
    setDraft((prev) => ({ ...prev, dropoff: location }));
  };

  const updateDraft = (partial: Partial<PublicBookingDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
  };

  const selectFleet = (fleet: FleetOption | null, company?: FleetCompanyOption | null) => {
    setDraft((prev) => ({
      ...prev,
      selectedFleet: fleet,
      selectedCompany: company ?? null,
      selectedPackage: null,
      selectedVehicleType: null,
      estimatedFare: undefined,
    }));
  };

  const selectPackage = (
    pkg: PublicPackageItem | null,
    distanceKm?: number,
    vehicleType?: FleetVehicleOption | null
  ) => {
    setDraft((prev) => {
      const dist = distanceKm !== undefined ? distanceKm : prev.distanceKm;
      const computedFare =
        pkg && dist && dist > 0
          ? Math.round(dist * (pkg.amountPerKm || 0) * 100) / 100
          : pkg?.estimatedFare ?? undefined;

      const derivedFleet: FleetOption | null = pkg
        ? {
            tenantId: pkg.tenantId,
            name: pkg.fleetName,
            displayName: pkg.fleetName,
            slug: pkg.fleetSlug,
            logoUrl: pkg.fleetLogo ?? null,
          }
        : prev.selectedFleet ?? null;

      const derivedCompany: FleetCompanyOption | null = pkg?.companyId
        ? {
            companyId: pkg.companyId,
            companyName: pkg.companyName || pkg.fleetName,
          }
        : pkg
        ? null
        : prev.selectedCompany ?? null;

      return {
        ...prev,
        selectedFleet: derivedFleet,
        selectedCompany: derivedCompany,
        selectedPackage: pkg,
        selectedVehicleType: vehicleType ?? prev.selectedVehicleType ?? null,
        distanceKm: dist,
        estimatedFare: computedFare,
        passengers: pkg
          ? Math.min(prev.passengers || 1, pkg.seatCapacity || 4)
          : prev.passengers,
      };
    });
  };

  const resetDraft = () => {
    setDraft(createInitialDraft());
  };

  return (
    <BookingContext.Provider
      value={{
        draft,
        setPickup,
        setDropoff,
        updateDraft,
        selectFleet,
        selectPackage,
        resetDraft,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
};
