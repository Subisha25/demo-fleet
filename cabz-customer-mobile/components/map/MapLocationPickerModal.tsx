import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '@/constants/theme';
import { LocationPoint } from '@/types/booking';
import {
  DEFAULT_MAP_CENTER,
  fetchDrivingRoute,
  isValidCoordinate,
  LatLng,
  LocationSuggestion,
  requestAndGetCurrentLocation,
  reverseGeocodeCoords,
  roundCoord,
  searchAddressSuggestions,
} from '@/services/locationService';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';
import { InteractiveMapCanvas } from './InteractiveMapCanvas';
import { InteractiveMapHandle } from './InteractiveMapCanvas.types';

interface MapLocationPickerModalProps {
  visible: boolean;
  mode: 'pickup' | 'drop';
  initialPickup?: LocationPoint | null;
  initialDrop?: LocationPoint | null;
  onClose: () => void;
  onConfirm: (location: LocationPoint) => void;
}

export const MapLocationPickerModal: React.FC<MapLocationPickerModalProps> = ({
  visible,
  mode,
  initialPickup,
  initialDrop,
  onClose,
  onConfirm,
}) => {
  const insets = useSafeAreaInsets();
  const { isSmallPhone, isCompactHeight, scaleFont } = useResponsive();
  const mapRef = useRef<InteractiveMapHandle | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);

  const existingActivePoint = mode === 'pickup' ? initialPickup : initialDrop;
  const otherPoint = mode === 'pickup' ? initialDrop : initialPickup;

  const initialCoords: LatLng | null = useMemo(() => {
    if (isValidCoordinate(existingActivePoint?.latitude, existingActivePoint?.longitude)) {
      return {
        latitude: existingActivePoint!.latitude!,
        longitude: existingActivePoint!.longitude!,
      };
    }
    if (isValidCoordinate(otherPoint?.latitude, otherPoint?.longitude)) {
      return {
        latitude: otherPoint!.latitude!,
        longitude: otherPoint!.longitude!,
      };
    }
    return null;
  }, [existingActivePoint, otherPoint]);

  const [selectedCoords, setSelectedCoords] = useState<LatLng | null>(initialCoords);
  const [selectedAddress, setSelectedAddress] = useState<string>(
    existingActivePoint?.address || ''
  );
  const [currentGps, setCurrentGps] = useState<LatLng | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: number;
    durationMins: number | null;
    isRoadRoute: boolean;
  } | null>(null);

  const activePickupPin: LatLng | null = useMemo(() => {
    if (mode === 'pickup') return selectedCoords;
    return isValidCoordinate(initialPickup?.latitude, initialPickup?.longitude)
      ? { latitude: initialPickup!.latitude!, longitude: initialPickup!.longitude! }
      : null;
  }, [mode, selectedCoords, initialPickup]);

  const activeDropPin: LatLng | null = useMemo(() => {
    if (mode === 'drop') return selectedCoords;
    return isValidCoordinate(initialDrop?.latitude, initialDrop?.longitude)
      ? { latitude: initialDrop!.latitude!, longitude: initialDrop!.longitude! }
      : null;
  }, [mode, selectedCoords, initialDrop]);

  const performReverseGeocode = useCallback(async (coords: LatLng) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setReverseLoading(true);
    try {
      const res = await reverseGeocodeCoords(coords, controller.signal);
      if (controller.signal.aborted) return;
      setSelectedAddress(res.address);
      if (res.networkError && res.source === 'fallback') {
        setNoticeBanner(
          'Offline mode: coordinates pinned. You can refine the address text below if needed.'
        );
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setSelectedAddress(`Pinned (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`);
      }
    } finally {
      if (!controller.signal.aborted) {
        setReverseLoading(false);
      }
    }
  }, []);

  // Reset modal state whenever opened
  useEffect(() => {
    if (!visible) {
      reverseAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      routeAbortRef.current?.abort();
      return;
    }

    setSearchQuery('');
    setSuggestions([]);
    setSearchError(null);
    setNoticeBanner(null);

    if (isValidCoordinate(existingActivePoint?.latitude, existingActivePoint?.longitude)) {
      const coords = {
        latitude: existingActivePoint!.latitude!,
        longitude: existingActivePoint!.longitude!,
      };
      setSelectedCoords(coords);
      setSelectedAddress(existingActivePoint?.address || '');
      if (!existingActivePoint?.address) {
        performReverseGeocode(coords);
      }
    } else {
      setSelectedCoords(null);
      setSelectedAddress(existingActivePoint?.address || '');
      // Try passively centering on current GPS if pickup has no pin yet
      if (mode === 'pickup' && !isValidCoordinate(otherPoint?.latitude, otherPoint?.longitude)) {
        (async () => {
          setGpsLoading(true);
          const loc = await requestAndGetCurrentLocation();
          setGpsLoading(false);
          if (loc.ok && loc.coords) {
            setCurrentGps(loc.coords);
            mapRef.current?.recenterTo(loc.coords);
            // Only populate if user hasn't typed a manual address already
            if (!existingActivePoint?.address?.trim()) {
              setSelectedCoords(loc.coords);
              if (loc.lowAccuracy && loc.accuracyMeters) {
                setNoticeBanner(
                  `Approximate GPS accuracy (~${loc.accuracyMeters}m). Tap or drag pin to fine-tune.`
                );
              }
              performReverseGeocode(loc.coords);
            }
          } else if (loc.message) {
            setNoticeBanner(loc.message);
          }
        })();
      }
    }
  }, [visible]);

  // Fetch driving route preview whenever both pickup and drop pins have coordinates
  useEffect(() => {
    if (!visible) return;
    if (!activePickupPin || !activeDropPin) {
      setRouteCoords([]);
      setRouteSummary(null);
      return;
    }

    routeAbortRef.current?.abort();
    const controller = new AbortController();
    routeAbortRef.current = controller;

    (async () => {
      const route = await fetchDrivingRoute(activePickupPin, activeDropPin, controller.signal);
      if (controller.signal.aborted) return;
      setRouteCoords(route.coordinates);
      setRouteSummary({
        distanceKm: route.distanceKm,
        durationMins: route.durationMins,
        isRoadRoute: route.isRoadRoute,
      });
    })();

    return () => controller.abort();
  }, [visible, activePickupPin, activeDropPin]);

  // Debounced autocomplete search inside modal
  useEffect(() => {
    if (!visible) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      searchAbortRef.current?.abort();
      setSuggestions([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearching(true);
      setSearchError(null);
      try {
        const results = await searchAddressSuggestions(
          trimmed,
          currentGps || selectedCoords || DEFAULT_MAP_CENTER,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSuggestions(results);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setSuggestions([]);
          setSearchError(err?.message || 'Unable to search locations right now.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery, visible, currentGps, selectedCoords]);

  const handleMapSelect = useCallback(
    (coords: LatLng) => {
      const normalized = {
        latitude: roundCoord(coords.latitude),
        longitude: roundCoord(coords.longitude),
      };
      setNoticeBanner(null);
      setSuggestions([]);
      setSelectedCoords(normalized);
      performReverseGeocode(normalized);
    },
    [performReverseGeocode]
  );

  const handlePickSuggestion = (item: LocationSuggestion) => {
    const coords = { latitude: item.latitude, longitude: item.longitude };
    setSuggestions([]);
    setSearchQuery('');
    setSearchError(null);
    setNoticeBanner(null);
    setSelectedCoords(coords);
    setSelectedAddress(item.address);
    mapRef.current?.recenterTo(coords);
  };

  const handleRecenterGps = async () => {
    setGpsLoading(true);
    setNoticeBanner(null);
    const res = await requestAndGetCurrentLocation();
    setGpsLoading(false);

    if (!res.ok || !res.coords) {
      setNoticeBanner(
        res.message || 'Location permission denied or GPS disabled. Tap on map or search manually.'
      );
      return;
    }

    setCurrentGps(res.coords);
    mapRef.current?.recenterTo(res.coords);

    if (mode === 'pickup' || !selectedCoords) {
      setSelectedCoords(res.coords);
      if (res.lowAccuracy && res.accuracyMeters) {
        setNoticeBanner(
          `GPS accuracy ~${res.accuracyMeters}m. Drag the pin or tap the exact spot if needed.`
        );
      }
      performReverseGeocode(res.coords);
    }
  };

  const handleConfirm = () => {
    const cleanAddr = selectedAddress.trim();
    if (!cleanAddr && !selectedCoords) return;

    const finalAddress =
      cleanAddr ||
      (selectedCoords
        ? `Pinned (${selectedCoords.latitude.toFixed(4)}, ${selectedCoords.longitude.toFixed(4)})`
        : '');

    onConfirm({
      address: finalAddress,
      ...(selectedCoords
        ? {
            latitude: roundCoord(selectedCoords.latitude),
            longitude: roundCoord(selectedCoords.longitude),
          }
        : {}),
    });
  };

  const initialCameraCenter =
    initialCoords || currentGps || DEFAULT_MAP_CENTER;

  const isPickup = mode === 'pickup';
  const accentColor = isPickup ? THEME.colors.success : '#A78BFA';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={KEYBOARD_BEHAVIOR}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 8}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.iconBtn}
              accessibilityLabel="Close map picker"
            >
              <Ionicons name="close" size={20} color={THEME.colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.headerTitleWrap}>
              <Text style={[styles.headerTitle, { fontSize: scaleFont(15, 14) }]} numberOfLines={1}>
                {isPickup ? 'Select Pickup Location' : 'Select Drop Location'}
              </Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                Search address or tap / drag pin on map
              </Text>
            </View>
            <View
              style={[
                styles.modePill,
                {
                  borderColor: isPickup ? THEME.colors.successBorder : 'rgba(167, 139, 250, 0.45)',
                  backgroundColor: isPickup ? THEME.colors.successBg : THEME.colors.purpleSoft,
                },
              ]}
            >
              <Text style={[styles.modePillText, { color: accentColor }]}>
                {isPickup ? 'PICKUP' : 'DROP'}
              </Text>
            </View>
          </View>

          {/* Search Input */}
          <View style={styles.searchSection}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={16} color={THEME.colors.textMuted} />
              <TextInput
                style={[styles.searchInput, { fontSize: scaleFont(14, 13) }]}
                placeholder={
                  isPickup
                    ? 'Search pickup landmark, street, area...'
                    : 'Search destination address, airport, city...'
                }
                placeholderTextColor={THEME.colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
                returnKeyType="search"
              />
              {searching ? (
                <ActivityIndicator size="small" color="#A78BFA" />
              ) : searchQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery('');
                    setSuggestions([]);
                    setSearchError(null);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={18} color={THEME.colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>

            {searchError ? (
              <View style={styles.searchFeedback}>
                <Ionicons name="cloud-offline-outline" size={14} color={THEME.colors.warning} />
                <Text style={styles.searchErrText}>{searchError}</Text>
              </View>
            ) : null}

            {suggestions.length > 0 ? (
              <View style={[styles.suggestionsListWrap, { maxHeight: isCompactHeight ? 150 : 200 }]}>
                <FlatList
                  data={suggestions}
                  keyExtractor={(item) => item.id}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.suggestionRow}
                      onPress={() => handlePickSuggestion(item)}
                    >
                      <Ionicons
                        name="location-outline"
                        size={16}
                        color="#A78BFA"
                        style={{ marginTop: 2 }}
                      />
                      <View style={styles.suggestionTextWrap}>
                        <Text style={styles.suggestionTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.suggestionSub} numberOfLines={2}>
                          {item.subtitle}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                />
              </View>
            ) : searchQuery.trim().length >= 3 && !searching && !searchError ? (
              <View style={styles.searchFeedback}>
                <Text style={styles.noResultText}>
                  No exact match found. Try another keyword or tap directly on the map.
                </Text>
              </View>
            ) : null}
          </View>

          {/* Interactive Map Canvas */}
          <View style={styles.mapContainer}>
            <InteractiveMapCanvas
              ref={mapRef}
              mode={mode}
              center={initialCameraCenter}
              pickupPin={activePickupPin}
              dropPin={activeDropPin}
              currentLocation={currentGps}
              routeCoordinates={routeCoords}
              onSelectCoordinate={handleMapSelect}
              onMapError={(msg) => setNoticeBanner(msg)}
            />

            {/* Top Legend / Route Distance Pill */}
            <View style={styles.mapTopOverlay} pointerEvents="box-none">
              <View style={styles.hintBadge}>
                <Ionicons name="hand-left-outline" size={12} color="#DDD6FE" />
                <Text style={styles.hintText}>Tap map or drag pin</Text>
              </View>

              {routeSummary ? (
                <View style={styles.routeBadge}>
                  <Ionicons name="navigate-outline" size={12} color={THEME.colors.success} />
                  <Text style={styles.routeBadgeText}>
                    ~{routeSummary.distanceKm} km
                    {routeSummary.durationMins ? ` • ${routeSummary.durationMins} min` : ''}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Right Floating Map Controls */}
            <View style={styles.mapControls}>
              <TouchableOpacity
                style={styles.controlBtn}
                onPress={() => mapRef.current?.zoomIn()}
                accessibilityLabel="Zoom in"
              >
                <Ionicons name="add" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.controlBtn}
                onPress={() => mapRef.current?.zoomOut()}
                accessibilityLabel="Zoom out"
              >
                <Ionicons name="remove" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.controlBtn, styles.gpsControlBtn]}
                onPress={handleRecenterGps}
                accessibilityLabel="Recenter to current location"
                disabled={gpsLoading}
              >
                {gpsLoading ? (
                  <ActivityIndicator size="small" color="#38BDF8" />
                ) : (
                  <Ionicons name="locate" size={19} color="#38BDF8" />
                )}
              </TouchableOpacity>
              {activePickupPin && activeDropPin ? (
                <TouchableOpacity
                  style={styles.controlBtn}
                  onPress={() => mapRef.current?.fitBothPins()}
                  accessibilityLabel="Show pickup and drop route"
                >
                  <Ionicons name="git-compare-outline" size={18} color="#C4B5FD" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Warning / Permission / Network Notice */}
          {noticeBanner ? (
            <View style={styles.noticeBar}>
              <Ionicons name="information-circle" size={15} color={THEME.colors.warning} />
              <Text style={styles.noticeText}>{noticeBanner}</Text>
              <TouchableOpacity onPress={() => setNoticeBanner(null)}>
                <Ionicons name="close" size={15} color={THEME.colors.textMuted} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Bottom Address & Confirm Panel */}
          <View
            style={[
              styles.bottomSheet,
              {
                paddingBottom: Math.max(insets.bottom, isSmallPhone ? 10 : 14),
                paddingHorizontal: isSmallPhone ? 12 : 16,
              },
            ]}
          >
            <View style={styles.sheetTopRow}>
              <View style={styles.sheetTitleRow}>
                <Ionicons
                  name={isPickup ? 'radio-button-on' : 'location'}
                  size={15}
                  color={accentColor}
                />
                <Text style={styles.sheetLabel}>
                  {isPickup ? 'SELECTED PICKUP ADDRESS' : 'SELECTED DROP ADDRESS'}
                </Text>
              </View>
              {reverseLoading ? (
                <View style={styles.resolvingBadge}>
                  <ActivityIndicator size="small" color="#A78BFA" />
                  <Text style={styles.resolvingText}>Fetching address...</Text>
                </View>
              ) : selectedCoords ? (
                <Text style={styles.coordsBadge}>
                  {selectedCoords.latitude.toFixed(4)}, {selectedCoords.longitude.toFixed(4)}
                </Text>
              ) : null}
            </View>

            <TextInput
              style={styles.addressEditInput}
              placeholder={
                reverseLoading
                  ? 'Detecting street & area name...'
                  : isPickup
                  ? 'Tap map, use GPS, or type exact pickup landmark'
                  : 'Tap map, search destination, or type drop landmark'
              }
              placeholderTextColor={THEME.colors.textMuted}
              value={selectedAddress}
              onChangeText={setSelectedAddress}
              multiline
              numberOfLines={2}
            />

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                !selectedAddress.trim() && !selectedCoords && styles.confirmBtnDisabled,
              ]}
              onPress={handleConfirm}
              disabled={!selectedAddress.trim() && !selectedCoords}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              <Text style={styles.confirmBtnText}>
                {isPickup ? 'Confirm Pickup Location' : 'Confirm Drop Location'}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  headerSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 1,
  },
  modePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: THEME.borderRadius.pill,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  searchSection: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
    zIndex: 20,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    color: THEME.colors.textPrimary,
    paddingVertical: 7,
    outlineWidth: 0,
  } as any,
  searchFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 4,
  },
  searchErrText: {
    flex: 1,
    fontSize: 11,
    color: THEME.colors.warning,
    fontWeight: '600',
  },
  noResultText: {
    fontSize: 11,
    color: THEME.colors.textMuted,
  },
  suggestionsListWrap: {
    marginTop: 6,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: 10,
    overflow: 'hidden',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
  },
  suggestionTextWrap: { flex: 1, minWidth: 0 },
  suggestionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.colors.textPrimary,
  },
  suggestionSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 1,
  },
  mapContainer: {
    flex: 1,
    minHeight: 200,
    position: 'relative',
  },
  mapTopOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 60,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  hintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(17, 17, 27, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.45)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.pill,
  },
  hintText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DDD6FE',
  },
  routeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(17, 17, 27, 0.9)',
    borderWidth: 1,
    borderColor: THEME.colors.successBorder,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: THEME.borderRadius.pill,
  },
  routeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.colors.success,
  },
  mapControls: {
    position: 'absolute',
    right: 10,
    top: 10,
    gap: 8,
  },
  controlBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(28, 28, 43, 0.94)',
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  gpsControlBtn: {
    borderColor: 'rgba(56, 189, 248, 0.5)',
  },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: THEME.colors.warningBg,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.warningBorder,
  },
  noticeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.warning,
  },
  bottomSheet: {
    paddingTop: 10,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
    gap: 8,
  },
  sheetTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sheetLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.colors.textSecondary,
    letterSpacing: 0.5,
  },
  resolvingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  resolvingText: {
    fontSize: 10,
    color: '#A78BFA',
    fontWeight: '700',
  },
  coordsBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#C4B5FD',
    backgroundColor: THEME.colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: THEME.borderRadius.pill,
  },
  addressEditInput: {
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 48,
    maxHeight: 68,
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.textPrimary,
    textAlignVertical: 'top',
    outlineWidth: 0,
  } as any,
  confirmBtn: {
    minHeight: 46,
    borderRadius: THEME.borderRadius.md,
    backgroundColor: THEME.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  confirmBtnDisabled: {
    opacity: 0.45,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
