import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StepIndicator } from '@/components/ui/StepIndicator';
import { THEME } from '@/constants/theme';
import { useBooking } from '@/hooks/useBooking';
import { publicBookingService, resolveMediaUrl } from '@/services/publicBookingService';
import { PublicPackageItem } from '@/types/booking';
import { useResponsive } from '@/utils/responsive';

const SEAT_FILTERS = [
  { value: 0, label: 'All Vehicles' },
  { value: 4, label: '4+ Seats' },
  { value: 6, label: '6+ Seats' },
  { value: 7, label: '7+ Seats' },
];

interface VehiclePackageSelectorScreenProps {
  showBackButton?: boolean;
}

export const VehiclePackageSelectorScreen: React.FC<VehiclePackageSelectorScreenProps> = ({
  showBackButton = false,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { draft, selectPackage } = useBooking();
  const { isSmallPhone, isLargeScreen, pagePad, maxContentWidth, scaleFont } = useResponsive();

  const [seatFilter, setSeatFilter] = useState(0);
  const [selectedVehicleType, setSelectedVehicleType] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [packages, setPackages] = useState<PublicPackageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectingKey, setSelectingKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadEligiblePackages = useCallback(async () => {
    setError('');
    try {
      const res = await publicBookingService.getPublicPackages({
        seatCapacity: seatFilter > 0 ? seatFilter : undefined,
      });

      const list = res.success && Array.isArray(res.packages) ? res.packages : [];
      setPackages(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load available vehicles and packages.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [seatFilter]);

  useEffect(() => {
    setLoading(true);
    loadEligiblePackages();
  }, [loadEligiblePackages]);

  const uniqueVehicleTypes = useMemo(() => {
    const seen = new Set<string>();
    const types: string[] = [];
    for (const p of packages) {
      const vt = String(p.vehicleType || '').trim();
      if (!vt) continue;
      const key = vt.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      types.push(vt);
    }
    return types;
  }, [packages]);

  const visiblePackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((p) => {
      if (
        selectedVehicleType &&
        String(p.vehicleType || '').trim().toLowerCase() !== selectedVehicleType.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        p.vehicleModelName,
        p.vehicleType,
        p.packageName,
        p.packageType,
        p.fleetName,
        p.companyName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [packages, selectedVehicleType, searchQuery]);

  const getPkgKey = (p: PublicPackageItem) =>
    `${p.tenantId}-${p.packageDataId}-${p.vehicleMasterId || p.vehicleId || p.vehicleTypeId || p.vehicleType}`;

  const handleSelectPackageCard = async (pkg: PublicPackageItem) => {
    const key = getPkgKey(pkg);
    if (selectingKey || !pkg.tenantId || !pkg.fleetName) return;
    setSelectingKey(key);
    setError('');

    let verifiedPkg = pkg;
    try {
      // Confirm package & company strictly from the selected fleet's backend listing
      if (pkg.fleetSlug) {
        const fleetScoped = await publicBookingService.getPublicPackages({
          slug: pkg.fleetSlug,
          seatCapacity: pkg.seatCapacity || 1,
        });
        const scopedList =
          fleetScoped.success && Array.isArray(fleetScoped.packages)
            ? fleetScoped.packages
            : [];
        const matched = scopedList.find(
          (item) =>
            item.packageDataId === pkg.packageDataId &&
            (!pkg.companyId || item.companyId === pkg.companyId) &&
            (!pkg.vehicleTypeId || item.vehicleTypeId === pkg.vehicleTypeId)
        );
        if (!matched) {
          setError('Selected vehicle option is no longer available. Refreshing list...');
          await loadEligiblePackages();
          setSelectingKey(null);
          return;
        }
        verifiedPkg = matched;
      }
    } catch {
      // Keep the selected server-returned package record if transient verification fails
    } finally {
      setSelectingKey(null);
    }

    selectPackage(verifiedPkg, draft.distanceKm, {
      vehicleTypeId: verifiedPkg.vehicleTypeId || verifiedPkg.vehicleType,
      vehicleType: verifiedPkg.vehicleType,
      seatCapacity: verifiedPkg.seatCapacity,
      advanceBookingHours: verifiedPkg.advanceBookingHours,
      perKmRate: verifiedPkg.amountPerKm,
      packageDataId: verifiedPkg.packageDataId,
      vehicleImg: verifiedPkg.vehicleImg,
    });

    router.push('/public-flow/booking-details' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {showBackButton ? (
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={THEME.colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.topTextWrap}>
            <Text style={styles.topTitle} numberOfLines={1}>
              Book a Cab
            </Text>
            <Text style={styles.topSub} numberOfLines={1}>
              Step 1: Choose Vehicle & Package
            </Text>
          </View>
        </View>
      ) : (
        <View style={[styles.headerPad, { paddingHorizontal: pagePad }]}>
          <Header
            title="Book a Cab"
            subtitle="Step 1: Choose Vehicle & Package"
          />
        </View>
      )}

      <StepIndicator
        steps={['Vehicle', 'Details', 'Confirm']}
        currentStep={1}
      />

      {/* Search + Seat Capacity + Vehicle Type Filters */}
      <View style={[styles.filterSection, { paddingHorizontal: pagePad }]}>
        <Input
          placeholder="Search vehicle model, type, or package..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {SEAT_FILTERS.map((pill) => (
            <TouchableOpacity
              key={pill.value}
              style={[
                styles.filterChip,
                seatFilter === pill.value && styles.filterChipActive,
              ]}
              onPress={() => setSeatFilter(pill.value)}
            >
              <Text
                style={[
                  styles.filterText,
                  seatFilter === pill.value && styles.filterTextActive,
                ]}
              >
                {pill.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {uniqueVehicleTypes.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            <TouchableOpacity
              style={[styles.vtChip, !selectedVehicleType && styles.vtChipActive]}
              onPress={() => setSelectedVehicleType('')}
            >
              <Text
                style={[
                  styles.vtChipText,
                  !selectedVehicleType && styles.vtChipTextActive,
                ]}
              >
                All Vehicle Types
              </Text>
            </TouchableOpacity>
            {uniqueVehicleTypes.map((vt) => {
              const active = selectedVehicleType.toLowerCase() === vt.toLowerCase();
              return (
                <TouchableOpacity
                  key={vt}
                  style={[styles.vtChip, active && styles.vtChipActive]}
                  onPress={() => setSelectedVehicleType(vt)}
                >
                  <Text
                    style={[
                      styles.vtChipText,
                      active && styles.vtChipTextActive,
                    ]}
                  >
                    {vt}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={THEME.colors.purple600} />
          <Text style={styles.loadingText}>Loading available vehicles & packages...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Button
            title="Retry"
            onPress={() => {
              setLoading(true);
              loadEligiblePackages();
            }}
            variant="outline"
            style={{ marginTop: 12 }}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.listContent,
            {
              padding: pagePad,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
              alignItems: isLargeScreen ? 'center' : undefined,
            },
          ]}
          refreshControl={
            <RefreshControl
              tintColor={THEME.colors.purple600}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadEligiblePackages();
              }}
            />
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: '100%', maxWidth: maxContentWidth }}>
            {visiblePackages.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Ionicons name="car-outline" size={38} color="#A78BFA" />
                <Text style={styles.emptyTitle}>No Eligible Vehicles Found</Text>
                <Text style={styles.emptySub}>
                  {seatFilter > 0 || selectedVehicleType || searchQuery.trim()
                    ? 'No bookable vehicles match your current filters.'
                    : 'No verified fleet operators have active public vehicles available right now.'}
                </Text>
                {seatFilter > 0 || selectedVehicleType || searchQuery.trim() ? (
                  <Button
                    title="Reset Filters"
                    onPress={() => {
                      setSeatFilter(0);
                      setSelectedVehicleType('');
                      setSearchQuery('');
                    }}
                    style={{ marginTop: 12 }}
                  />
                ) : null}
              </Card>
            ) : (
              visiblePackages.map((pkg) => {
                const key = getPkgKey(pkg);
                const isSelected =
                  draft.selectedPackage?.packageDataId === pkg.packageDataId &&
                  draft.selectedPackage?.vehicleTypeId === pkg.vehicleTypeId &&
                  draft.selectedFleet?.tenantId === pkg.tenantId;
                const imgUri = resolveMediaUrl(pkg.vehicleImg);
                const isBusy = selectingKey === key;

                return (
                  <Card key={key} selected={isSelected} style={styles.pkgCard}>
                    {/* Small informational Fleet & Company labels */}
                    <View style={styles.badgesRow}>
                      <View style={styles.fleetPill}>
                        <Ionicons name="shield-checkmark-outline" size={11} color="#C4B5FD" />
                        <Text style={styles.fleetPillText} numberOfLines={1}>
                          {pkg.fleetName}
                        </Text>
                      </View>
                      {pkg.companyName ? (
                        <View style={styles.compPill}>
                          <Ionicons name="business-outline" size={11} color={THEME.colors.textSecondary} />
                          <Text style={styles.compPillText} numberOfLines={1}>
                            {pkg.companyName}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Compact Vehicle Visual + Seat Count */}
                    <View
                      style={[
                        styles.vehicleImageHeader,
                        isSmallPhone && { height: 78, marginBottom: 8 },
                      ]}
                    >
                      {imgUri ? (
                        <Image
                          source={{ uri: imgUri }}
                          style={styles.vehicleImage}
                          resizeMode="contain"
                        />
                      ) : (
                        <View style={styles.vehiclePlaceholder}>
                          <Ionicons name="car-sport" size={38} color="#A78BFA" />
                        </View>
                      )}
                      <View style={styles.seatBadge}>
                        <Ionicons name="people" size={11} color="#FFFFFF" />
                        <Text style={styles.seatBadgeText}>{pkg.seatCapacity} Seats</Text>
                      </View>
                    </View>

                    {/* Model, Vehicle Type, Package Name & Tariff Rate */}
                    <View style={styles.titleFareRow}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text
                          style={[styles.modelName, { fontSize: scaleFont(16, 15) }]}
                          numberOfLines={1}
                        >
                          {pkg.vehicleModelName || pkg.vehicleType}
                        </Text>
                        <Text style={styles.typeSub} numberOfLines={2}>
                          {pkg.vehicleType} • {pkg.packageName || pkg.packageType}
                        </Text>
                      </View>
                      <View style={styles.rateBox}>
                        <Text style={styles.rateAmount}>₹{pkg.amountPerKm}</Text>
                        <Text style={styles.rateUnit}>/ km</Text>
                      </View>
                    </View>

                    <View style={styles.metaStrip}>
                      <Text style={styles.metaPill}>{pkg.packageType}</Text>
                      {pkg.advanceBookingHours ? (
                        <Text style={styles.metaPill}>
                          {pkg.advanceBookingHours}h notice
                        </Text>
                      ) : null}
                    </View>

                    <Button
                      title={isBusy ? 'Loading Fleet Details...' : 'Select Vehicle & Package →'}
                      onPress={() => handleSelectPackageCard(pkg)}
                      isLoading={isBusy}
                      style={{ marginTop: 10 }}
                    />
                  </Card>
                );
              })
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  headerPad: {
    paddingTop: THEME.spacing.xs,
    backgroundColor: THEME.colors.background,
  },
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
  topTextWrap: { flex: 1, minWidth: 0 },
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
  filterSection: {
    paddingVertical: 10,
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
  filterTextActive: {
    color: '#FFFFFF',
  },
  vtChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.sm,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    backgroundColor: THEME.colors.background,
    marginRight: 8,
  },
  vtChipActive: {
    backgroundColor: THEME.colors.purpleSoft,
    borderColor: THEME.colors.purple600,
  },
  vtChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
  },
  vtChipTextActive: {
    color: '#DDD6FE',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  loadingText: {
    fontSize: THEME.fontSize.sm,
    color: THEME.colors.textSecondary,
  },
  errorText: {
    color: THEME.colors.danger,
    textAlign: 'center',
    fontSize: THEME.fontSize.sm,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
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
  pkgCard: {
    marginBottom: THEME.spacing.md,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  fleetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.borderRadius.pill,
  },
  fleetPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DDD6FE',
  },
  compPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.borderRadius.pill,
  },
  compPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.textSecondary,
  },
  vehicleImageHeader: {
    height: 90,
    backgroundColor: THEME.colors.surfaceAlt,
    borderRadius: THEME.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    position: 'relative',
  },
  vehicleImage: {
    width: '80%',
    height: '84%',
  },
  vehiclePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.primaryDark,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.borderRadius.pill,
  },
  seatBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  titleFareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modelName: {
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  typeSub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  rateBox: {
    alignItems: 'flex-end',
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.md,
  },
  rateAmount: {
    fontSize: 17,
    fontWeight: '800',
    color: '#DDD6FE',
  },
  rateUnit: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A78BFA',
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  metaPill: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    backgroundColor: THEME.colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.borderRadius.sm,
  },
});
