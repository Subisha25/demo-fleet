import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { LocationPoint } from '@/types/booking';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface LocationSuggestion {
  id: string;
  title: string;
  subtitle: string;
  address: string;
  latitude: number;
  longitude: number;
  source: 'google' | 'photon' | 'nominatim';
}

export interface CurrentLocationResult {
  ok: boolean;
  coords?: LatLng;
  accuracyMeters?: number | null;
  lowAccuracy?: boolean;
  reason?: 'permission_denied' | 'services_disabled' | 'unavailable';
  canAskAgain?: boolean;
  message?: string;
}

export interface ReverseGeocodeResult {
  address: string;
  shortLabel: string;
  source: 'google' | 'nominatim' | 'expo' | 'fallback';
  networkError?: boolean;
}

export interface RoutePreviewResult {
  coordinates: LatLng[];
  distanceKm: number;
  durationMins: number | null;
  isRoadRoute: boolean;
}

export const DEFAULT_MAP_CENTER: LatLng = {
  latitude: 13.0827,
  longitude: 80.2707,
};

export function getMapProviderConfig() {
  const googleMapsApiKey = (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
  const preferred = (process.env.EXPO_PUBLIC_MAP_PROVIDER || 'auto').trim().toLowerCase();
  const useNativeGoogleMaps =
    Platform.OS !== 'web' && Boolean(googleMapsApiKey) && preferred !== 'osm';

  return {
    googleMapsApiKey,
    preferred,
    useNativeGoogleMaps,
  };
}

export function isValidCoordinate(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function roundCoord(val: number): number {
  return Math.round(val * 1_000_000) / 1_000_000;
}

export function computeHaversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 10) / 10;
}

export function toSeparatedLocationFields(pickup: LocationPoint, dropoff: LocationPoint) {
  const hasPickupCoords = isValidCoordinate(pickup.latitude, pickup.longitude);
  const hasDropCoords = isValidCoordinate(dropoff.latitude, dropoff.longitude);

  return {
    pickup_address: (pickup.address || '').trim(),
    pickup_latitude: hasPickupCoords ? roundCoord(pickup.latitude!) : null,
    pickup_longitude: hasPickupCoords ? roundCoord(pickup.longitude!) : null,
    drop_address: (dropoff.address || '').trim(),
    drop_latitude: hasDropCoords ? roundCoord(dropoff.latitude!) : null,
    drop_longitude: hasDropCoords ? roundCoord(dropoff.longitude!) : null,
  };
}

export function toBookingApiLocationPayload(pickup: LocationPoint, dropoff: LocationPoint) {
  const sep = toSeparatedLocationFields(pickup, dropoff);
  return {
    pickupPoint: sep.pickup_address,
    dropPoint: sep.drop_address,
    ...(sep.pickup_latitude !== null && sep.pickup_longitude !== null
      ? {
          pickupLatitude: sep.pickup_latitude,
          pickupLongitude: sep.pickup_longitude,
        }
      : {}),
    ...(sep.drop_latitude !== null && sep.drop_longitude !== null
      ? {
          dropLatitude: sep.drop_latitude,
          dropLongitude: sep.drop_longitude,
        }
      : {}),
  };
}

const reverseGeocodeCache = new Map<string, ReverseGeocodeResult>();

function formatDistinctParts(parts: Array<string | null | undefined>, maxParts = 4): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxParts) break;
  }
  return out.join(', ');
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort);
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function requestAndGetCurrentLocation(): Promise<CurrentLocationResult> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Browser GPS is unavailable. Search for an address or tap the map to select your pickup.',
      };
    }

    try {
      if (navigator.permissions?.query) {
        const permStatus = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        if (permStatus.state === 'denied') {
          return {
            ok: false,
            reason: 'permission_denied',
            message:
              'Location permission was denied. You can search manually or tap a pin on the map to continue booking.',
          };
        }
      }
    } catch {
      // Ignore Permissions API incompatibility
    }

    return new Promise((resolve) => {
      let settled = false;
      const done = (result: CurrentLocationResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(failsafe);
        resolve(result);
      };

      const failsafe = setTimeout(() => {
        done({
          ok: false,
          reason: 'services_disabled',
          message:
            'GPS signal timed out. Enable device location or pick your location manually on the map.',
        });
      }, 8500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const acc = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null;
          done({
            ok: true,
            coords: {
              latitude: roundCoord(pos.coords.latitude),
              longitude: roundCoord(pos.coords.longitude),
            },
            accuracyMeters: acc,
            lowAccuracy: acc !== null && acc > 150,
          });
        },
        (err) => {
          const denied = err?.code === 1;
          done({
            ok: false,
            reason: denied ? 'permission_denied' : 'services_disabled',
            message: denied
              ? 'Location permission was denied. You can search manually or tap a pin on the map to continue booking.'
              : 'GPS signal is unavailable. Enable device location or pick your location manually on the map.',
          });
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  }

  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        reason: 'services_disabled',
        message: 'Device GPS / Location Services appear turned off. Enable GPS or search/pick your point on the map.',
      };
    }

    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== Location.PermissionStatus.GRANTED) {
      return {
        ok: false,
        reason: 'permission_denied',
        canAskAgain: perm.canAskAgain,
        message: perm.canAskAgain
          ? 'Location access is needed to auto-detect pickup. You can still search an address or choose a pin on the map.'
          : 'Location permission is disabled in Android settings. Use search or tap on the map to set your pickup point.',
      };
    }

    // Attempt accurate reading with a bounded timeout, falling back to last known position
    let position: Location.LocationObject | null = null;
    try {
      position = await Promise.race<Location.LocationObject | null>([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<null>((res) => setTimeout(() => res(null), 9000)),
      ]);
    } catch {
      position = null;
    }

    if (!position) {
      position = await Location.getLastKnownPositionAsync({ maxAge: 180000 });
    }

    if (!position?.coords || !isValidCoordinate(position.coords.latitude, position.coords.longitude)) {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Could not lock GPS coordinates right now. Please search or select your pickup pin on the map.',
      };
    }

    const accuracy = typeof position.coords.accuracy === 'number' ? Math.round(position.coords.accuracy) : null;
    return {
      ok: true,
      coords: {
        latitude: roundCoord(position.coords.latitude),
        longitude: roundCoord(position.coords.longitude),
      },
      accuracyMeters: accuracy,
      lowAccuracy: accuracy !== null && accuracy > 150,
    };
  } catch {
    return {
      ok: false,
      reason: 'unavailable',
      message: 'Unable to access device GPS. Search manually or drop a pin on the map.',
    };
  }
}

export async function reverseGeocodeCoords(
  coords: LatLng,
  externalSignal?: AbortSignal
): Promise<ReverseGeocodeResult> {
  const lat = roundCoord(coords.latitude);
  const lng = roundCoord(coords.longitude);
  const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached) return cached;

  const { googleMapsApiKey } = getMapProviderConfig();
  let hadNetworkFailure = false;

  // 1. Optional Google Geocoding API when API key is configured
  if (googleMapsApiKey) {
    const { signal, cleanup } = combineSignals(6000, externalSignal);
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
        googleMapsApiKey
      )}`;
      const resp = await fetch(url, { signal });
      if (resp.ok) {
        const json = await resp.json();
        const first = Array.isArray(json?.results) ? json.results[0] : null;
        if (first?.formatted_address) {
          const result: ReverseGeocodeResult = {
            address: String(first.formatted_address),
            shortLabel: String(first.formatted_address).split(',').slice(0, 2).join(',').trim(),
            source: 'google',
          };
          reverseGeocodeCache.set(cacheKey, result);
          return result;
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      hadNetworkFailure = true;
    } finally {
      cleanup();
    }
  }

  // 2. OpenStreetMap Nominatim reverse geocoding (with Photon fallback if rate-limited)
  {
    const { signal, cleanup } = combineSignals(6500, externalSignal);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`;
      const resp = await fetch(url, {
        signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en',
        },
      });
      if (resp.ok) {
        const data = await resp.json();
        const a = data?.address || {};
        const compact = formatDistinctParts(
          [
            data?.name || a.amenity || a.building || a.road || a.pedestrian,
            a.neighbourhood || a.suburb || a.city_district || a.town || a.village,
            a.city || a.state_district || a.county,
            a.state,
            a.postcode,
          ],
          4
        );
        const fullAddress = compact || String(data?.display_name || '').trim();
        if (fullAddress) {
          const result: ReverseGeocodeResult = {
            address: fullAddress,
            shortLabel: compact ? compact.split(',').slice(0, 2).join(',').trim() : fullAddress,
            source: 'nominatim',
          };
          reverseGeocodeCache.set(cacheKey, result);
          return result;
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      hadNetworkFailure = true;
    } finally {
      cleanup();
    }
  }

  // 2b. Photon (Komoot OpenStreetMap) reverse geocoding fallback
  {
    const { signal, cleanup } = combineSignals(6000, externalSignal);
    try {
      const url = `https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&lang=en`;
      const resp = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (resp.ok) {
        const json = await resp.json();
        const p = json?.features?.[0]?.properties;
        if (p) {
          const compact = formatDistinctParts(
            [p.name || p.street, p.district || p.suburb, p.city || p.county, p.state, p.postcode],
            4
          );
          if (compact) {
            const result: ReverseGeocodeResult = {
              address: compact,
              shortLabel: compact.split(',').slice(0, 2).join(',').trim(),
              source: 'nominatim',
            };
            reverseGeocodeCache.set(cacheKey, result);
            return result;
          }
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      hadNetworkFailure = true;
    } finally {
      cleanup();
    }
  }

  // 3. Native expo-location reverseGeocodeAsync fallback on Android/iOS
  if (Platform.OS !== 'web') {
    try {
      const nativeResults = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      const first = nativeResults?.[0];
      if (first) {
        const addr = formatDistinctParts(
          [
            first.name || first.street,
            first.district || first.subregion,
            first.city,
            first.region,
            first.postalCode,
          ],
          4
        );
        if (addr) {
          const result: ReverseGeocodeResult = {
            address: addr,
            shortLabel: addr.split(',').slice(0, 2).join(',').trim(),
            source: 'expo',
          };
          reverseGeocodeCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      hadNetworkFailure = true;
    }
  }

  return {
    address: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    shortLabel: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    source: 'fallback',
    networkError: hadNetworkFailure,
  };
}

export async function searchAddressSuggestions(
  query: string,
  bias?: LatLng | null,
  externalSignal?: AbortSignal
): Promise<LocationSuggestion[]> {
  const clean = query.trim();
  if (clean.length < 3) return [];

  const { googleMapsApiKey } = getMapProviderConfig();

  // 1. Optional Google Geocoding search if API key exists (returns coordinates immediately)
  if (googleMapsApiKey) {
    const { signal, cleanup } = combineSignals(7000, externalSignal);
    try {
      const boundsParam = bias && isValidCoordinate(bias.latitude, bias.longitude)
        ? `&bounds=${bias.latitude - 0.5},${bias.longitude - 0.5}|${bias.latitude + 0.5},${bias.longitude + 0.5}`
        : '';
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        clean
      )}${boundsParam}&key=${encodeURIComponent(googleMapsApiKey)}`;
      const resp = await fetch(url, { signal });
      if (resp.ok) {
        const json = await resp.json();
        const results = Array.isArray(json?.results) ? json.results : [];
        if (results.length > 0) {
          return results.slice(0, 6).map((item: any, idx: number) => {
            const addr = String(item.formatted_address || clean);
            const parts = addr.split(',');
            return {
              id: String(item.place_id || `g_${idx}`),
              title: parts[0]?.trim() || addr,
              subtitle: parts.slice(1).join(',').trim() || addr,
              address: addr,
              latitude: roundCoord(Number(item.geometry?.location?.lat || 0)),
              longitude: roundCoord(Number(item.geometry?.location?.lng || 0)),
              source: 'google' as const,
            };
          }).filter((s: LocationSuggestion) => isValidCoordinate(s.latitude, s.longitude));
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
    } finally {
      cleanup();
    }
  }

  // 2. Photon (Komoot OpenStreetMap autocomplete)
  let networkFailed = false;
  {
    const { signal, cleanup } = combineSignals(6500, externalSignal);
    try {
      const biasQs =
        bias && isValidCoordinate(bias.latitude, bias.longitude)
          ? `&lat=${bias.latitude}&lon=${bias.longitude}`
          : '';
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=6&lang=en${biasQs}`;
      const resp = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const json = await resp.json();
        const features = Array.isArray(json?.features) ? json.features : [];
        const mapped: LocationSuggestion[] = features
          .map((feat: any, idx: number) => {
            const coords = feat?.geometry?.coordinates;
            const p = feat?.properties || {};
            const lon = Number(coords?.[0]);
            const lat = Number(coords?.[1]);
            if (!isValidCoordinate(lat, lon)) return null;

            const title =
              p.name ||
              p.street ||
              p.district ||
              p.city ||
              clean;
            const subtitle = formatDistinctParts(
              [p.street && p.street !== title ? p.street : null, p.district, p.city || p.county, p.state, p.country],
              4
            );
            const fullAddress = formatDistinctParts([title, subtitle], 5) || title;
            return {
              id: `ph_${p.osm_id || idx}_${lat.toFixed(4)}`,
              title: String(title),
              subtitle: subtitle || fullAddress,
              address: fullAddress,
              latitude: roundCoord(lat),
              longitude: roundCoord(lon),
              source: 'photon' as const,
            };
          })
          .filter(Boolean) as LocationSuggestion[];

        if (mapped.length > 0) {
          return deduplicateSuggestions(mapped);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      networkFailed = true;
    } finally {
      cleanup();
    }
  }

  // 3. OpenStreetMap Nominatim search fallback
  {
    const { signal, cleanup } = combineSignals(7000, externalSignal);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        clean
      )}&limit=6&addressdetails=1`;
      const resp = await fetch(url, {
        signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en',
        },
      });
      if (resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list)) {
          const mapped: LocationSuggestion[] = list
            .map((item: any, idx: number) => {
              const lat = Number(item.lat);
              const lon = Number(item.lon);
              if (!isValidCoordinate(lat, lon)) return null;
              const a = item.address || {};
              const display = String(item.display_name || '');
              const title = item.name || a.road || display.split(',')[0] || clean;
              const subtitle =
                formatDistinctParts(
                  [a.suburb || a.neighbourhood, a.city || a.town || a.state_district, a.state],
                  3
                ) || display.split(',').slice(1, 4).join(',').trim();
              const full = formatDistinctParts([title, subtitle], 4) || display;
              return {
                id: `nom_${item.place_id || idx}`,
                title: String(title),
                subtitle: subtitle || full,
                address: full,
                latitude: roundCoord(lat),
                longitude: roundCoord(lon),
                source: 'nominatim' as const,
              };
            })
            .filter(Boolean) as LocationSuggestion[];

          return deduplicateSuggestions(mapped);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      if (networkFailed) {
        throw new Error('Unable to reach map search. Check your internet connection or drop a pin directly on the map.');
      }
    } finally {
      cleanup();
    }
  }

  if (networkFailed) {
    throw new Error('Address search is temporarily unavailable offline. You can still enter an address or pin a point on the map.');
  }
  return [];
}

function deduplicateSuggestions(list: LocationSuggestion[]): LocationSuggestion[] {
  const seen = new Set<string>();
  const unique: LocationSuggestion[] = [];
  for (const item of list) {
    const key = `${item.address.toLowerCase()}|${item.latitude.toFixed(3)},${item.longitude.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export async function fetchDrivingRoute(
  pickup: LatLng,
  drop: LatLng,
  externalSignal?: AbortSignal
): Promise<RoutePreviewResult> {
  const straightKm = computeHaversineKm(pickup, drop);
  const { signal, cleanup } = combineSignals(4500, externalSignal);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup.longitude},${pickup.latitude};${drop.longitude},${drop.latitude}?overview=simplified&geometries=geojson`;
    const resp = await fetch(url, { signal });
    if (resp.ok) {
      const json = await resp.json();
      const route = Array.isArray(json?.routes) ? json.routes[0] : null;
      const coords = route?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        return {
          coordinates: coords.map((pt: [number, number]) => ({
            latitude: pt[1],
            longitude: pt[0],
          })),
          distanceKm: Math.round((Number(route.distance || 0) / 1000) * 10) / 10 || straightKm,
          durationMins: route.duration ? Math.max(1, Math.round(Number(route.duration) / 60)) : null,
          isRoadRoute: true,
        };
      }
    }
  } catch {
    // Graceful straight-line fallback
  } finally {
    cleanup();
  }

  return {
    coordinates: [pickup, drop],
    distanceKm: straightKm,
    durationMins: null,
    isRoadRoute: false,
  };
}
