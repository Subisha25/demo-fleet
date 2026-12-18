# CABZ Customer Mobile App – Map-Based Pickup & Drop Location Selection Report

## 1. Overview
Implemented interactive map-based pickup and drop location selection, current GPS location detection, debounced address autocomplete, reverse-geocoding, route preview, and backward-compatible coordinate persistence in `cabz-customer-mobile` and the public customer booking backend APIs—without redesigning the app, modifying the website frontend, or altering booking workflow/fare calculations.

---

## 2. Modified & Created Files

### Mobile App (`D:\demobooking\demo-bookings\cabz-customer-mobile`)
- [package.json](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/package.json) — Installed SDK 58 compatible packages via `npx expo install`: `expo-location` (`~58.0.24`), `react-native-maps` (`1.29.11`), and `react-native-webview` (`14.0.1`).
- [app.json](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app.json) — Configured `android.package` (`com.cabz.customermobile`), Android `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` permissions, iOS `NSLocationWhenInUseUsageDescription`, and `expo-location` config plugin.
- [app.config.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app.config.ts) — Dynamic Expo config reading optional `process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` into `android.config.googleMaps.apiKey` and `ios.config.googleMapsApiKey` without hardcoding any API keys.
- [.env.example](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/.env.example) & [.gitignore](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/.gitignore) — Added documented environment variable template (`EXPO_PUBLIC_MAP_PROVIDER`, optional `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`) and ignored `.env` files.
- [locationService.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/locationService.ts) — Foreground GPS permission & coordinate capture (with accuracy check & bounded timeout failsafe), Google/Nominatim/Photon/Expo reverse geocoding, debounced/abortable autocomplete search, OSRM/Haversine route preview, and separated location helpers (`pickup_address`, `pickup_latitude`, `pickup_longitude`, `drop_address`, `drop_latitude`, `drop_longitude`).
- [leafletMapHtml.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/leafletMapHtml.ts) — Dark CABZ-themed Leaflet OpenStreetMap (`tile.openstreetmap.org`) canvas with green `P` pickup pin, purple `D` drop pin, pulsing current GPS indicator, draggable active marker, route polyline, and offline tile fallback notice.
- [InteractiveMapCanvas.types.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/InteractiveMapCanvas.types.ts) & [InteractiveMapCanvas.d.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/InteractiveMapCanvas.d.ts) — Shared map interface and TypeScript declaration across native and web.
- [InteractiveMapCanvas.native.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/InteractiveMapCanvas.native.tsx) — Dual-provider native renderer: renders native `react-native-maps` (`PROVIDER_GOOGLE` + custom dark JSON map style) when `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` is configured in dev/standalone builds, and seamlessly renders Leaflet OSM inside `react-native-webview` when running zero-key or in Expo Go.
- [InteractiveMapCanvas.web.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/InteractiveMapCanvas.web.tsx) — Web/preview Leaflet renderer via `iframe` + `postMessage` bridge.
- [MapLocationPickerModal.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/MapLocationPickerModal.tsx) — Full-screen CABZ dark/purple map picker modal featuring debounced search autocomplete, interactive tap/drag pin selection, zoom `+`/`-`, GPS recenter button, fit-route button, route distance/ETA pill, editable selected address field, loading/error states, and `Confirm Pickup Location` / `Confirm Drop Location` CTA.
- [LocationSelectorField.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/map/LocationSelectorField.tsx) — Compact field component with `Use My Current Location` (pickup), `Pick on Map`, debounced inline autocomplete dropdown, coordinate badge, and non-blocking permission/offline banners.
- [booking-details.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/booking-details.tsx) — Integrated `LocationSelectorField` + `MapLocationPickerModal` for Pickup & Drop, immediate persistence to `BookingContext` across booking steps, and optional `Map Route Preview` distance chip (without altering manual distance or fare math).
- [publicBookingService.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/publicBookingService.ts) & [confirm.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/confirm.tsx) — Passed optional `pickupLatitude`, `pickupLongitude`, `dropLatitude`, `dropLongitude` in `createBooking` alongside exact `pickupPoint` & `dropPoint`, displaying pinned GPS hint under pickup/drop on review screen.

### Backend (`D:\demobooking\demo-bookings\backend`)
- [publicBookingServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts) — Extended `createPublicBooking` backward-compatibly: parses and bounds-validates optional `pickupLatitude` / `pickupLongitude` / `dropLatitude` / `dropLongitude` (and snake-case aliases), persists to existing `demodb.booking` columns (`pickupLatitude`, `pickupLongitude`, `dropLatitude`, `dropLongitude`), and returns them in `201` responses while leaving coordinate-free website requests untouched (`null`).
- [customerPublicServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/customerPublicServices.ts) — Added additive `pickup` and `dropoff` coordinate objects to `getCustomerRides` and `getCustomerRideDetails` (matching existing `trackCustomerRide`).

*(Preserved untouched: `frontend/` website, customer OTP login, company login/forgot password, `company/book.tsx`, `BookingContext` fare calculation formula, and unrelated fleet/tax logic.)*

---

## 3. Map Library, Provider & API Configuration Requirements

- **Expo SDK & Packages**: Expo `~58.1.0` (`react-native 0.88.1`), `expo-location ~58.0.24`, `react-native-maps 1.29.11`, `react-native-webview 14.0.1`.
- **Zero-Key Default Provider (`EXPO_PUBLIC_MAP_PROVIDER=auto` without key)**:
  - Interactive map tiles: OpenStreetMap (`tile.openstreetmap.org`) with dark CABZ CSS styling via Leaflet (`react-native-webview` on Android/iOS, `iframe` on Web).
  - Address autocomplete & reverse geocoding: Photon (`photon.komoot.io`) + OpenStreetMap Nominatim (`nominatim.openstreetmap.org`) + native `expo-location.reverseGeocodeAsync` fallback.
  - Route preview: OSRM (`router.project-osrm.org`) with Haversine fallback.
- **Optional Google Maps Provider (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`)**:
  - Supply `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env.local` (or EAS Secrets) with Google Maps SDK for Android/iOS + Geocoding API enabled and restricted to Android package `com.cabz.customermobile` & SHA-1.
  - When set, `app.config.ts` injects the Android/iOS native key at build time, `InteractiveMapCanvas.native.tsx` switches to native `react-native-maps` (`PROVIDER_GOOGLE`), and `locationService.ts` prioritizes Google Geocoding.
- **Expo Go vs Development/Standalone Build**:
  - `expo-location` and `react-native-webview` (Leaflet OSM mode) run in **both** Expo Go and Android development/standalone builds (`eas build` / `npx expo run:android`).
  - Native `react-native-maps` (`PROVIDER_GOOGLE`) with custom `AndroidManifest.xml` Google Maps API key injection (`app.config.ts`) requires an **Android Development Build or Standalone APK/AAB** rather than Expo Go.

---

## 4. Android Permissions & Location Data Format

- **AndroidManifest Permissions (`app.json`)**:
  - `ACCESS_COARSE_LOCATION`
  - `ACCESS_FINE_LOCATION`
- **Separated Location Data Model**:
  - UI & `locationService.ts` helper `toSeparatedLocationFields`:
    - Pickup: `pickup_address` (`string`), `pickup_latitude` (`number | null`), `pickup_longitude` (`number | null`)
    - Drop: `drop_address` (`string`), `drop_latitude` (`number | null`), `drop_longitude` (`number | null`)
  - Booking API compatibility payload (`toBookingApiLocationPayload`):
    - Required existing strings: `pickupPoint`, `dropPoint`
    - Optional numeric coordinate fields: `pickupLatitude`, `pickupLongitude`, `dropLatitude`, `dropLongitude` (persisted in existing `demodb.booking` columns).

---

## 5. Verification & Test Results

| Check | Outcome | Notes |
|---|---|---|
| TypeScript (`backend` & `cabz-customer-mobile`) | **Passed (`0`)** | Both `npx tsc --noEmit` runs exited `0`. |
| Android Hermes + Web Bundle Export | **Passed (`0`)** | `npx expo export --platform android --platform web`: 1,460 Android modules (`entry-*.hbc`, `3.7MB`) and 26 Web chunks bundled cleanly. |
| Live Geocoding / Autocomplete / Route (`verify_location_services.mjs`) | **Passed (`0`)** | Photon search returned 5 results (`[12.9934, 80.1726]`); Nominatim reverse-geocoded `(13.0418, 80.2341)`; OSRM returned `14.9 km`, 24-point route polyline. |
| Backend API & DB Coordinate Persistence (`verify_map_booking_api.ts`) | **Passed (`0`)** | Verified website-compat booking (no coords -> `null`, `confirmStatus=0`) and mobile map booking (`13.041812, 80.234109` -> `12.994125, 80.170892`) persisted in `demodb.booking`, returned via `/rides`, `/rides/:code`, `/rides/:code/track`; ephemeral records cleaned up. |
| Headless E2E Mobile UI (`verify_mobile_map_ui.ts`) | **Passed (`0`)** | Executed at Itel P40 (`360x720`) and Medium Android (`412x915`): verified mocked current GPS pickup + reverse geocode, drop autocomplete + OSRM route preview (`~19.9 km • 26 min`), map modal pin tap/confirm + dark OSM street map, denied/disabled GPS non-blocking banner, offline network error notice, Back/Forward state & coordinate preservation, zero horizontal overflow, and end-to-end DB booking `#202612090010` persistence. |

---

## 6. Known Limitations & Recommendations

1. **Android Physical Hardware / APK Runtime**: All automated runtime E2E UI & geolocation tests executed in Chromium (`360x720` Itel P40 and `412x915`) alongside Android Hermes bytecode compilation (`1,460` modules). No Android emulator/device was attached during this run (`adb devices` empty), so testing native `expo-location` OS prompt and `react-native-maps` (`PROVIDER_GOOGLE`) requires booting an Android dev/standalone build.
2. **Public OSM/Nominatim/OSRM Rate Limits**: Default zero-key services (OpenStreetMap tiles, Nominatim, Photon, OSRM) enforce fair-use limits. For high-volume production traffic, configure a restricted `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` or dedicated tile/geocoding proxy.
