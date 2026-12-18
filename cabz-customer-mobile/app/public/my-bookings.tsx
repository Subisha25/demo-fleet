import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/Header';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { publicBookingService } from '@/services/publicBookingService';
import { BookingRecord } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

type StatusFilter = 'ALL' | 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export default function PublicMyBookingsScreen() {
  const router = useRouter();
  const { token } = usePublicAuth();
  const { resetDraft } = useBooking();
  const { isLargeScreen, pagePad, maxContentWidth } = useResponsive();

  const [rides, setRides] = useState<BookingRecord[]>([]);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRides = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await publicBookingService.getMyRides(token);
      if (res.success && Array.isArray(res.rides)) {
        setRides(res.rides);
      }
    } catch (err) {
      console.warn('[PublicMyBookings] Fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadRides();
    }, [token])
  );

  const filteredRides = useMemo(() => {
    if (filter === 'ALL') return rides;
    return rides.filter((r) => {
      const st = String(r.status || '').toUpperCase();
      if (filter === 'PENDING') return ['PENDING', '0', 'CONFIRM PENDING'].includes(st);
      if (filter === 'CONFIRMED')
        return ['CONFIRMED', 'DRIVER_ASSIGNED', 'IN_TRIP', '1', '2'].includes(st);
      if (filter === 'COMPLETED') return ['COMPLETED', 'CLOSED', '4', '5'].includes(st);
      if (filter === 'CANCELLED') return ['CANCELLED', 'REJECTED', '6'].includes(st);
      return true;
    });
  }, [rides, filter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={[styles.headerBlock, { paddingHorizontal: pagePad }]}>
        <Header title="My Bookings" subtitle="Live CABZ Ride History" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
          {STATUS_TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterChip, filter === tab.key && styles.filterChipActive]}
              onPress={() => setFilter(tab.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === tab.key && styles.filterTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.container,
          { padding: pagePad, paddingBottom: 24, alignItems: isLargeScreen ? 'center' : undefined },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            tintColor={THEME.colors.purple600}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadRides();
            }}
          />
        }
      >
        <View style={{ width: '100%', maxWidth: maxContentWidth }}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={THEME.colors.purple600} />
          </View>
        ) : filteredRides.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="car-outline" size={40} color="#A78BFA" />
            <Text style={styles.emptyTitle}>
              {rides.length === 0 ? 'No Bookings Yet' : `No ${filter.toLowerCase()} bookings`}
            </Text>
            <Text style={styles.emptySub}>
              Start a new booking to browse available vehicles and transparent Per-KM packages.
            </Text>
            <Button
              title="Book a Cab"
              onPress={() => {
                resetDraft();
                router.push('/public-flow/select-vehicle' as Href);
              }}
              style={styles.bookBtn}
            />
          </Card>
        ) : (
          filteredRides.map((ride) => (
            <TouchableOpacity
              key={ride.bookingCode || ride.id}
              activeOpacity={0.85}
              onPress={() =>
                router.push({
                  pathname: '/public-flow/track',
                  params: { bookingCode: ride.bookingCode },
                })
              }
            >
              <Card style={styles.rideCard}>
                <View style={styles.rideTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.codeText}>#{ride.bookingCode}</Text>
                    <Text style={styles.fleetText} numberOfLines={1}>
                      {ride.fleet?.name || ride.fleetName ? `${ride.fleet?.name || ride.fleetName} • ` : ''}
                      {ride.vehicleCategory}
                    </Text>
                  </View>
                  <StatusBadge status={ride.status} label={ride.statusLabel} />
                </View>

                <View style={styles.routeBox}>
                  <Text style={styles.routeText} numberOfLines={1}>
                    From: {ride.pickupAddress || ride.pickup?.address}
                  </Text>
                  <Text style={styles.routeText} numberOfLines={1}>
                    To: {ride.dropoffAddress || ride.dropoff?.address}
                  </Text>
                </View>

                <View style={styles.rideBottom}>
                  <Text style={styles.dateText}>
                    {ride.bookingDate ? String(ride.bookingDate).split('T')[0] : ''}{' '}
                    {ride.bookingTime || ''}
                  </Text>
                  <Text style={styles.fareText}>
                    {ride.fareAmount
                      ? `₹${ride.fareAmount}`
                      : ride.ratePerKm
                      ? `₹${ride.ratePerKm}/km`
                      : 'Package Tariff'}
                  </Text>
                </View>
              </Card>
            </TouchableOpacity>
          ))
        )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  headerBlock: {
    paddingHorizontal: THEME.spacing.md,
    paddingBottom: 10,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: THEME.borderRadius.pill,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    backgroundColor: THEME.colors.surfaceAlt,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: THEME.colors.primary,
    borderColor: THEME.colors.purple600,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  container: {
    padding: THEME.spacing.md,
    paddingBottom: 32,
  },
  centerBox: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    padding: 28,
    marginTop: 12,
    gap: 8,
  },
  emptyTitle: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  emptySub: {
    fontSize: THEME.fontSize.xs,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  bookBtn: {
    marginTop: 8,
    minWidth: 160,
  },
  rideCard: {
    marginBottom: THEME.spacing.md,
  },
  rideTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  codeText: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: '#C4B5FD',
  },
  fleetText: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  routeBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
    gap: 4,
  },
  routeText: {
    fontSize: 13,
    color: THEME.colors.textPrimary,
    fontWeight: '500',
  },
  rideBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  dateText: {
    fontSize: 11,
    color: THEME.colors.textMuted,
    fontWeight: '600',
  },
  fareText: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: '#34D399',
  },
});
