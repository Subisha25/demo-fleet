import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { publicBookingService } from '@/services/publicBookingService';
import { BookingRecord } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

export default function PublicTrackScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isLargeScreen, pagePad, maxContentWidth, twoColShouldStack } = useResponsive();
  const params = useLocalSearchParams<{
    bookingCode?: string;
    justBooked?: string;
    fleetName?: string;
    companyName?: string;
    vehicle?: string;
    pickup?: string;
    drop?: string;
    schedule?: string;
    agreedRate?: string;
    estFare?: string;
    estDist?: string;
  }>();
  const { token } = usePublicAuth();
  const { resetDraft } = useBooking();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const code = params.bookingCode || '';

  const loadTrack = async () => {
    if (!token || !code) {
      setLoading(false);
      return;
    }
    try {
      const res = await publicBookingService.trackRide(code, token);
      if (res.success) {
        setBooking(res);
      }
    } catch (err) {
      console.warn('[PublicTrack] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrack();
    const interval = setInterval(loadTrack, 10000);
    return () => clearInterval(interval);
  }, [code, token]);

  const handleCallDriver = () => {
    if (booking?.driver?.phone) {
      Linking.openURL(`tel:${booking.driver.phone}`).catch(() => {});
    } else {
      Alert.alert(
        'Driver Assignment Pending',
        'Your booking is awaiting Fleet Admin confirmation and driver allocation.'
      );
    }
  };

  const displayFleet =
    booking?.fleet?.name || booking?.fleetName || params.fleetName || 'Assigned Operator';
  const displayPickup =
    booking?.pickup?.address || booking?.pickupAddress || params.pickup || '-';
  const displayDrop =
    booking?.dropoff?.address || booking?.dropoffAddress || params.drop || '-';
  const displayVehicle =
    booking?.vehicle?.type || booking?.vehicleCategory || params.vehicle || 'Sedan Standard';
  const displayFare = booking?.fareAmount
    ? `₹${booking.fareAmount}`
    : params.estFare
    ? `Est. ₹${params.estFare}`
    : booking?.ratePerKm || params.agreedRate
    ? `₹${booking?.ratePerKm || params.agreedRate}/km`
    : 'Tariff Verified';

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.replace('/public/my-bookings' as Href)}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={20} color={THEME.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Booking #{code || 'Status'}</Text>
        <TouchableOpacity onPress={loadTrack} style={styles.backBtn}>
          <Ionicons name="refresh" size={18} color="#A78BFA" />
        </TouchableOpacity>
      </View>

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
        {params.justBooked === '1' ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={24} color={THEME.colors.success} />
            <View style={styles.successTextWrap}>
              <Text style={styles.successTitle}>Ride Request Placed!</Text>
              <Text style={styles.successSub}>
                Saved to {displayFleet}&apos;s Fleet Admin Confirm Pending queue.
              </Text>
            </View>
          </View>
        ) : null}

        {loading && !params.fleetName ? (
          <ActivityIndicator size="large" color={THEME.colors.purple600} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.label}>BOOKING REFERENCE</Text>
                  <Text style={styles.refCode}>#{code}</Text>
                  <Text style={styles.title}>{displayFleet}</Text>
                  {params.companyName ? (
                    <Text style={styles.companySub}>{params.companyName}</Text>
                  ) : null}
                </View>
                <StatusBadge
                  status={booking?.status || 'PENDING'}
                  label={booking?.statusLabel || 'Pending Fleet Confirmation'}
                />
              </View>

              <View style={styles.divider} />

              <Text style={styles.label}>ITINERARY</Text>
              <Text style={styles.routeLine}>Pickup: {displayPickup}</Text>
              <Text style={styles.routeLine}>Drop: {displayDrop}</Text>
              {params.schedule || booking?.bookingDate ? (
                <Text style={styles.scheduleLine}>
                  Schedule:{' '}
                  {params.schedule ||
                    `${String(booking?.bookingDate || '').split('T')[0]} ${
                      booking?.bookingTime || ''
                    }`}
                </Text>
              ) : null}

              <View style={styles.metaRow}>
                <Text style={styles.metaPill}>{displayVehicle}</Text>
                <Text style={styles.metaPill}>{displayFare}</Text>
              </View>
            </Card>

            <Card style={styles.card}>
              <Text style={styles.label}>DRIVER & VEHICLE DISPATCH</Text>
              <Text style={styles.driverName}>
                {booking?.driver?.name || booking?.driverName || 'Awaiting Fleet Admin Dispatch'}
              </Text>
              {booking?.vehicle?.number || booking?.vehicleNumber ? (
                <Text style={styles.driverSub}>
                  Vehicle No: {booking.vehicle?.number || booking.vehicleNumber}
                </Text>
              ) : (
                <Text style={styles.driverSub}>
                  Driver and cab details will appear automatically once Fleet Admin approves the request.
                </Text>
              )}

              <View style={[styles.actionsRow, twoColShouldStack && { flexDirection: 'column' }]}>
                <Button
                  title="Call Driver"
                  onPress={handleCallDriver}
                  variant="outline"
                  style={twoColShouldStack ? undefined : styles.flexBtn}
                />
                <Button
                  title="Emergency SOS"
                  onPress={() => Linking.openURL('tel:112').catch(() => {})}
                  variant="danger"
                  style={twoColShouldStack ? undefined : styles.flexBtn}
                />
              </View>
            </Card>

            <View style={styles.bottomActions}>
              <Button
                title="View My Bookings"
                onPress={() => router.replace('/public/my-bookings' as Href)}
                style={{ marginBottom: 10 }}
              />
              <Button
                title="Book Another Cab"
                onPress={() => {
                  resetDraft();
                  router.replace('/public-flow/select-vehicle' as Href);
                }}
                variant="soft"
              />
            </View>
          </>
        )}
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
    justifyContent: 'space-between',
    paddingHorizontal: THEME.spacing.md,
    paddingVertical: THEME.spacing.sm,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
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
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.successBg,
    borderColor: THEME.colors.successBorder,
    borderWidth: 1,
    borderRadius: THEME.borderRadius.md,
    padding: 12,
    marginBottom: THEME.spacing.md,
  },
  successTextWrap: { flex: 1 },
  successTitle: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '800',
    color: THEME.colors.success,
  },
  successSub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  card: {
    marginBottom: THEME.spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.colors.textMuted,
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  refCode: {
    fontSize: 15,
    fontWeight: '800',
    color: '#C4B5FD',
  },
  title: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginTop: 2,
  },
  companySub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.colors.surfaceBorder,
    marginVertical: 12,
  },
  routeLine: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '600',
    color: THEME.colors.textPrimary,
    marginBottom: 4,
  },
  scheduleLine: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  metaPill: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DDD6FE',
    backgroundColor: THEME.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  driverName: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  driverSub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  flexBtn: { flex: 1 },
  bottomActions: { marginTop: 4 },
});
