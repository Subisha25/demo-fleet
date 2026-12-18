import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StepIndicator } from '@/components/ui/StepIndicator';
import { LocationSelectorField } from '@/components/map/LocationSelectorField';
import { MapLocationPickerModal } from '@/components/map/MapLocationPickerModal';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import {
  computeHaversineKm,
  fetchDrivingRoute,
  isValidCoordinate,
  toSeparatedLocationFields,
} from '@/services/locationService';
import { LocationPoint } from '@/types/booking';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';
import { isValidEmail } from '@/utils/validation';

export default function PublicBookingDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { customer } = usePublicAuth();
  const { draft, updateDraft, setPickup, setDropoff } = useBooking();
  const { isLargeScreen, pagePad, maxContentWidth, twoColShouldStack } = useResponsive();

  const pkg = draft.selectedPackage;
  const fleet = draft.selectedFleet;

  const [customerName, setCustomerName] = useState(
    draft.customerName || customer?.name || ''
  );
  const [customerEmail, setCustomerEmail] = useState(
    draft.customerEmail || customer?.email || ''
  );
  const [pickupLocation, setPickupLocation] = useState<LocationPoint>(() => ({
    address: draft.pickup.address || '',
    latitude: draft.pickup.latitude,
    longitude: draft.pickup.longitude,
  }));
  const [dropoffLocation, setDropoffLocation] = useState<LocationPoint>(() => ({
    address: draft.dropoff.address || '',
    latitude: draft.dropoff.latitude,
    longitude: draft.dropoff.longitude,
  }));
  const [mapModalMode, setMapModalMode] = useState<'pickup' | 'drop' | null>(null);
  const [pickupDate, setPickupDate] = useState(draft.pickupDate);
  const [pickupTime, setPickupTime] = useState(draft.pickupTime);
  const [passengers, setPassengers] = useState(draft.passengers || 1);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number | null>(
    draft.distanceKm ?? null
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!customerEmail && !draft.customerEmail && customer?.email) {
      setCustomerEmail(customer.email);
    }
  }, [customer?.email]);

  const fallbackHaversineKm = useMemo(() => {
    if (
      isValidCoordinate(pickupLocation.latitude, pickupLocation.longitude) &&
      isValidCoordinate(dropoffLocation.latitude, dropoffLocation.longitude)
    ) {
      return computeHaversineKm(
        { latitude: pickupLocation.latitude!, longitude: pickupLocation.longitude! },
        { latitude: dropoffLocation.latitude!, longitude: dropoffLocation.longitude! }
      );
    }
    return null;
  }, [pickupLocation, dropoffLocation]);

  useEffect(() => {
    if (
      !isValidCoordinate(pickupLocation.latitude, pickupLocation.longitude) ||
      !isValidCoordinate(dropoffLocation.latitude, dropoffLocation.longitude)
    ) {
      setRouteDistanceKm(null);
      return;
    }

    const controller = new AbortController();
    setRouteDistanceKm(fallbackHaversineKm);

    fetchDrivingRoute(
      { latitude: pickupLocation.latitude!, longitude: pickupLocation.longitude! },
      { latitude: dropoffLocation.latitude!, longitude: dropoffLocation.longitude! },
      controller.signal
    )
      .then((route) => {
        if (!controller.signal.aborted && route.distanceKm > 0) {
          setRouteDistanceKm(route.distanceKm);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [pickupLocation, dropoffLocation, fallbackHaversineKm]);

  const mapCalculatedKm = routeDistanceKm ?? fallbackHaversineKm;

  const handlePickupChange = (next: LocationPoint) => {
    setPickupLocation(next);
    setPickup(next);
    setErrors((e) => ({ ...e, pickupPoint: '' }));
  };

  const handleDropoffChange = (next: LocationPoint) => {
    setDropoffLocation(next);
    setDropoff(next);
    setErrors((e) => ({ ...e, dropPoint: '' }));
  };

  if (!pkg || !fleet) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerBox}>
          <Text style={styles.emptyTitle}>Select a Vehicle & Package First</Text>
          <Button
            title="Start Booking"
            onPress={() => router.replace('/public-flow/select-vehicle' as Href)}
            style={{ marginTop: 12 }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const maxSeats = pkg.seatCapacity || 4;
  const distNum = mapCalculatedKm && mapCalculatedKm > 0 ? mapCalculatedKm : 0;
  const previewEstFare =
    distNum > 0 ? Math.round(distNum * (pkg.amountPerKm || 0) * 100) / 100 : null;

  const handleContinue = () => {
    const nextErrors: Record<string, string> = {};
    const todayStr = new Date().toISOString().split('T')[0];
    const separatedLocations = toSeparatedLocationFields(pickupLocation, dropoffLocation);

    if (!customerName.trim() || customerName.trim().length < 2) {
      nextErrors.customerName = 'Passenger full name is required (minimum 2 characters).';
    }
    if (customerEmail.trim() && !isValidEmail(customerEmail.trim())) {
      nextErrors.customerEmail = 'Enter a valid email address or leave blank.';
    }
    if (!separatedLocations.pickup_address) {
      nextErrors.pickupPoint = 'Pickup location is required.';
    }
    if (!separatedLocations.drop_address) {
      nextErrors.dropPoint = 'Drop location is required.';
    }
    if (!pickupDate.trim() || pickupDate.trim() < todayStr) {
      nextErrors.pickupDate = 'Choose today or a future pickup date (YYYY-MM-DD).';
    }
    if (!pickupTime.trim()) {
      nextErrors.pickupTime = 'Pickup time is required (HH:mm).';
    }
    if (passengers < 1 || passengers > maxSeats) {
      nextErrors.passengers = `Selected vehicle accommodates at most ${maxSeats} passengers.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setPickup({
      address: separatedLocations.pickup_address,
      ...(separatedLocations.pickup_latitude !== null &&
      separatedLocations.pickup_longitude !== null
        ? {
            latitude: separatedLocations.pickup_latitude,
            longitude: separatedLocations.pickup_longitude,
          }
        : {}),
    });
    setDropoff({
      address: separatedLocations.drop_address,
      ...(separatedLocations.drop_latitude !== null &&
      separatedLocations.drop_longitude !== null
        ? {
            latitude: separatedLocations.drop_latitude,
            longitude: separatedLocations.drop_longitude,
          }
        : {}),
    });
    updateDraft({
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      pickupDate: pickupDate.trim(),
      pickupTime: pickupTime.trim(),
      passengers,
      distanceKm: distNum > 0 ? distNum : undefined,
      estimatedFare: previewEstFare ?? undefined,
      notes: undefined,
    });

    router.push('/public-flow/confirm' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTextWrap}>
          <Text style={styles.topTitle}>Trip & Passenger Details</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            Complete booking with {pkg.fleetName}
          </Text>
        </View>
      </View>

      <StepIndicator
        steps={['Vehicle', 'Details', 'Confirm']}
        currentStep={2}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={KEYBOARD_BEHAVIOR}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        <ScrollView
          contentContainerStyle={[
            styles.container,
            {
              padding: pagePad,
              paddingBottom: Math.max(insets.bottom, 20) + 16,
              alignItems: isLargeScreen ? 'center' : undefined,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: '100%', maxWidth: maxContentWidth }}>
          {/* Selected Vehicle & Package Snapshot */}
          <Card style={styles.snapshotCard}>
            <View style={styles.snapshotRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.snapshotFleet}>
                  {pkg.fleetName} • {pkg.companyName}
                </Text>
                <Text style={styles.snapshotVehicle}>
                  {pkg.vehicleModelName || pkg.vehicleType} ({pkg.vehicleType})
                </Text>
                <Text style={styles.snapshotMeta}>
                  {pkg.packageType} • Max {maxSeats} Seats
                </Text>
              </View>
              <View style={styles.snapshotRateBox}>
                <Text style={styles.snapshotRate}>₹{pkg.amountPerKm}/km</Text>
                {previewEstFare ? (
                  <Text style={styles.snapshotEst}>Est. ₹{previewEstFare}</Text>
                ) : null}
              </View>
            </View>
          </Card>

          <Card>
            <Input
              label="Passenger Full Name *"
              placeholder="e.g. Ramesh Kumar"
              value={customerName}
              onChangeText={(v) => {
                setCustomerName(v);
                setErrors((e) => ({ ...e, customerName: '' }));
              }}
              error={errors.customerName}
            />

            <View style={styles.verifiedContactBox}>
              <View style={styles.verifiedRow}>
                <Text style={styles.verifiedLabel}>VERIFIED CONTACT NUMBER</Text>
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={12} color={THEME.colors.success} />
                  <Text style={styles.verifiedBadgeText}>Verified by OTP</Text>
                </View>
              </View>
              <Text style={styles.verifiedPhone}>+91 {customer?.phone || ''}</Text>
            </View>

            <Input
              label="Email Address (Optional)"
              placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={customerEmail}
              onChangeText={(v) => {
                setCustomerEmail(v);
                setErrors((e) => ({ ...e, customerEmail: '' }));
              }}
              error={errors.customerEmail}
            />

            <LocationSelectorField
              mode="pickup"
              label="Pickup Location *"
              placeholder="Search pickup or use GPS"
              value={pickupLocation}
              onChange={handlePickupChange}
              onOpenMap={() => setMapModalMode('pickup')}
              error={errors.pickupPoint}
            />

            <LocationSelectorField
              mode="drop"
              label="Drop Location *"
              placeholder="Search destination address"
              value={dropoffLocation}
              onChange={handleDropoffChange}
              onOpenMap={() => setMapModalMode('drop')}
              biasCoords={
                isValidCoordinate(pickupLocation.latitude, pickupLocation.longitude)
                  ? {
                      latitude: pickupLocation.latitude!,
                      longitude: pickupLocation.longitude!,
                    }
                  : null
              }
              error={errors.dropPoint}
            />

            {mapCalculatedKm !== null ? (
              <View style={styles.mapRouteSummary}>
                <View style={styles.mapRouteLeft}>
                  <Ionicons name="navigate-circle" size={16} color="#A78BFA" />
                  <Text style={styles.mapRouteText}>
                    Map Route Preview: ~{mapCalculatedKm} km
                    {previewEstFare ? ` • Est. ₹${previewEstFare.toLocaleString()}` : ''}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={[styles.rowTwo, twoColShouldStack && styles.rowStack]}>
              <View style={styles.halfCol}>
                <Input
                  label="Pickup Date *"
                  placeholder="YYYY-MM-DD"
                  value={pickupDate}
                  onChangeText={(v) => {
                    setPickupDate(v);
                    setErrors((e) => ({ ...e, pickupDate: '' }));
                  }}
                  error={errors.pickupDate}
                />
              </View>
              <View style={styles.halfCol}>
                <Input
                  label="Pickup Time *"
                  placeholder="HH:mm"
                  value={pickupTime}
                  onChangeText={(v) => {
                    setPickupTime(v);
                    setErrors((e) => ({ ...e, pickupTime: '' }));
                  }}
                  error={errors.pickupTime}
                />
              </View>
            </View>

            <View style={{ marginBottom: 4 }}>
              <Text
                style={styles.stepperLabel}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                PASSENGERS (MAX {maxSeats})
              </Text>
              <View style={styles.stepperBox}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setPassengers((p) => Math.max(1, p - 1))}
                >
                  <Ionicons name="remove" size={16} color="#FFFFFF" />
                </TouchableOpacity>
                <Text style={styles.stepVal}>{passengers}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setPassengers((p) => Math.min(maxSeats, p + 1))}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
              {errors.passengers ? (
                <Text style={styles.errMsg}>{errors.passengers}</Text>
              ) : null}
            </View>

            <Button title="Review Fare & Summary →" onPress={handleContinue} />
          </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <MapLocationPickerModal
        visible={mapModalMode !== null}
        mode={mapModalMode || 'pickup'}
        initialPickup={pickupLocation}
        initialDrop={dropoffLocation}
        onClose={() => setMapModalMode(null)}
        onConfirm={(selectedLoc) => {
          if (mapModalMode === 'pickup') {
            handlePickupChange(selectedLoc);
          } else if (mapModalMode === 'drop') {
            handleDropoffChange(selectedLoc);
          }
          setMapModalMode(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: THEME.spacing.md,
    paddingVertical: THEME.spacing.sm,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTextWrap: { flex: 1 },
  topTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  topSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 1,
  },
  container: {
    padding: THEME.spacing.md,
    paddingBottom: 36,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  snapshotCard: {
    marginBottom: THEME.spacing.md,
    borderColor: THEME.colors.purple600,
    backgroundColor: THEME.colors.surface,
  },
  snapshotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  snapshotFleet: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A78BFA',
  },
  snapshotVehicle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginTop: 2,
  },
  snapshotMeta: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  snapshotRateBox: {
    alignItems: 'flex-end',
    backgroundColor: THEME.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  snapshotRate: {
    fontSize: 14,
    fontWeight: '800',
    color: '#DDD6FE',
  },
  snapshotEst: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.success,
    marginTop: 2,
  },
  verifiedContactBox: {
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    padding: 12,
    marginBottom: THEME.spacing.md,
  },
  verifiedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  verifiedLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    letterSpacing: 0.5,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: THEME.colors.successBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: THEME.borderRadius.pill,
  },
  verifiedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.success,
  },
  verifiedPhone: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 8,
  },
  rowStack: {
    flexDirection: 'column',
    gap: 0,
  },
  halfCol: { flex: 1, minWidth: 0 },
  stepperLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    paddingHorizontal: 8,
    marginBottom: THEME.spacing.md,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  errMsg: {
    color: THEME.colors.danger,
    fontSize: 11,
    marginTop: -10,
    marginBottom: 10,
  },
  mapRouteSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.4)',
    borderRadius: THEME.borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: THEME.spacing.md,
  },
  mapRouteLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  mapRouteText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DDD6FE',
  },
  useDistChip: {
    backgroundColor: THEME.colors.primary,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: THEME.borderRadius.pill,
  },
  useDistChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
