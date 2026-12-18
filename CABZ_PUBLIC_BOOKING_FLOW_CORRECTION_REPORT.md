# CABZ Mobile – Public Booking Flow Correction & Unwanted Fields Removal Report

## 1. Root Cause Analysis

### A. Root Cause of the Separate Fleet Selection Step
- Previously, [app/public/book.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/book.tsx) implemented `SelectFleetScreen` (`Select Fleet / Company`), forcing customers through a 4-step sequence (`OTP Login → Home/Profile → Select Fleet / Company → Vehicle → Details → Confirm`).
- Both `"Book a Cab"` CTA buttons ([index.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/index.tsx), [profile.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/profile.tsx)) and the `"Book Cab"` bottom tab ([_layout.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/_layout.tsx)) navigated directly to `/public/book`, inserting the unwanted fleet selection step before vehicle & package selection.

### B. Actual Source of the Unwanted `CABZ Primary` Card & Trial-Expired Exposure Risk
- Inspection of `demodb.tenants` confirmed 3 non-deleted tenant rows:
  1. `Apex Travels` (`f1cb3ab4-928e-49d2-aa8e-770b752e4fcb`, `status='ACTIVE'`, `slug='apex-travels'`) — Eligible registered fleet with active company `BlueSky Mobility Services` and active public booking package `Swift Dzire`.
  2. `CABZ Primary` (`e7b8a1c0-0000-0000-0000-000000000001`, `slug=null`, `status='ACTIVE'`) — Internal platform `ROOT_TENANT_ID` default record, containing zero active companies and zero public booking packages.
  3. `zoho` (`e07b2512-6cda-4d2b-851e-b72c59868a05`, `status='SUSPENDED'`, `trialEndsAt='2026-12-04T04:19:22.000Z'`) — Expired trial fleet.
- In [publicBookingServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts), `getPublicFleets()` queried all `Tenant` rows with `status IN ['ACTIVE', 'TRIALING']` and `isDeleted: false` **without** excluding `ROOT_TENANT_ID`, without verifying subscription/trial entitlement via `evaluateTenantSubscriptionLock`, and without requiring an active company & bookable public package. Meanwhile, `app/public/book.tsx` displayed all returned rows (rendering `CABZ Primary` with `"Standard Operator Directory"`).
- `getPublicPackages()` also lacked explicit `ROOT_TENANT_ID` exclusion and live `evaluateTenantSubscriptionLock` enforcement for tenants whose `status` remained `'TRIALING'` past `trialEndsAt`.

---

## 2. Files Changed

### Backend (`D:\demobooking\demo-bookings\backend`)
- [publicBookingServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts)
  - Added `isTenantPublicBookingEligible(tenant)` helper excluding `ROOT_TENANT_ID` (`CABZ Primary`), deleted/inactive tenants, and subscription/trial-locked tenants (`evaluateTenantSubscriptionLock(tenant.tenantId)`).
  - Applied `isTenantPublicBookingEligible` consistently across `getPublicPackages`, `getPublicFleets`, `getPublicFleetCompanies`, `getPublicFleetVehicles`, and `createPublicBooking`.
  - Filtered out soft-deleted or unavailable `Vehicle`, `VehicleType`, and `VehicleMaster` entries in `getPublicPackages` so unavailable vehicles/packages never appear.
  - Updated `getPublicFleets` so only eligible fleets having both an active company and at least one active public package appear.
  - Added authoritative server-side cross-checks in `createPublicBooking` rejecting client-supplied `companyId` or `fleetSlug` values that conflict with the DB package's true company/tenant.

### Mobile App (`D:\demobooking\demo-bookings\cabz-customer-mobile`)
- [VehiclePackageSelectorScreen.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/booking/VehiclePackageSelectorScreen.tsx) — Unified Vehicle & Package selection component displaying small informational **Fleet Name** (`Apex Travels`) and **Company Name** (`BlueSky Mobility Services`) labels on every vehicle/package card, vehicle model/type, package name/type, seat count, and tariff rate (`₹50 / km`), with search, seat filters, and vehicle type pills (zero manual distance field). Selecting a card verifies scope against `GET /api/public/booking/packages?slug=...`, derives `selectedFleet` and `selectedCompany`, and navigates straight to Booking Details.
- [app/public-flow/select-vehicle.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/select-vehicle.tsx) — Entry target for `"Book a Cab"` CTAs across Home, Profile, My Bookings, and Track (`OTP Login → Home → Book a Cab → Vehicle Selection → Details → Confirm`), rendering `VehiclePackageSelectorScreen showBackButton`.
- [app/public/_layout.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/_layout.tsx) — Added `tabPress` interceptor on the `"Book Cab"` bottom navigation tab calling `resetDraft()` and `router.push('/public-flow/select-vehicle')` directly so tapping `"Book Cab"` from the bottom bar opens the Vehicle & Package Selection route immediately without visiting `/public/book`.
- [app/public/book.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/book.tsx) — Replaced the legacy Fleet Selection screen with `VehiclePackageSelectorScreen` so zero fleet selection UI exists even if `/public/book` is accessed via deep link.
- [context/BookingContext.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/context/BookingContext.tsx) — Updated `selectPackage` so selecting a vehicle/package automatically derives and preserves `selectedFleet` and `selectedCompany` across remaining booking steps.
- [app/public/index.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/index.tsx), [app/public/profile.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/profile.tsx), [app/public/my-bookings.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public/my-bookings.tsx), [app/public-flow/track.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/track.tsx) — Routed all `"Book a Cab"` / `"Book Another Cab"` actions directly to `/public-flow/select-vehicle` and removed `'CABZ Fleet'` fallback strings and `"choose verified CABZ fleets"` wording.
- [app/public-flow/booking-details.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/booking-details.tsx) — Removed `Est. Distance (km)` manual input and `Luggage / Special Requests (Optional)` input, updated `StepIndicator` to `['Vehicle', 'Details', 'Confirm']` (`currentStep={2}`), and preserved automatic internal OSRM/Haversine map distance calculation (`distanceKm`, `estimatedFare`) when pickup & drop coordinates are present.
- [app/public-flow/confirm.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/confirm.tsx) — Updated `StepIndicator` to `['Vehicle', 'Details', 'Confirm']` (`currentStep={3}`) and fallback button route to `/public-flow/select-vehicle`.

*(Untouched: `frontend/` website, company login/booking `app/company/book.tsx`, forgot password, OTP auth, customer profile, my bookings, map pickup/drop selection, GPS/reverse-geocoding, database records—`CABZ Primary` & `zoho` rows remain intact in `demodb`.)*

---

## 3. Fields Removed from Public Booking UI & Fleet Association Logic

- **Removed from Public Booking Details UI (`booking-details.tsx`)**:
  1. Manual `Est. Distance (km)` input (`distanceStr` state & `"Use Distance"` chip). Replaced internally with non-interactive automatic OSRM driving route / Haversine fallback calculation from map/GPS coordinates.
  2. `Luggage / Special Requests (Optional)` input (`notes` state).
- **Removed from Vehicle Selection UI**:
  - Manual `Est. Trip Distance (Optional Fare Preview)` box.
- **Fleet & Company Association Logic**:
  1. Cards read `fleetName`, `fleetSlug`, `fleetLogo`, `tenantId`, `companyId`, and `companyName` returned by `/api/public/booking/packages`.
  2. Selecting a card verifies the option via `/api/public/booking/packages?slug=<fleetSlug>`, stores `selectedFleet`, `selectedCompany`, `selectedPackage`, and `selectedVehicleType` in `BookingContext`, and submits `packageDataId`, `fleetSlug`, `companyId`, and map location/distance payload to `/api/public/customer/bookings`.
  3. Server re-derives `PackageData -> Company -> Tenant`, enforces `isTenantPublicBookingEligible` + `companyId`/`fleetSlug` equality, and creates the booking scoped to that exact `tenantId` & `companyId` (`confirmStatus = 0` Confirm Pending).

---

## 4. Verification Results (`verify_public_booking_flow_correction.ts` & Build Checks)

| Check | Outcome | Observed Result |
|---|---|---|
| Backend & Mobile TypeScript | **Passed (`0`)** | `backend` & `cabz-customer-mobile` `npx tsc --noEmit` both exited `0`. |
| Expo Bundle Export (`android` & `web`) | **Passed (`0`)** | Bundled `1,461` Android Hermes modules (`entry-*.hbc`, `3.7MB`) and `26` Web chunks cleanly. |
| Public Fleet & Package Eligibility API | **Passed (`0`)** | `/fleets` returned only `Apex Travels`; `/packages` returned `Apex Travels • BlueSky Mobility Services`; `CABZ Primary` & expired `zoho` excluded; `?slug=zoho` returned `404`. |
| Tenant/Company Spoof Rejection | **Passed (`0`)** | Submitting `Apex Travels` `packageDataId` with `zoho` `fleetSlug` / `companyId` returned HTTP `403`. |
| Mobile UI E2E (Itel P40 `360x720` & `412x915`) | **Passed (`0`)** | OTP login → Home → verified **both** bottom `"Book Cab"` tab (`app/public/_layout.tsx` `tabPress`) and Home `"Book a Cab"` CTA navigate directly to `/public-flow/select-vehicle` (no Select Fleet / Company screen; `Apex Travels` & `BlueSky Mobility Services` small informational labels on `Swift Dzire` card; no `CABZ Primary` or `zoho`); Details omitted `Est. Distance` & `Luggage / Special Requests`; GPS pickup + drop autocomplete + automatic OSRM distance (`19.9 km`) calculated `₹995` fare; Confirm created booking `#202612090013` in `Apex Travels` Confirm Pending (`confirmStatus = 0`), invisible to `zoho` & `CABZ Primary`; live Metro server on port `8081` verified `HasTabIntercept=True`, `HasSelectFleet=False`; test rows cleaned up. |

---

## 5. Remaining Limitations
- Automated browser UI verification ran against the exported Expo Web bundle at Itel P40 (`360x720`) and `412x915` viewports alongside Android Hermes bundle compilation (`1,461` modules); no physical Android device or emulator was attached (`adb devices` empty) to observe on-device APK UI rendering directly.
