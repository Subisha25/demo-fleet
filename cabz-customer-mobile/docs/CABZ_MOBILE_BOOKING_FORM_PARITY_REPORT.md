# CABZ Mobile – Website-Aligned Customer Booking Form Parity Report

**Date:** December 2, 2026  
**Mobile Project Updated:** `D:\demobooking\demo-bookings\cabz-customer-mobile`  
**Website Source of Truth:** [UserInvoice.tsx](file:///D:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Users/UserInvoice.tsx) *(Unmodified)*  
**Backend APIs Reused:** `D:\demobooking\demo-bookings\backend` *(Unmodified)*  
**Security Redaction Notice:** No raw passwords, OTP codes, or JWT tokens are stored in this report.

---

## 1. Modified Mobile Files Inventory

Only files inside `cabz-customer-mobile` were created or updated for this parity alignment:

| File | Change Summary | Link |
|---|---|---|
| `components/ui/DropdownSelect.tsx` | Created reusable mobile-first, dark/purple CABZ dropdown modal with search filter, loading spinner, empty state, error + retry handler, clear selection, and Itel P40 responsiveness. | [DropdownSelect.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/components/ui/DropdownSelect.tsx) |
| `services/companyBookingService.ts` | Added `getCompanyUsers` calling `GET /api/user/getAllUserByCompany/:companyId` to support website-aligned `"On behalf of"` colleague selection. | [companyBookingService.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/companyBookingService.ts) |
| `app/company/book.tsx` | Rebuilt customer/company booking form to match Website `UserInvoice.tsx` field-for-field, restricted booking types to `Local City Use` and `Outstation`, placed `Car Type` last, implemented conditional switching/clearing, and removed extra non-website fields. | [book.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/company/book.tsx) |

*(Untouched: `frontend/` confirmed clean via `git status --short frontend` returning empty; Public 4-step wizard `app/public-flow/booking-details.tsx` already matched `PublicBookingWizard.tsx`.)*

---

## 2. Website vs Mobile Field Comparison

### A. Booking Types Supported
| Website (`UserInvoice.tsx`) | Updated Mobile (`app/company/book.tsx`) | Parity |
|---|---|---|
| `Local city use` (`Local City Use`) | `Local City Use` (submits `'Local city use'`) | Exact Match |
| `Outstation` (`Outstation`) | `Outstation` (submits `'Outstation'`) | Exact Match |

### B. Local City Use – Exact Field Sequence
| Order | Website (`UserInvoice.tsx`) | Mobile (`app/company/book.tsx`) | Behavior & Payload Mapping |
|---|---|---|---|
| 1 | `Pickup Date *` (Date + Time) | `Pickup Date *` & `Pickup Time *` | Formatted as `YYYY-MM-DDTHH:mm:00+05:30` |
| 2 | `Booking For` (`Self` / `On behalf of`) | `Booking For` (`Self` / `On behalf of`) | Shows searchable Company Users + `Booking On Behalf Of *` & optional 10-digit `Guest Phone Number` when `On behalf of` is active |
| 3 | `Notes (Optional)` (Select + `Others` textbox) | `Notes (Optional)` (`DropdownSelect` + `Custom Note`) | Options: `Client Visit`, `Team Outing`, `Official Work`, `Sales / Marketing`, `Personal`, `Others` -> custom `"Please specify..."` |
| 4 | `Travel Package *` | `Travel Package *` (`DropdownSelect`) | Only `Local City Use` & `Outstation`; switching clears conditional fields (`pickupArea`, `dropArea`) |
| 5 | `Pickup City *` (`<select>`) | `Pickup City *` (Searchable `DropdownSelect`) | Dynamically loaded from `GET /api/city/listCity?status=0` |
| 6 | `Pickup Point *` (`<textarea>`) | `Pickup Point *` (Multiline `Input`) | Submitted as `pickupArea` |
| 7 | `Drop Point *` (`<textarea>`) | `Drop Point *` (Multiline `Input`) | Submitted as `dropPoint` |
| 8 *(Last)* | `Car Type *` (`<select>`) | `Car Type *` (Searchable `DropdownSelect`) | **Last field** before `"Book a Cab"` button; sends `preferredType` & `vehicleTypeId` (+ optional `vehicleId`) |

### C. Outstation – Exact Field Sequence
| Order | Website (`UserInvoice.tsx`) | Mobile (`app/company/book.tsx`) | Behavior & Payload Mapping |
|---|---|---|---|
| 1 | `Pickup Date *` (Date + Time) | `Pickup Date *` & `Pickup Time *` | Preserved across package switches |
| 2 | `Booking For` (`Self` / `On behalf of`) | `Booking For` (`Self` / `On behalf of`) | Preserved across package switches; clears guest fields when switched back to `Self` |
| 3 | `Notes (Optional)` | `Notes (Optional)` (`DropdownSelect` + `Custom Note`) | Preserved across package switches |
| 4 | `Travel Package *` | `Travel Package *` (`DropdownSelect`) | Selected: `Outstation` |
| 5 | `Pickup City *` (`<select>`) | `Pickup City *` (Searchable `DropdownSelect`) | Dynamically loaded from `GET /api/city/listCity?status=0` |
| 6 | `Area *` (`<textarea>`) | `Area *` (Multiline `Input`) | Submitted as `pickupArea` |
| 7 | `Destination City` (`<select>`) | `Destination City` (Searchable `DropdownSelect`) | Populated from `GET /api/city/listCity?status=0`; submitted as `dropPoint` (`null` when cleared) |
| 8 *(Last)* | `Car Type *` (`<select>`) | `Car Type *` (Searchable `DropdownSelect`) | **Last field** before `"Book a Cab"` CTA |

---

## 3. Removed Unwanted Fields (Parity Audit)

Removed from `cabz-customer-mobile/app/company/book.tsx` because they do not appear in the website `UserInvoice.tsx` booking form inputs:
- **Booking Types Removed:** `Airport` and `Railway station` (along with conditional `Airport / Terminal`, `Flight No.`, `Railway Station`, `Train No.` inputs; payload sends `null`).
- **Outstation Option Removed:** `Round Trip Outstation Booking` checkbox (website sends `roundTrip: "No"`).
- **Removed Extra Form Fields:**
  - `Cost Center (Optional)` -> submits `costCenter: null` (matching `UserInvoice.tsx:946`)
  - `Approving Manager Email` -> submits `managerEmail: null` (matching `UserInvoice.tsx:947`)
  - `Trip Purpose` -> submits `purpose: ""` (matching `UserInvoice.tsx:933`)
  - `Total Pax`, `Male`, `Female` inputs -> submits defaults `travellersCount: 1, maleCount: 1, femaleCount: 0` (matching `UserInvoice.tsx:925-927`)
  - Inline `Fleet Vehicles` chip list & `Contracted Company Packages` card list (kept `Car Type *` strictly as the final field before submission, while silently resolving `vehicleId` in the background just like optional vehicle selection on the website).

---

## 4. Dropdown API & Data Source Details

| Dropdown | Backend Endpoint / Source | Auth & Tenant Scoping | Loading / Empty / Error Behavior |
|---|---|---|---|
| **Travel Package \*** | Website static pair (`Local City Use`, `Outstation`) | N/A | Shows selected option + check indicator; clears `pickupArea`/`dropArea` on type change |
| **Notes (Optional)** | Website `UserInvoice.tsx` preset list (`Client Visit`, `Team Outing`, `Official Work`, `Sales / Marketing`, `Personal`, `Others`) | N/A | Includes `"Clear notes"` action; `Others` reveals `"Please specify..."` textbox |
| **Booking On Behalf Of** | `GET /api/user/getAllUserByCompany/:companyId` | `Bearer JWT` + `X-Tenant-ID` | Searchable colleague picker auto-filling name & mobile if returned, plus manual input |
| **Pickup City \*** | `GET /api/city/listCity?status=0` | `Bearer JWT` + `X-Tenant-ID` | Spinner while loading; `"No cities found"` when live `pickupcity` table has `0` rows (zero hardcoded cities); inline Retry on API failure |
| **Destination City** *(Outstation)* | `GET /api/city/listCity?status=0` | `Bearer JWT` + `X-Tenant-ID` | Identical city dataset + searchable filter + `"Clear destination city"` option |
| **Car Type \*** *(Last Field)* | `GET /api/vehicleType/getAllVehicleType` | `Bearer JWT` + `X-Tenant-ID` | Searchable list displaying all tenant/vehicle-resolved types (e.g., `Sedan Standard`); loading/empty (`"No cars found"`)/retry states |

*Important Live Database Observation (`demodb`):* Live `demodb.pickupcity` currently contains `0` rows across active tenants (`GET /api/city/listCity?status=0` returns `[]`), whereas `GET /api/vehicleType/getAllVehicleType` for `Trial Express 085673` returns `[{ vehicleType: "Sedan Standard" }]`. Both API empty state (`[]` -> `"No cities found"`) and populated multi-city list (`Chennai`, `Hyderabad`, `Bengaluru`) were explicitly verified in automated E2E tests without hardcoding sample cities in the app.

---

## 5. End-to-End Test Results (`verify_booking_form_parity.ts` & Android UI)

### Compilation & Static Verification
- `cabz-customer-mobile`: `npx tsc --noEmit` -> **`MOBILE_TSC_EXIT=0`**; `npx expo config --json` -> **`EXPO_CONFIG_EXIT=0`**
- `frontend`: `git status --short frontend` -> empty (zero website changes)

### Automated API & E2E Execution (`verify_booking_form_parity.ts`, `ALL_PASSED=10`, Mocked SMS & Email)
1. **Company Auth (`passenger.085673@cabzfleetops.in`):** `HTTP 200` (`Apex Corporate Services 085673` / `Trial Express 085673`).
2. **Dropdown Endpoints:**
   - Live `GET /api/city/listCity?status=0`: `HTTP 200`, `0` rows returned cleanly.
   - Controlled populated `Pickupcity.findAll`: `HTTP 200`, returned all 3 rows (`Chennai, Hyderabad, Bengaluru`).
   - Live `GET /api/vehicleType/getAllVehicleType`: `HTTP 200`, returned `Sedan Standard`.
   - Live `GET /api/user/getAllUserByCompany/:companyId`: `HTTP 200`, returned colleague record (`Passenger One`).
3. **Local City Use Booking Submission (`POST /api/emp/createBookingForWeb`):**
   - Result: **`HTTP 201`**, Booking Code **`#202612020001`** (`pickupPoint: 'Local city use'`, `notes: 'Client Visit'`, `dropPoint: 'Chennai Central Railway Station'`, `costCenter: null`).
4. **Outstation Booking Submission (`POST /api/emp/createBookingForWeb`):**
   - Result: **`HTTP 201`**, Booking Code **`#202612020002`** (`pickupPoint: 'Outstation'`, `pickupArea: 'Guindy Industrial Estate Phase 2'`, `dropPoint: 'Bengaluru'`, `behalfOfName: 'QA Guest Passenger'`, `notes: 'Site Audit Visit'`, `costCenter: null`).
5. **Company Order History (`GET /api/order/user/:userId/pending`):**
   - Confirmed both `#202612020001` (`Local city use`) and `#202612020002` (`Outstation`) appeared in Company History (`confirmStatus: '0'`).
6. **Public Customer Booking + My Bookings (`GET /api/public/customer/rides`):**
   - Created Public Customer booking **`#202612020003`** (`HTTP 201`, mocked OTP SMS & confirmation email) and confirmed it in Customer My Bookings.
7. **Fleet Admin Confirm Pending Sync (`GET /api/emp/getAllPendingBooking` for `Trial Express 085673`):**
   - Verified **`#202612020001` (Local City Use)**, **`#202612020002` (Outstation)**, and **`#202612020003` (Public Customer)** all appeared in Fleet Admin's Confirm Pending list.

### Visual Emulator Inspection (`Resizable_Experimental` @ Itel P40 `720x1600` / `320dpi` = `360x800dp`)
- `parity_02_local_top.png` & `parity_03_local_bottom.png`: Verified exact 8-field `Local City Use` layout (`Pickup Date` -> `Booking For` -> `Notes` -> `Travel Package` -> `Pickup City` -> `Pickup Point` -> `Drop Point` -> `Car Type` last above `"Book a Cab"`) with zero clipping or horizontal overflow.
- `parity_04_travel_pkg_dropdown.png`: Confirmed `Travel Package` dropdown renders strictly `Local City Use` and `Outstation`.
- `parity_05_outstation_form.png` & `parity_06_cartype_dropdown.png`: Confirmed switching to `Outstation` renders `Area *` + `Destination City` dropdown cleanly, hides `Pickup Point` / `Drop Point`, keeps `Car Type *` last, and displays searchable `Car Type` options (`Sedan Standard`).
- Live Company Dashboard UI dump confirmed `#202612020001` and `#202612020002` rendered cleanly on Android under Recent Pending Requests (`Confirm Pending: 11`).
