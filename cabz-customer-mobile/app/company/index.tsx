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
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { companyBookingService } from '@/services/companyBookingService';
import { CompanyBookingRecord, CompanyBookingStats } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

export default function CompanyDashboardScreen() {
  const router = useRouter();
  const { pagePad, cardPad, gap, maxContentWidth, scaleFont } = useResponsive();
  const { companyUser, company, fleet, token, refreshCompanyContext } = useCompanyAuth();

  const [stats, setStats] = useState<CompanyBookingStats>({
    confirmPending: 0,
    paymentPending: 0,
    closePending: 0,
    completedOrders: 0,
  });
  const [recentPending, setRecentPending] = useState<CompanyBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const tenantId = company?.tenantId || companyUser?.tenantId;

  const loadDashboard = async () => {
    if (!token || !companyUser?.userId) {
      setLoading(false);
      return;
    }
    try {
      await refreshCompanyContext();
      const [statsRes, pendingRes]: any[] = await Promise.all([
        companyBookingService
          .getOrderStats(companyUser.userId, token, tenantId)
          .catch(() => null),
        companyBookingService
          .getPendingOrders(companyUser.userId, token, tenantId)
          .catch(() => null),
      ]);

      const d = statsRes?.data || statsRes || {};
      const pendingList = Array.isArray(pendingRes?.data) ? pendingRes.data : [];
      setRecentPending(pendingList.slice(0, 4));

      setStats({
        confirmPending: Math.max(
          Number(d.confirmPendingOrder ?? d.confirmPending ?? 0),
          pendingList.length
        ),
        paymentPending: Number(
          d.paymentPendingOrderCount ?? d.paymentPending ?? 0
        ),
        closePending: Number(d.closedPendingOrder ?? d.closePending ?? 0),
        completedOrders: Number(
          d.paymentCompletedOrderCount ?? d.completedOrders ?? 0
        ),
      });
    } catch (err) {
      console.warn('[CompanyDashboard] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [token, companyUser?.userId])
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.container, { padding: pagePad }]}
        refreshControl={
          <RefreshControl
            tintColor={THEME.colors.purple600}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDashboard();
            }}
          />
        }
      >
        <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        <Header
          title={company?.companyName || 'Corporate Portal'}
          subtitle={fleet?.fleetName ? `Fleet: ${fleet.fleetName}` : 'CABZ Corporate Mobility'}
          rightElement={
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>
                {(companyUser?.role || 'user').toUpperCase()}
              </Text>
            </View>
          }
        />

        {/* Corporate User & Company Identity Card */}
        <View style={[styles.heroCard, { padding: cardPad }]}>
          <View style={styles.heroGlow} />
          <Text style={styles.heroEyebrow}>AUTHENTICATED CORPORATE PROFILE</Text>
          <Text style={[styles.heroTitle, { fontSize: scaleFont(20) }]} numberOfLines={2}>
            {companyUser?.username || 'Employee'}
          </Text>
          <Text style={styles.heroEmail} numberOfLines={1}>{companyUser?.email}</Text>
          {companyUser?.mobile ? (
            <Text style={styles.heroPhone}>+91 {companyUser.mobile}</Text>
          ) : null}

          <View style={styles.contextRow}>
            <View style={styles.contextBadge}>
              <Ionicons name="business" size={13} color="#DDD6FE" />
              <Text style={styles.contextText}>
                {company?.companyName || 'Assigned Company'}
              </Text>
            </View>
            {fleet?.fleetName ? (
              <View style={styles.contextBadge}>
                <Ionicons name="car-sport" size={13} color="#DDD6FE" />
                <Text style={styles.contextText}>{fleet.fleetName}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.ctaRow}>
            <Button
              title="Book a Cab"
              onPress={() => router.push('/company/book' as Href)}
              style={{ flex: 1 }}
            />
            <Button
              title="Orders History"
              variant="soft"
              onPress={() => router.push('/company/history' as Href)}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {/* Live Corporate Order Stats Grid */}
        <Text style={styles.sectionTitle}>Company Order Queues</Text>
        <View style={[styles.statsGrid, { gap }]}>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/company/history' as Href)}
          >
            <Text style={[styles.statNum, { color: THEME.colors.warning }]}>
              {stats.confirmPending ?? 0}
            </Text>
            <Text style={styles.statLabel}>Confirm Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/company/history' as Href)}
          >
            <Text style={[styles.statNum, { color: '#C4B5FD' }]}>
              {stats.paymentPending ?? 0}
            </Text>
            <Text style={styles.statLabel}>Payment Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/company/history' as Href)}
          >
            <Text style={[styles.statNum, { color: '#818CF8' }]}>
              {stats.closePending ?? 0}
            </Text>
            <Text style={styles.statLabel}>Close Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/company/history' as Href)}
          >
            <Text style={[styles.statNum, { color: THEME.colors.success }]}>
              {stats.completedOrders ?? 0}
            </Text>
            <Text style={styles.statLabel}>Completed</Text>
          </TouchableOpacity>
        </View>

        {/* Recent Pending Bookings */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Pending Requests</Text>
          <TouchableOpacity onPress={() => router.push('/company/history' as Href)}>
            <Text style={styles.viewAllLink}>View All</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={THEME.colors.purple600} style={{ marginTop: 24 }} />
        ) : recentPending.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="checkmark-done-circle-outline" size={32} color="#A78BFA" />
            <Text style={styles.emptyTitle}>No Pending Requests</Text>
            <Text style={styles.emptySub}>
              Tap &ldquo;Book a Cab&rdquo; to request an authorized corporate ride.
            </Text>
          </Card>
        ) : (
          recentPending.map((item) => {
            const pickupDisplay = item.pickupArea || item.pickupPoint || '-';
            return (
              <Card key={item.bookingId} style={styles.bookingItem}>
                <View style={styles.bookingTop}>
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                    <Text style={styles.bookingCode} numberOfLines={1}>
                      {item.bookingCode ? `#${item.bookingCode} • ` : ''}
                      {item.pickupPoint || 'Corporate Trip'}
                    </Text>
                    <Text style={styles.bookingDate} numberOfLines={2}>
                      {item.preferredType || 'Vehicle'} • {item.pickupCity || 'City'} •{' '}
                      {item.bookingDate ? String(item.bookingDate).split('T')[0] : ''}
                    </Text>
                  </View>
                  <StatusBadge status={item.confirmStatus || '0'} />
                </View>
                <Text style={styles.routeLine} numberOfLines={1}>
                  Pickup: {pickupDisplay}
                </Text>
                <Text style={styles.routeLine} numberOfLines={1}>
                  Drop: {item.dropPoint || '-'}
                </Text>
              </Card>
            );
          })
        )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  container: { padding: THEME.spacing.md, paddingBottom: 32 },
  rolePill: {
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.borderRadius.pill,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DDD6FE',
  },
  heroCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.xl,
    padding: THEME.spacing.lg,
    borderWidth: 1,
    borderColor: THEME.colors.purple600,
    marginBottom: THEME.spacing.lg,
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
    backgroundColor: 'rgba(91, 61, 245, 0.25)',
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A78BFA',
    letterSpacing: 0.9,
  },
  heroTitle: {
    fontSize: THEME.fontSize.xl,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginTop: 4,
  },
  heroEmail: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  heroPhone: {
    fontSize: 12,
    color: '#DDD6FE',
    fontWeight: '700',
    marginTop: 2,
  },
  contextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  contextBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.pill,
  },
  contextText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.textPrimary,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    marginBottom: 10,
  },
  viewAllLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#A78BFA',
    marginBottom: 10,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: THEME.spacing.md,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 130,
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    ...THEME.shadow.sm,
  },
  statNum: {
    fontSize: THEME.fontSize.xl,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    gap: 6,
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
  },
  bookingItem: {
    marginBottom: THEME.spacing.sm,
  },
  bookingTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bookingCode: {
    fontSize: 13,
    fontWeight: '800',
    color: '#C4B5FD',
  },
  bookingDate: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  routeLine: {
    fontSize: 12,
    color: THEME.colors.textPrimary,
    marginTop: 2,
  },
});
