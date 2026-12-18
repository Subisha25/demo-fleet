# CABZ – Login Reliability & Fleet-Wise Tax Isolation Verification Report

**Project Root:** `D:\demobooking\demo-bookings`  
**Workspaces Covered:** `backend`, `frontend`, `cabz-customer-mobile`, MySQL database `demodb`  
**Date:** 2026-12-02

---

## 1. Executive Summary

Both requested fixes were implemented within strict scope without altering existing database rows, resetting tables, modifying unrelated workflows, or breaking existing customer/company/fleet functionality:

1. **Task 1 – Mobile Company-User Login & Auth Reliability:**
   - Audited company user creation, temporary password generation/hashing, dual-role account handling, password expiry, and password reset/change flows in `backend/src/services/authServices.ts`.
   - Fixed `CompanyLogin` and `changePassword` so valid company users authenticate reliably regardless of password age, `SuperAdmin` / `Fleet Admin` portal boundaries remain strictly enforced (`403`), dual-role emails using the wrong credential type or wrong password fail cleanly (`403` / `401`), and changed passwords immediately invalidate old passwords.
   - Fixed the mobile client's raw `"fetch failed: Fetch request has been canceled"` failure by adding dynamic host resolution (`expo-constants`) with `TIMEOUT_MS: 20000` in `cabz-customer-mobile/config/api.ts`, explicit timeout/cancellation/network error translation in `cabz-customer-mobile/services/api.ts`, email trimming/lowercasing in `cabz-customer-mobile/services/companyAuthService.ts`, and synchronous submit locks in `cabz-customer-mobile/app/(auth)/login.tsx`.

2. **Task 2 – Website Fleet-Wise Tax Isolation:**
   - Verified `demodb.tax` carries `tenantId` (`varchar(36)`) on all `11` existing rows with no global unique constraint on `taxName`, and added index `idx_tax_tenant_id ON tax(tenantId)` non-destructively.
   - Added shared tenant-scoping helper `backend/src/utils/taxScope.ts` (`buildTaxTenantCondition`, `getAuthorizedTaxFilterFromRequest`, `assertTaxesBelongToTenant`) and enforced strict `tenantId` isolation across tax CRUD, tax listing, company taxes, booking/package taxes, booking detail closing, global search, and invoice creation.
   - Updated `frontend/src/SuperAdmin/pages/Master/Tax/AddTax.tsx` and `ListTax.tsx` for fleet-scoped validation and clear duplicate/API error messages.

---

## 2. Scope & Safety Compliance

- **Pre-edit Backups Preserved:** Created at `D:\demobooking\demo-bookings\cabz-customer-mobile\docs\backend_backups\login_and_tax_fix_pre_edit\`:
  - `authServices.ts.bak`
  - `companyServices.ts.bak`
  - `vehicleServices.ts.bak`
  - `bookingServices.ts.bak`
  - `onCallServices.ts.bak`
  - `empServices.ts.bak`
  - `globalSearch.ts.bak`
  - `closependingorderServices.ts.bak`
  - `tax_table_backup.json` (`11` rows)
- **Zero Data Loss / Zero Resets:** Live `demodb.tax` row set matches `tax_table_backup.json` 100% by `taxId`, `taxName`, `taxPercent`, `tenantId`, and `isActive` (`11` rows).
- **Safe Testing Controls:** Automated verification suite `verify_login_and_tax_isolation.ts` ran under `NODE_ENV=test`, `EMAIL_MOCK_MODE=true`, and `SMS_MOCK_MODE=true` so no real SMTP emails or SMS messages were sent to customers or fleets.
- **Credential Hygiene:** No raw passwords, OTP codes, or JWT tokens are printed in this report.

---

## 3. Task 1 Root Cause Analysis – Mobile Company Login & Auth Reliability

1. **Dual-Role / Portal Boundary Behavior (`subipcs@gmail.com`):**
   - `demodb` contained an `employee` record (`role: 'fleet_admin'`, `tenantId: '0f435868-8132-432d-ad5d-2e41933daace'`) and a separate `user` record (`role: 'user'`, `companyId: '85c0e458-f6a4-4947-b816-b8f5742ee723'`, `tenantId: 'e07b2512-6cda-4d2b-851e-b72c59868a05'`) sharing the same email address.
   - Strict separation between admin accounts (`SuperAdmin` / `Fleet Admin`) and company portal accounts (`user`) must block administrator credentials from entering the company/customer portal while still allowing legitimate company `user` records to log in with their own credentials and rejecting wrong passwords (`401`).

2. **Temporary Password Expiry Audit:**
   - Audited `demodb.user` schema (`SHOW COLUMNS FROM user`) and `backend/src/services/authServices.ts` (`registerUser`, `userLogin`, `CompanyLogin`, `forgetPassword`, `changePassword`).
   - Confirmed **zero** time-based password expiry exists on `user` records (`registerUser` sets `isConfirmed: 1` and stores a `bcrypt` hash). Only password-reset OTP tokens (`5m`) and JWT sessions (`ACCESS_TOKEN_EXPIRY=3h`) expire.

3. **Mobile `"fetch failed: Fetch request has been canceled"` Error:**
   - `cabz-customer-mobile/config/api.ts` previously hardcoded `http://192.168.1.11:5000`, which stalled or aborted when running Expo Metro under `--localhost` / `adb reverse` or from another host IP.
   - `cabz-customer-mobile/services/api.ts` only recognized `error.name === 'AbortError'`, missing React Native / Expo Go rejections formatted as `Error: fetch failed: Fetch request has been canceled` whose `.name` is not `'AbortError'`.
   - `cabz-customer-mobile/app/(auth)/login.tsx` lacked synchronous `useRef` submit locks, allowing double-tap triggers to race/cancel in-flight requests.

---

## 4. Task 1 Implemented Changes

| Component | File | Summary of Change |
|---|---|---|
| Backend Auth | `backend/src/services/authServices.ts` | Hardened `CompanyLogin` (`isDeleted: false`, stripped `password` from returned `User` payload) and `changePassword` (trimmed lowercase email normalization, non-deleted non-admin `User` lookup, `currentPassword` verification returning `401` on mismatch, `>= 6` char check, `bcrypt.hash(newPassword, 10)`). Preserved `userLogin` and `SuperAdmin` / `Fleet Admin` portal boundaries. |
| Mobile API Config | `cabz-customer-mobile/config/api.ts` | Uses `EXPO_PUBLIC_API_URL` when set, otherwise resolves active Metro dev host dynamically from `Constants.expoConfig?.hostUri` or `manifest2?.extra?.expoGo?.debuggerHost` on port `5000` (fallback `192.168.1.11:5000`), and increased `TIMEOUT_MS` to `20000`. |
| Mobile HTTP Client | `cabz-customer-mobile/services/api.ts` | Added explicit `timedOut` state tracking around `AbortController`; catches both `AbortError` and `/fetch request has been canceled|canceled|cancelled|aborted/i` errors, always clears timeout handles in `finally`, and maps cancellation/abort errors to `"Network request was interrupted before completion. Please try again."` and connectivity failures to `"Unable to reach CABZ server (<url>). Check Wi-Fi or USB connection and try again."`. |
| Mobile Company Auth Service | `cabz-customer-mobile/services/companyAuthService.ts` | Normalized login `email` with trim + lowercase before posting to `API_ENDPOINTS.COMPANY_USER_LOGIN`. |
| Mobile Login Screen | `cabz-customer-mobile/app/(auth)/login.tsx` | Added `publicSubmittingRef` and `companySubmittingRef` synchronous guards to prevent duplicate concurrent submissions. |

---

## 5. Task 1 Verification Results

| Check | Result | Observed Outcome |
|---|---|---|
| Company login (valid credentials) | Passed | HTTP `200`, valid company user & JWT returned (`Apex Corporate Services 085673`). |
| Aged temporary password (`120+` days) | Passed | HTTP `200`, confirmed temporary passwords never auto-expire by age. |
| Dual-role admin password on company portal | Passed | HTTP `403`, administrator credential blocked cleanly. |
| Password change lifecycle (`changePassword`) | Passed | Old password rejected (`401`), new password accepted (`200`), then restored. |
| Wrong password, SuperAdmin, Fleet Admin portal checks | Passed | Wrong password -> `401`; SuperAdmin -> `403`; Fleet Admin -> `403`; live dual-role user `subipcs@gmail.com` with wrong password -> `401`. |
| Live backend HTTP smoke test (`127.0.0.1:5000`) | Passed | `POST /api/auth/companyLogin` without company ID -> `400`; `POST /api/auth/userLogin` with invalid password -> `401 {"success":false,"message":"Invalid email or password"}`. |
| Customer OTP login & cross-company isolation | Passed | OTP mock dispatch -> verify -> session functional (`200`); cross-company `getAllOrdersByUser` blocked (`403 CrossTenantAccessError`). |
| Mobile `apiClient` / `apiRequest` cancellation & network mapping test | Passed | `Error("fetch failed: Fetch request has been canceled")` & `AbortError` -> `"Network request was interrupted before completion. Please try again."`; `TypeError("Network request failed")` -> `"Unable to reach CABZ server (http://127.0.0.1:5000). Check Wi-Fi or USB connection and try again."`. |

---

## 6. Task 2 Root Cause Analysis – Website Fleet-Wise Tax Isolation

1. **Database Schema & Index Audit:**
   - All `11` rows in `demodb.tax` already carried populated `tenantId` (`varchar(36)`), with no global unique key blocking identical tax names across fleets. Added `idx_tax_tenant_id` on `tax(tenantId)` for scoped query performance.

2. **Cross-Tenant Tax Queries & Missing `tenantId` Attributes:**
   - Several backend endpoints queried `Tax` or loaded parent entities (`Company`, `VehicleType`, bookings, invoices) without enforcing `tenantId` filters or without selecting `tenantId` on joined `Company` attributes before running `assertTenantOwnership`.
   - OnCall (`createOncallInvoice`) and Monthly (`createMonthlyInvoice`) invoice endpoints did not validate submitted `taxes` arrays against the caller's `tenantId`, creating a cross-fleet tax injection vector.
   - `globalSearch` (`case 'tax'`) lacked the tenant scoping filter on `Tax.findAll`.

---

## 7. Task 2 Implemented Changes

| Component | File | Summary of Change |
|---|---|---|
| DB Index (Additive) | `demodb.tax` | Created non-destructive index `idx_tax_tenant_id ON tax(tenantId)`. |
| Shared Tenant Tax Utility | `backend/src/utils/taxScope.ts` | Created `buildTaxTenantCondition`, `getAuthorizedTaxFilterFromRequest`, and `assertTaxesBelongToTenant`. |
| Tax CRUD & Listing | `backend/src/services/empServices.ts` | Scoped `addTax` (trimmed + case-insensitive duplicate check within fleet + server-resolved `tenantId`), `taxList` (`getAuthorizedTaxFilterFromRequest(req)`), `editTax` (`assertTenantOwnership` + same-fleet duplicate check), and `deleteTax` ownership enforcement. |
| Company Taxes API | `backend/src/services/companyServices.ts` | Added `"tenantId"` to `Company.findOne` `attributes` in `getCompanyTaxes` (`/api/company/company/:companyId/taxes`) and filtered `Tax.findAll` via `buildTaxTenantCondition`. |
| Booking / Package Taxes API | `backend/src/services/vehicleServices.ts` | Added `assertTenantOwnership` (when authenticated) and strict `buildTaxTenantCondition` filter on `Tax.findAll` in `getPackagesByVehicleType` (`/api/vehicle/getPackagesByVehicleType`). |
| Booking Details / Close Pending | `backend/src/services/bookingServices.ts` | Added `"tenantId"` to both `Company` includes in `getBookingDetails` (`/api/order/details/:bookingCode`) and filtered `Tax.findAll` via `buildTaxTenantCondition`. |
| OnCall Invoice Tax Validation | `backend/src/services/onCallServices.ts` | Enforced `assertTaxesBelongToTenant` on submitted `tripSheets[].taxes` and applied `taxTenantFilter` to `CGST`/`SGST`/`IGST` `Tax.findOne` lookups in `createOncallInvoice`. |
| Monthly Invoice Tax Validation | `backend/src/services/closependingorderServices.ts` | Enforced `assertTaxesBelongToTenant` on submitted `routes[].taxes` in `createMonthlyInvoice`. |
| Global Search Tax Filter | `backend/src/services/globalSearch.ts` | Applied `withTenant` filter to `Tax.findAll` in `case 'tax'`. |
| Website Tax UI | `frontend/src/SuperAdmin/pages/Master/Tax/AddTax.tsx` | Updated duplicate message to `'This Tax Name already exists for your fleet.'`. |
| Website Tax UI | `frontend/src/SuperAdmin/pages/Master/Tax/ListTax.tsx` | Trimmed `taxName`, validated `taxPercent` within `0..100`, and surfaced API error messages (`err?.response?.data?.message`) cleanly on edit/delete. |

---

## 8. Task 2 Verification Results

All checks below ran in `verify_login_and_tax_isolation.ts` (`ALL_SECURITY_AND_REGRESSION_PASSED=17`, `0` failures):

| Check | Result | Observed Outcome |
|---|---|---|
| Independent identical tax names across two fleets | Passed | Created `IGST 2.5%` in both Fleet 1 and Fleet 2 (`201` each) with distinct `taxId` values. |
| Duplicate tax rejection within same fleet | Passed | Duplicate tax creation inside same fleet rejected (`403`). |
| `getTaxList` fleet isolation | Passed | Fleet 1 saw `2` own rows; Fleet 2 saw `2` own rows (zero cross-fleet leakage). |
| `getCompanyTaxes` isolation (`allowTax=yes`) | Passed | Returned only owning fleet taxes; cross-fleet company tax access blocked (`403`). |
| `getPackagesByVehicleType` isolation (`allowTax=yes`) | Passed | Returned only Fleet 1 `IGST`; cross-fleet access blocked (`403`). |
| `getBookingDetails` (`Close Pending`) isolation | Passed | Returned only owning fleet taxes (`200`); cross-fleet booking access blocked (`403`). |
| `globalSearch` service-level isolation | Passed | Returned only Fleet 1 `IGST` (`1` row) under `runWithTenantContext`. |
| Cross-fleet tax mutation & invoice injection | Passed | Cross-fleet `editTax`, `deleteTax`, `createOncallInvoice`, and `createMonthlyInvoice` tax injection attacks all blocked (`403`). |
| End-to-end booking regressions | Passed | Company booking `#202612020006` created & synced to Fleet Admin Confirm Pending; public customer rides & OTP auth intact. |

---

## 9. TypeScript Compilation & Runtime Status

- `cd D:\demobooking\demo-bookings\backend && npx tsc --noEmit` -> Exit code `0` (`BACKEND_TSC_EXIT=0`)
- `cd D:\demobooking\demo-bookings\frontend && npx tsc --noEmit` -> Exit code `0` (`FRONTEND_TSC_EXIT=0`)
- `cd D:\demobooking\demo-bookings\cabz-customer-mobile && npx tsc --noEmit` -> Exit code `0` (`MOBILE_TSC_EXIT=0`)
- Active dev ports observed listening via `netstat`: `:3000` (frontend), `:5000` (backend), `:8081` (Expo Metro).
- Live unauthenticated `GET http://127.0.0.1:5000/api/emp/getTaxList` -> `401 {"message":"Not authorized, Please add token"}`.

---

## 10. Legacy Test Note & Remaining Known Issues (Out of Scope)

1. **Legacy `backend/src/tests/testMasterDataIsolationAndDrivers.ts` Failure at Line 193:**
   - Fails on `[FAIL] Assertion 1: Fleet A created Tax successfully (HTTP 201)` because the test script sends `{ taxName: ..., taxPercentage: 5 }` (`taxPercentage`) while `addTax` (`empServices.ts:1881`) reads `taxPercent`, and `/api/emp/addTax` also enforces `requireTaxQuota` (`empRoutes.ts:30`). Left untouched because modifying legacy test suites was outside requested scope.
2. **HTTP Route Ordering for `/api/globalsearch` in `backend/src/app.ts`:**
   - `app.use('/api', tenantRoutes)` (mounted at `app.ts:122`, defining `GET /:tenantId` at `tenantRoutes.ts:244`) precedes `app.use('/api', globalSearchRoutes)` (mounted at `app.ts:197`), so HTTP `GET /api/globalsearch` is matched by `tenantRoutes` (`/:tenantId`) and returns `403`. Left unchanged to avoid touching unrelated routing in `app.ts`; `globalSearch` tax isolation was verified directly at the service layer under `runWithTenantContext`.

---

## 11. Modified & Created Files Inventory

- **Created:**
  - `backend/src/utils/taxScope.ts`
  - `D:\demobooking\demo-bookings\CABZ_LOGIN_AND_FLEET_TAX_ISOLATION_REPORT.md`
  - Pre-edit backups in `cabz-customer-mobile/docs/backend_backups/login_and_tax_fix_pre_edit/`
- **Modified:**
  - `backend/src/services/authServices.ts`
  - `backend/src/services/empServices.ts`
  - `backend/src/services/companyServices.ts`
  - `backend/src/services/vehicleServices.ts`
  - `backend/src/services/bookingServices.ts`
  - `backend/src/services/onCallServices.ts`
  - `backend/src/services/closependingorderServices.ts`
  - `backend/src/services/globalSearch.ts`
  - `frontend/src/SuperAdmin/pages/Master/Tax/AddTax.tsx`
  - `frontend/src/SuperAdmin/pages/Master/Tax/ListTax.tsx`
  - `cabz-customer-mobile/config/api.ts`
  - `cabz-customer-mobile/services/api.ts`
  - `cabz-customer-mobile/services/companyAuthService.ts`
  - `cabz-customer-mobile/app/(auth)/login.tsx`

---

## 12. Database Integrity & Backup Verification

Verified against `tax_table_backup.json`:
- `BACKUP_COUNT`: `11`
- `LIVE_COUNT`: `11`
- `SET_EQUALITY_MATCH`: `true` (`MISSING: 0`, `EXTRA: 0`, `CHANGED: 0`)
- `IDX_TAX_TENANT_ID_EXISTS`: `true` (`COLUMNS: tenantId`)

---

## 13. Sign-Off Checklist

- [x] Company-user login, dual-role credential handling, and password-change lifecycle verified
- [x] Temporary passwords confirmed to have zero automatic time-based expiry
- [x] `SuperAdmin` / `Fleet Admin` portal block and cross-company tenant isolation verified
- [x] Mobile `"fetch failed: Fetch request has been canceled"` root cause fixed and unit-verified
- [x] Fleet-wise `demodb.tax` index and strict backend + UI isolation verified across two fleets sharing identical tax names
- [x] `tsc --noEmit` passing (`0` errors) across `backend`, `frontend`, and `cabz-customer-mobile`
- [x] Pre-edit files and `tax` table rows (`11/11`) preserved with zero data loss
