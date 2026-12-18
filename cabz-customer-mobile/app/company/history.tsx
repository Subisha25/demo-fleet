import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/Header';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { THEME } from '@/constants/theme';
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { companyBookingService } from '@/services/companyBookingService';
import { CompanyBookingRecord } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

type QueueFilter = 'all' | 'pending' | 'payment-pending' | 'closed' | 'completed';

const FILTERS: { key: QueueFilter; label: string }[] = [
  { key: 'all', label: 'All Orders' },
  { key: 'pending', label: 'Confirm Pending' },
  { key: 'payment-pending', label: 'Payment Pending' },
  { key: 'closed', label: 'Close Pending' },
  { key: 'completed', label: 'Completed' },
];

export default function CompanyOrderHistoryScreen() {
  const { pagePad, cardPad, maxContentWidth } = useResponsive();
  const { companyUser, company, token } = useCompanyAuth();

  const [filter, setFilter] = useState<QueueFilter>('all');
  const [orders, setOrders] = useState<CompanyBookingRecord[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<CompanyBookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const tenantId = company?.tenantId || companyUser?.tenantId;

  const loadOrders = async (activeFilter: QueueFilter) => {
    if (!token || !companyUser?.userId) {
      setLoading(false);
      return;
    }
    try {
      let res;
      if (activeFilter === 'pending') {
        res = await companyBookingService.getPendingOrders(
          companyUser.userId,
          token,
          tenantId
        );
      } else if (activeFilter === 'payment-pending') {
        res = await companyBookingService.getPaymentPendingOrders(
          companyUser.userId,
          token,
          tenantId
        );
      } else if (activeFilter === 'closed') {
        res = await companyBookingService.getClosedOrders(
          companyUser.userId,
          token,
          tenantId
        );
      } else if (activeFilter === 'completed') {
        res = await companyBookingService.getCompletedOrders(
          companyUser.userId,
          token,
          tenantId
        );
      } else {
        res = await companyBookingService.getAllOrders(
          companyUser.userId,
          token,
          tenantId
        );
      }
      setOrders(res?.success && Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.warn('[CompanyHistory] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadOrders(filter);
    }, [filter, token, companyUser?.userId])
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={[styles.headerWrap, { paddingHorizontal: pagePad }]}>
        <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        <Header
          title="Corporate Orders"
          subtitle={company?.companyName || 'Company Travel History'}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => {
                setLoading(true);
                setFilter(f.key);
              }}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === f.key && styles.filterTextActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, { padding: pagePad }]}
        refreshControl={
          <RefreshControl
            tintColor={THEME.colors.purple600}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadOrders(filter);
            }}
          />
        }
      >
        <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        {loading ? (
          <ActivityIndicator size="large" color={THEME.colors.purple600} style={{ marginTop: 40 }} />
        ) : orders.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="document-text-outline" size={36} color="#A78BFA" />
            <Text style={styles.emptyTitle}>No Bookings in Queue</Text>
            <Text style={styles.emptySub}>
              No corporate bookings match the selected filter right now.
            </Text>
          </Card>
        ) : (
          orders.map((order) => {
            const pickupDisplay = order.pickupArea || order.pickupPoint || '-';
            return (
              <TouchableOpacity
                key={order.bookingId}
                activeOpacity={0.85}
                onPress={() => setSelectedOrder(order)}
              >
                <Card style={styles.orderCard}>
                  <View style={styles.orderTop}>
                    <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                      <Text style={styles.orderCode} numberOfLines={1}>
                        {order.bookingCode ? `#${order.bookingCode} • ` : ''}
                        {order.pickupPoint || 'Corporate Ride'}
                      </Text>
                      <Text style={styles.orderSub} numberOfLines={2}>
                        {order.preferredType || 'Vehicle'} • {order.pickupCity || ''} •{' '}
                        {order.bookingDate ? String(order.bookingDate).split('T')[0] : ''}
                      </Text>
                    </View>
                    <StatusBadge status={order.confirmStatus || '0'} />
                  </View>

                  <View style={styles.routeWrap}>
                    <Text style={styles.routeLine} numberOfLines={1}>
                      Pickup: {pickupDisplay}
                    </Text>
                    <Text style={styles.routeLine} numberOfLines={1}>
                      Drop: {order.dropPoint || '-'}
                    </Text>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        )}
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(selectedOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedOrder(null)}
      >
        <View style={[styles.modalBackdrop, { padding: pagePad }]}>
          <Card style={[styles.modalCard, { padding: cardPad, maxWidth: maxContentWidth, width: '100%', alignSelf: 'center' }]}>
            <View style={styles.modalTop}>
              <Text style={styles.modalTitle}>Corporate Booking Details</Text>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}>
                <Ionicons name="close" size={22} color={THEME.colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView
              contentContainerStyle={{ paddingBottom: 6 }}
              showsVerticalScrollIndicator={false}
            >
              {selectedOrder ? (
                <View style={styles.detailList}>
                  <StatusBadge status={selectedOrder.confirmStatus || '0'} />
                  <Text style={styles.detailLine}>
                    Booking Reference: {selectedOrder.bookingCode || selectedOrder.bookingId}
                  </Text>
                  <Text style={styles.detailLine}>
                    Booking Type: {selectedOrder.pickupPoint || 'N/A'}
                  </Text>
                  <Text style={styles.detailLine}>
                    Vehicle Type: {selectedOrder.preferredType || 'N/A'}
                  </Text>
                  <Text style={styles.detailLine}>
                    City: {selectedOrder.pickupCity || 'N/A'}
                  </Text>
                  <Text style={styles.detailLine}>
                    Pickup: {selectedOrder.pickupArea || selectedOrder.pickupPoint || 'N/A'}
                  </Text>
                  <Text style={styles.detailLine}>
                    Drop: {selectedOrder.dropPoint || 'N/A'}
                  </Text>
                  <Text style={styles.detailLine}>
                    Passengers: {selectedOrder.travellersCount ?? 1}
                  </Text>
                  {selectedOrder.purpose ? (
                    <Text style={styles.detailLine}>Purpose: {selectedOrder.purpose}</Text>
                  ) : null}
                  {selectedOrder.notes || selectedOrder.remarks ? (
                    <Text style={styles.detailLine}>
                      Package / Notes: {selectedOrder.notes || selectedOrder.remarks}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  headerWrap: {
    paddingHorizontal: THEME.spacing.md,
    paddingBottom: 10,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
  },
  filterChip: {
    paddingHorizontal: 12,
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
  filterTextActive: { color: '#FFFFFF' },
  container: { padding: THEME.spacing.md, paddingBottom: 32 },
  emptyCard: {
    alignItems: 'center',
    padding: 28,
    gap: 8,
    marginTop: 12,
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
  orderCard: { marginBottom: THEME.spacing.md },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  orderCode: {
    fontSize: 14,
    fontWeight: '800',
    color: '#C4B5FD',
  },
  orderSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  routeWrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
    gap: 3,
  },
  routeLine: {
    fontSize: 12,
    color: THEME.colors.textPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: THEME.spacing.lg,
  },
  modalCard: { padding: THEME.spacing.lg, maxHeight: '85%' },
  modalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  detailList: { gap: 8 },
  detailLine: {
    fontSize: 13,
    color: THEME.colors.textPrimary,
    fontWeight: '500',
  },
});
