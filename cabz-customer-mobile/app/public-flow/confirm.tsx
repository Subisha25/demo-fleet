import React, { useRef, useState } from 'react';
import {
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
import { StepIndicator } from '@/components/ui/StepIndicator';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { isValidCoordinate, toBookingApiLocationPayload } from '@/services/locationService';
import { publicBookingService } from '@/services/publicBookingService';
import { useResponsive } from '@/utils/responsive';

export default function PublicConfirmBookingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { customer, token, verificationToken } = usePublicAuth();
  const { draft, resetDraft } = useBooking();
  const { isLargeScreen, pagePad, maxContentWidth } = useResponsive();

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState('');

  const pkg = draft.selectedPackage;
  const fleet = draft.selectedFleet;

  if (!pkg || !fleet) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>No Vehicle Package Selected</Text>
          <Button
            title="Select Vehicle & Package"
            onPress={() => router.replace('/public-flow/select-vehicle' as Href)}
          />
        </View>
      </SafeAreaView>
    );
  }

  const dist = draft.distanceKm || 0;
  const fareAmount =
    dist > 0 ? Math.round(dist * (pkg.amountPerKm || 0) * 100) / 100 : null;

  const handleConfirmBooking = async () => {
    if (submittingRef.current || submitting) return;
    setError('');
    if (!token || !customer?.phone) {
      setError('Authentication session missing. Please log in again.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await publicBookingService.createBooking(
        {
          packageDataId: pkg.packageDataId,
          customerName: draft.customerName || customer.name,
          customerEmail:
            draft.customerEmail === ''
              ? undefined
              : (draft.customerEmail ?? customer?.email ?? undefined),
          phone: customer.phone,
          verificationToken: verificationToken || undefined,
          ...toBookingApiLocationPayload(draft.pickup, draft.dropoff),
          pickupDate: draft.pickupDate,
          pickupTime: draft.pickupTime,
          travellersCount: draft.passengers || 1,
          ...(dist > 0 ? { distance: dist } : {}),
          vehicleMasterId: pkg.vehicleMasterId || null,
          vehicleId: pkg.vehicleId || null,
          vehicleTypeId: pkg.vehicleTypeId || null,
          vehicleType: pkg.vehicleType,
          vehicleModelName: pkg.vehicleModelName || pkg.vehicleType,
          fleetSlug: pkg.fleetSlug,
          companyId: pkg.companyId || null,
          notes: draft.notes || undefined,
        },
        token
      );

      const bookingCode = res.bookingCode || res.booking?.bookingCode;
      if (res.success && bookingCode) {
        const bookedSnapshot = {
          bookingCode,
          fleetName: res.fleetName || pkg.fleetName,
          companyName: res.companyName || pkg.companyName || '',
          vehicle: `${pkg.vehicleModelName || pkg.vehicleType} (${pkg.seatCapacity} Seats)`,
          pickup: draft.pickup.address,
          drop: draft.dropoff.address,
          schedule: `${draft.pickupDate} at ${draft.pickupTime}`,
          agreedRate: String(res.agreedRate || pkg.amountPerKm),
          estFare: res.estimatedFare ? String(res.estimatedFare) : fareAmount ? String(fareAmount) : '',
          estDist: res.estimatedDistance ? String(res.estimatedDistance) : dist > 0 ? String(dist) : '',
          justBooked: '1',
        };
        resetDraft();
        router.replace({
          pathname: '/public-flow/track',
          params: bookedSnapshot,
        });
      } else {
        setError(res.message || 'Unable to submit booking.');
      }
    } catch (err: any) {
      setError(err?.message || 'Network error submitting booking.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Review Fare & Confirm</Text>
      </View>

      <StepIndicator
        steps={['Vehicle', 'Details', 'Confirm']}
        currentStep={3}
      />

      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            padding: pagePad,
            paddingBottom: Math.max(insets.bottom, 20) + 12,
            alignItems: isLargeScreen ? 'center' : undefined,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: '100%', maxWidth: maxContentWidth }}>
        {/* Fleet, Vehicle & Package Header Card */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.fleetLabel}>
                {pkg.fleetName} {pkg.companyName ? `— ${pkg.companyName}` : ''}
              </Text>
              <Text style={styles.vehicleLabel}>
                {pkg.vehicleModelName || pkg.vehicleType}
              </Text>
              <Text style={styles.typeSub}>
                {pkg.vehicleType} • {pkg.seatCapacity} Seats • {pkg.packageType}
              </Text>
            </View>
            <View style={styles.fareTag}>
              <Text style={styles.fareTagAmount}>
                {fareAmount ? `₹${fareAmount.toLocaleString()}` : `₹${pkg.amountPerKm}/km`}
              </Text>
              <Text style={styles.fareTagSub}>
                {fareAmount ? `Est. (${dist} km)` : 'Agreed Rate'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.routeItem}>
            <Ionicons name="radio-button-on" size={14} color={THEME.colors.success} />
            <View style={styles.routeText}>
              <Text style={styles.routeLabel}>PICKUP LOCATION</Text>
              <Text style={styles.routeVal}>{draft.pickup.address}</Text>
              {isValidCoordinate(draft.pickup.latitude, draft.pickup.longitude) ? (
                <Text style={styles.coordHint}>
                  GPS: {draft.pickup.latitude!.toFixed(4)}, {draft.pickup.longitude!.toFixed(4)}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.routeItem}>
            <Ionicons name="location" size={15} color="#A78BFA" />
            <View style={styles.routeText}>
              <Text style={styles.routeLabel}>DROP LOCATION</Text>
              <Text style={styles.routeVal}>{draft.dropoff.address}</Text>
              {isValidCoordinate(draft.dropoff.latitude, draft.dropoff.longitude) ? (
                <Text style={styles.coordHint}>
                  GPS: {draft.dropoff.latitude!.toFixed(4)}, {draft.dropoff.longitude!.toFixed(4)}
                </Text>
              ) : null}
            </View>
          </View>
        </Card>

        {/* Booking Details Breakdown */}
        <Card style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>Booking & Fare Information</Text>

          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Passenger Name</Text>
            <Text style={styles.kvVal}>{draft.customerName || customer?.name}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Verified Mobile</Text>
            <Text style={styles.kvVal}>+91 {customer?.phone}</Text>
          </View>
          {draft.customerEmail ? (
            <View style={styles.kvRow}>
              <Text style={styles.kvKey}>Email</Text>
              <Text style={styles.kvVal}>{draft.customerEmail}</Text>
            </View>
          ) : null}
          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Schedule</Text>
            <Text style={styles.kvVal}>
              {draft.pickupDate} at {draft.pickupTime}
            </Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Passengers</Text>
            <Text style={styles.kvVal}>{draft.passengers}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvKey}>Agreed Rate</Text>
            <Text style={[styles.kvVal, { color: '#C4B5FD' }]}>
              ₹{pkg.amountPerKm} / km
            </Text>
          </View>
          {fareAmount ? (
            <View style={styles.kvRow}>
              <Text style={styles.kvKey}>Estimated Total ({dist} km)</Text>
              <Text style={[styles.kvVal, { color: THEME.colors.success }]}>
                ₹{fareAmount.toLocaleString()}
              </Text>
            </View>
          ) : null}
          {draft.notes ? (
            <View style={styles.kvRow}>
              <Text style={styles.kvKey}>Requests / Notes</Text>
              <Text style={styles.kvVal}>{draft.notes}</Text>
            </View>
          ) : null}
        </Card>

        <View style={styles.statusNotice}>
          <Ionicons name="time-outline" size={16} color={THEME.colors.warning} />
          <Text style={styles.statusNoticeText}>
            Your ride enters {pkg.fleetName}&apos;s Confirm Pending queue for Fleet Admin verification and driver allocation.
          </Text>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Button
          title="Confirm & Book Ride →"
          onPress={handleConfirmBooking}
          isLoading={submitting}
        />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  topTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  container: {
    padding: THEME.spacing.md,
    paddingBottom: 36,
  },
  summaryCard: {
    marginBottom: THEME.spacing.md,
    borderColor: THEME.colors.purple600,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  fleetLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#A78BFA',
  },
  vehicleLabel: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginTop: 2,
  },
  typeSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  fareTag: {
    alignItems: 'flex-end',
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: THEME.borderRadius.md,
  },
  fareTagAmount: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: '#DDD6FE',
  },
  fareTagSub: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A78BFA',
  },
  divider: {
    height: 1,
    backgroundColor: THEME.colors.surfaceBorder,
    marginVertical: 12,
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
  },
  routeText: { flex: 1 },
  routeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.colors.textMuted,
  },
  routeVal: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '600',
    color: THEME.colors.textPrimary,
    marginTop: 1,
  },
  coordHint: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A78BFA',
    marginTop: 2,
  },
  detailsCard: {
    marginBottom: THEME.spacing.md,
  },
  sectionTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginBottom: 10,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceAlt,
  },
  kvKey: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    fontWeight: '600',
    flexShrink: 0,
  },
  kvVal: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    color: THEME.colors.textPrimary,
    fontWeight: '800',
    textAlign: 'right',
  },
  statusNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.warningBg,
    borderColor: THEME.colors.warningBorder,
    borderWidth: 1,
    borderRadius: THEME.borderRadius.md,
    padding: 12,
    marginBottom: THEME.spacing.md,
  },
  statusNoticeText: {
    flex: 1,
    fontSize: 11,
    color: THEME.colors.warning,
    fontWeight: '600',
    lineHeight: 16,
  },
  errorText: {
    color: THEME.colors.danger,
    fontSize: THEME.fontSize.xs,
    fontWeight: '600',
    marginBottom: THEME.spacing.sm,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  emptyTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
});
