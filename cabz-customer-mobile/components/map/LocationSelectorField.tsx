import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '@/constants/theme';
import { LocationPoint } from '@/types/booking';
import {
  DEFAULT_MAP_CENTER,
  isValidCoordinate,
  LocationSuggestion,
  requestAndGetCurrentLocation,
  reverseGeocodeCoords,
  roundCoord,
  searchAddressSuggestions,
} from '@/services/locationService';
import { useResponsive } from '@/utils/responsive';

interface LocationSelectorFieldProps {
  mode: 'pickup' | 'drop';
  label: string;
  placeholder: string;
  value: LocationPoint;
  onChange: (next: LocationPoint) => void;
  onOpenMap: () => void;
  biasCoords?: { latitude: number; longitude: number } | null;
  error?: string;
}

export const LocationSelectorField: React.FC<LocationSelectorFieldProps> = ({
  mode,
  label,
  placeholder,
  value,
  onChange,
  onOpenMap,
  biasCoords,
  error,
}) => {
  const { inputHeight, isSmallPhone, scaleFont } = useResponsive();
  const isPickup = mode === 'pickup';
  const hasCoords = isValidCoordinate(value.latitude, value.longitude);

  const [focused, setFocused] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [gpsWarning, setGpsWarning] = useState(false);

  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  // Prevent re-fetching autocomplete right after tapping a suggestion or GPS auto-fill
  const suppressAutocompleteRef = useRef(false);

  useEffect(() => {
    if (suppressAutocompleteRef.current) {
      suppressAutocompleteRef.current = false;
      return;
    }

    const q = (value.address || '').trim();
    if (!focused || q.length < 3 || hasCoords) {
      searchAbortRef.current?.abort();
      setSuggestions([]);
      setSearching(false);
      setSearchErr(null);
      return;
    }

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearching(true);
      setSearchErr(null);
      try {
        const list = await searchAddressSuggestions(
          q,
          biasCoords || DEFAULT_MAP_CENTER,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSuggestions(list);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setSuggestions([]);
          setSearchErr(err?.message || 'Unable to search right now.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [value.address, focused, hasCoords, biasCoords]);

  const handleTextChange = (text: string) => {
    setGpsStatusMsg(null);
    setGpsWarning(false);
    // Manual typing clears stale coordinates until a suggestion or map pin is selected
    onChange({ address: text });
  };

  const handleSelectSuggestion = (item: LocationSuggestion) => {
    suppressAutocompleteRef.current = true;
    setSuggestions([]);
    setSearchErr(null);
    setFocused(false);
    onChange({
      address: item.address,
      latitude: item.latitude,
      longitude: item.longitude,
    });
  };

  const handleUseCurrentLocation = async () => {
    setDetectingGps(true);
    setGpsStatusMsg(null);
    setGpsWarning(false);
    setSuggestions([]);

    const res = await requestAndGetCurrentLocation();
    if (!res.ok || !res.coords) {
      setDetectingGps(false);
      setGpsWarning(true);
      setGpsStatusMsg(
        res.message ||
          'Location permission denied or GPS disabled. Search manually or pick on the map.'
      );
      return;
    }

    const coords = {
      latitude: roundCoord(res.coords.latitude),
      longitude: roundCoord(res.coords.longitude),
    };

    try {
      const geo = await reverseGeocodeCoords(coords);
      suppressAutocompleteRef.current = true;
      onChange({
        address: geo.address,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });

      if (res.lowAccuracy && res.accuracyMeters) {
        setGpsWarning(true);
        setGpsStatusMsg(
          `Detected location (~${res.accuracyMeters}m accuracy). Tap Pick on Map to refine if needed.`
        );
      } else if (geo.networkError && geo.source === 'fallback') {
        setGpsWarning(true);
        setGpsStatusMsg(
          'GPS coordinates captured offline. Edit the street label or verify on map.'
        );
      } else {
        setGpsWarning(false);
        setGpsStatusMsg(null);
      }
    } catch {
      suppressAutocompleteRef.current = true;
      onChange({
        address: `Pinned Location (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    } finally {
      setDetectingGps(false);
    }
  };

  return (
    <View style={[styles.container, isSmallPhone && styles.containerCompact]}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { fontSize: scaleFont(11, 10) }]} numberOfLines={1}>
          {label}
        </Text>
        {hasCoords ? (
          <View style={[styles.pinnedPill, isPickup ? styles.pinnedPickup : styles.pinnedDrop]}>
            <Ionicons
              name="checkmark-circle"
              size={11}
              color={isPickup ? THEME.colors.success : '#C4B5FD'}
            />
            <Text
              style={[
                styles.pinnedText,
                { color: isPickup ? THEME.colors.success : '#C4B5FD' },
              ]}
            >
              GPS {value.latitude!.toFixed(3)}, {value.longitude!.toFixed(3)}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.inputWrap,
          { minHeight: inputHeight },
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}
      >
        <Ionicons
          name={isPickup ? 'radio-button-on' : 'location'}
          size={15}
          color={isPickup ? THEME.colors.success : '#A78BFA'}
          style={styles.leadingIcon}
        />
        <TextInput
          style={[
            styles.input,
            {
              minHeight: inputHeight,
              fontSize: scaleFont(14, 13),
            },
          ]}
          placeholder={placeholder}
          placeholderTextColor={THEME.colors.textMuted}
          selectionColor={THEME.colors.purple600}
          value={value.address}
          onChangeText={handleTextChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          autoCorrect={false}
        />
        {searching ? (
          <ActivityIndicator size="small" color="#A78BFA" style={styles.trailingPad} />
        ) : value.address.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              setSuggestions([]);
              setSearchErr(null);
              onChange({ address: '' });
            }}
            style={styles.trailingPad}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={`Clear ${mode} address`}
          >
            <Ionicons name="close-circle" size={17} color={THEME.colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Action Buttons Row */}
      <View style={styles.actionsRow}>
        {isPickup ? (
          <TouchableOpacity
            style={styles.actionChip}
            onPress={handleUseCurrentLocation}
            disabled={detectingGps}
            activeOpacity={0.8}
          >
            {detectingGps ? (
              <ActivityIndicator size="small" color="#38BDF8" />
            ) : (
              <Ionicons name="locate" size={14} color="#38BDF8" />
            )}
            <Text style={styles.actionChipText} numberOfLines={1}>
              {detectingGps ? 'Detecting GPS...' : 'Use My Current Location'}
            </Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={[styles.actionChip, styles.mapChip]}
          onPress={onOpenMap}
          activeOpacity={0.8}
        >
          <Ionicons name="map-outline" size={14} color="#C4B5FD" />
          <Text style={[styles.actionChipText, { color: '#DDD6FE' }]} numberOfLines={1}>
            Pick on Map
          </Text>
        </TouchableOpacity>
      </View>

      {/* Inline Autocomplete Suggestions */}
      {suggestions.length > 0 ? (
        <View style={styles.dropdownBox}>
          {suggestions.slice(0, 4).map((item, idx) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.suggestionItem,
                idx === Math.min(suggestions.length, 4) - 1 && { borderBottomWidth: 0 },
              ]}
              onPress={() => handleSelectSuggestion(item)}
            >
              <Ionicons name="location-outline" size={15} color="#A78BFA" style={{ marginTop: 1 }} />
              <View style={styles.suggestionTextWrap}>
                <Text style={styles.suggestionTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.suggestionSub} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* Search / GPS notices */}
      {searchErr ? <Text style={styles.warnText}>{searchErr}</Text> : null}

      {gpsStatusMsg ? (
        <View style={[styles.gpsNotice, gpsWarning && styles.gpsNoticeWarn]}>
          <Ionicons
            name="information-circle-outline"
            size={14}
            color={gpsWarning ? THEME.colors.warning : THEME.colors.info}
          />
          <Text style={styles.gpsNoticeText}>{gpsStatusMsg}</Text>
        </View>
      ) : null}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  containerCompact: {
    marginBottom: 11,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 5,
  },
  label: {
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: THEME.borderRadius.pill,
    borderWidth: 1,
  },
  pinnedPickup: {
    backgroundColor: THEME.colors.successBg,
    borderColor: THEME.colors.successBorder,
  },
  pinnedDrop: {
    backgroundColor: THEME.colors.purpleSoft,
    borderColor: 'rgba(167, 139, 250, 0.45)',
  },
  pinnedText: {
    fontSize: 10,
    fontWeight: '700',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    backgroundColor: THEME.colors.surfaceAlt,
    overflow: 'hidden',
  },
  inputFocused: {
    borderColor: THEME.colors.purple600,
  },
  inputError: {
    borderColor: THEME.colors.danger,
    backgroundColor: THEME.colors.dangerBg,
  },
  leadingIcon: {
    paddingLeft: 11,
    paddingRight: 7,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: THEME.colors.textPrimary,
    paddingVertical: 8,
    paddingRight: 8,
    outlineWidth: 0,
  } as any,
  trailingPad: {
    paddingRight: 10,
    paddingLeft: 4,
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 7,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 34,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
  },
  mapChip: {
    borderColor: 'rgba(124, 58, 237, 0.45)',
    backgroundColor: THEME.colors.primaryLight,
  },
  actionChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E0F2FE',
  },
  dropdownBox: {
    marginTop: 6,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    overflow: 'hidden',
  },
  suggestionItem: {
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
    fontSize: 12,
    fontWeight: '700',
    color: THEME.colors.textPrimary,
  },
  suggestionSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 1,
  },
  warnText: {
    fontSize: 11,
    color: THEME.colors.warning,
    marginTop: 5,
    fontWeight: '600',
  },
  gpsNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.infoBg,
    borderWidth: 1,
    borderColor: THEME.colors.infoBorder,
  },
  gpsNoticeWarn: {
    backgroundColor: THEME.colors.warningBg,
    borderColor: THEME.colors.warningBorder,
  },
  gpsNoticeText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    color: THEME.colors.warning,
    fontWeight: '600',
  },
  errorText: {
    color: THEME.colors.danger,
    fontSize: THEME.fontSize.xs,
    marginTop: 4,
    fontWeight: '600',
  },
});
