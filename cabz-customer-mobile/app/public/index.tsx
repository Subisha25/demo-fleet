import React, { useCallback, useState } from 'react';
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
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { publicBookingService } from '@/services/publicBookingService';
import { BookingRecord } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

export default function PublicHomeScreen() {
  const router = useRouter();
  const { customer, token } = usePublicAuth();
  const { resetDraft } = useBooking();
  const { isSmallPhone, isLargeScreen, pagePad, cardPad, maxContentWidth, scaleFont, width } =
    useResponsive();
  const twoColStats = width < 400;

  const [rides, setRides] = useState<BookingRecord[]>([]);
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
      console.warn('[PublicHome] Error loading customer rides:', err);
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

  const pendingCount = rides.filter((r) =>
    ['PENDING', '0', 'CONFIRM PENDING'].includes(String(r.status || '').toUpperCase())
  ).length;
  const confirmedCount = rides.filter((r) =>
    ['CONFIRMED', 'DRIVER_ASSIGNED', 'IN_TRIP', '1', '2'].includes(
      String(r.status || '').toUpperCase()
    )
  ).length;
  const completedCount = rides.filter((r) =>
    ['COMPLETED', 'CLOSED', '4', '5'].includes(String(r.status || '').toUpperCase())
  ).length;

  const handleStartBooking = () => {
    resetDraft();
    router.push('/public-flow/select-vehicle' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            padding: pagePad,
            paddingBottom: 24,
            alignItems: isLargeScreen ? 'center' : undefined,
          },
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
        <Header
          title="CABZ Customer Hub"
          subtitle="Verified Mobility Portal"
          rightElement={
            <View style={styles.verifiedPill}>
              <Ionicons name="shield-checkmark" size={12} color={THEME.colors.success} />
              <Text style={styles.verifiedPillText}>Verified</Text>
            </View>
          }
        />

        {/* Authenticated Customer Profile Card */}
        <View style={[styles.profileHero, { padding: cardPad, marginBottom: isSmallPhone ? 10 : 14 }]}>
          <View style={styles.heroGlow} />
          <View style={styles.heroTopRow}>
            <View style={[styles.avatar, isSmallPhone && styles.avatarCompact]}>
              <Text style={[styles.avatarText, isSmallPhone && { fontSize: 17 }]}>
                {(customer?.name || 'P').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.heroEyebrow}>AUTHENTICATED PASSENGER</Text>
              <Text style={[styles.heroName, { fontSize: scaleFont(17, 15) }]} numberOfLines={1}>
                {customer?.name || 'CABZ Passenger'}
              </Text>
              <Text style={[styles.heroPhone, { fontSize: scaleFont(13, 12) }]}>
                +91 {customer?.phone}
              </Text>
              {customer?.email ? (
                <Text style={styles.heroEmail} numberOfLines={1}>
                  {customer.email}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.editIconBtn}
              onPress={() => router.push('/public/profile' as Href)}
            >
              <Ionicons name="create-outline" size={17} color="#E9D5FF" />
            </TouchableOpacity>
          </View>

          <View style={[styles.ctaRow, { marginTop: isSmallPhone ? 12 : 14 }]}>
            <Button
              title="Book a Cab"
              onPress={handleStartBooking}
              style={styles.primaryActionBtn}
            />
            <Button
              title="My Bookings"
              variant="soft"
              onPress={() => router.push('/public/my-bookings' as Href)}
              style={styles.secondaryActionBtn}
            />
          </View>
        </View>

        {/* Booking Summary Stats */}
        <View style={[styles.statsRow, twoColStats && styles.statsRowGrid]}>
          <TouchableOpacity
            style={[styles.statCard, twoColStats && styles.statCardHalf]}
            onPress={() => router.push('/public/my-bookings' as Href)}
          >
            <Text style={[styles.statNum, { color: '#C4B5FD' }]}>{rides.length}</Text>
            <Text style={styles.statLabel} numberOfLines={1}>Total Rides</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statCard, twoColStats && styles.statCardHalf]}
            onPress={() => router.push('/public/my-bookings' as Href)}
          >
            <Text style={[styles.statNum, { color: THEME.colors.warning }]}>
              {pendingCount}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statCard, twoColStats && styles.statCardHalf]}
            onPress={() => router.push('/public/my-bookings' as Href)}
          >
            <Text style={[styles.statNum, { color: THEME.colors.success }]}>
              {confirmedCount}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>Confirmed</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statCard, twoColStats && styles.statCardHalf]}
            onPress={() => router.push('/public/my-bookings' as Href)}
          >
            <Text style={[styles.statNum, { color: '#818CF8' }]}>
              {completedCount}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>Completed</Text>
          </TouchableOpacity>
        </View>

        {/* Website Sequence Feature Card */}
        <Card style={styles.sequenceCard}>
          <View style={styles.seqTop}>
            <View style={styles.seqIcon}>
              <Ionicons name="layers-outline" size={20} color="#C4B5FD" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.seqTitle}>How CABZ Public Booking Works</Text>
              <Text style={styles.seqDesc}>
                1. Pick Vehicle & Package → 2. Select Pickup & Drop on Map → 3. Review Fare & Confirm.
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.startLinkRow} onPress={handleStartBooking}>
            <Text style={styles.startLinkText}>Start New Cab Booking</Text>
            <Ionicons name="arrow-forward" size={16} color="#A78BFA" />
          </TouchableOpacity>
        </Card>

        {/* Recent Bookings Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Bookings</Text>
          <TouchableOpacity onPress={() => router.push('/public/my-bookings' as Href)}>
            <Text style={styles.viewAllText}>View All ({rides.length})</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={THEME.colors.purple600} style={{ marginTop: 24 }} />
        ) : rides.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="car-outline" size={34} color="#A78BFA" />
            <Text style={styles.emptyTitle}>No Bookings Yet</Text>
            <Text style={styles.emptySub}>
              Tap &ldquo;Book a Cab&rdquo; to browse available vehicles and transparent per-KM packages.
            </Text>
          </Card>
        ) : (
          rides.slice(0, 3).map((ride) => (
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
                    <Text style={styles.rideCode}>#{ride.bookingCode}</Text>
                    <Text style={styles.rideFleet} numberOfLines={1}>
                      {ride.fleet?.name || ride.fleetName ? `${ride.fleet?.name || ride.fleetName} • ` : ''}
                      {ride.vehicleCategory}
                    </Text>
                  </View>
                  <StatusBadge status={ride.status} label={ride.statusLabel} />
                </View>

                <Text style={styles.rideRoute} numberOfLines={1}>
                  {ride.pickupAddress || ride.pickup?.address} →{' '}
                  {ride.dropoffAddress || ride.dropoff?.address}
                </Text>

                <View style={styles.rideFooter}>
                  <Text style={styles.rideDate}>
                    {ride.bookingDate ? String(ride.bookingDate).split('T')[0] : ''}{' '}
                    {ride.bookingTime || ''}
                  </Text>
                  <Text style={styles.rideRate}>
                    {ride.fareAmount
                      ? `₹${ride.fareAmount}`
                      : ride.ratePerKm
                      ? `₹${ride.ratePerKm}/km`
                      : 'Tariff Verified'}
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
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  container: { padding: THEME.spacing.md, paddingBottom: 32 },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.successBg,
    borderColor: THEME.colors.successBorder,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.pill,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.success,
  },
  profileHero: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.xl,
    padding: THEME.spacing.lg,
    borderWidth: 1,
    borderColor: THEME.colors.purple600,
    marginBottom: THEME.spacing.md,
    overflow: 'hidden',
    ...THEME.shadow.md,
  },
  heroGlow: {
    position: 'absolute',
    top: -45,
    right: -35,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(91, 61, 245, 0.24)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompact: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroInfo: { flex: 1, minWidth: 0 },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A78BFA',
    letterSpacing: 0.9,
  },
  heroName: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginTop: 2,
  },
  heroPhone: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '700',
    color: '#DDD6FE',
    marginTop: 1,
  },
  heroEmail: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  editIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: THEME.spacing.md,
  },
  primaryActionBtn: { flex: 1 },
  secondaryActionBtn: { flex: 1 },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: THEME.spacing.md,
  },
  statsRowGrid: {
    flexWrap: 'wrap',
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    alignItems: 'center',
  },
  statCardHalf: {
    flexGrow: 1,
    flexBasis: '47%',
  },
  statNum: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  sequenceCard: {
    marginBottom: THEME.spacing.md,
    backgroundColor: THEME.colors.surface,
  },
  seqTop: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  seqIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: THEME.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seqTitle: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  seqDesc: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 3,
    lineHeight: 17,
  },
  startLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
  },
  startLinkText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#A78BFA',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#A78BFA',
  },
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  rideCard: {
    marginBottom: THEME.spacing.sm,
  },
  rideTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  rideCode: {
    fontSize: 14,
    fontWeight: '800',
    color: '#C4B5FD',
  },
  rideFleet: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  rideRoute: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.textPrimary,
    marginTop: 8,
  },
  rideFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
  },
  rideDate: {
    fontSize: 11,
    color: THEME.colors.textMuted,
  },
  rideRate: {
    fontSize: 13,
    fontWeight: '800',
    color: '#34D399',
  },
});
