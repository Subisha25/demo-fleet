# CABZ Existing Website & Mobile Architecture Analysis

**Project Root:** `D:\demobooking\demo-bookings`  
**Audit Targets:**
- Website Frontend: `D:\demobooking\demo-bookings\frontend`
- Node.js + Express Backend: `D:\demobooking\demo-bookings\backend`
- Customer Mobile App: `D:\demobooking\demo-bookings\cabz-customer-mobile`
- Database: MySQL `demodb`

---

## 1. Existing Website Architecture & Visual Identity

### 1.1 Brand & Theme System (`frontend/src`)
Inspected from `frontend/src/index.css`, `frontend/src/components/PublicSite/PublicHeader.tsx`, `frontend/src/components/PublicSite/HomePage.tsx`, and `frontend/src/components/FleetFlowLogo.tsx`:
- **Platform Identity:** `CABZ – Smart Fleet Mobility`
- **Brand Assets:** `frontend/src/images/cabz_logo.png` and `cabz_logo_transparent.png`
- **Color Palette:**
  - Primary Violet / Purple: `#5B3DF5`, `--purple-600: #7C3AED`
  - Secondary Indigo: `--indigo-600: #4F46E5`
  - Soft Violet Highlight: `#F3F0FF`
  - App Canvas Background: `--bg-canvas: #F8F8FC`, Hero background `#F7F7FB`
  - Card Surface: `--surface-card: #FFFFFF`
  - Subtle Borders: `--border-subtle: #E5E7EB`
  - Primary Text: `--text-primary: #0F172A`, Hero dark `#17171D`, Header `#303044`
  - Secondary / Muted Text: `--text-secondary: #374151`, `--text-muted: #6B7280`, `#686875`
- **Status Badges:** Pending (`confirmStatus: "0"`), Confirmed (`"1"`), Closed (`"5"`), Cancelled (`"6"`).

### 1.2 Customer Flows on Existing Website

#### A. Public Customer Booking Flow (`PublicBookingWizard.tsx`)
1. **Step 1 — Mobile Number & OTP Verification:**
   - 10-digit mobile number input -> `POST /api/public/booking/send-otp`
   - 6-digit OTP verification -> `POST /api/public/booking/verify-otp` -> issues short-lived `verificationToken`.
2. **Step 2 — Real Package, Fleet & Vehicle Discovery:**
   - Queries `GET /api/public/booking/packages` (plus `/api/public/booking/fleets`, `/api/public/booking/fleets/:fleetSlug/companies`, `/api/public/booking/fleets/:fleetSlug/vehicles`).
   - Displays real tenant fleet/package data from MySQL `packagedata`, `vehicle`, `vehicletype`, and `tenants`.
3. **Step 3 — Trip & Passenger Details:**
   - `customerName`, `customerEmail`, `pickupPoint`, `dropPoint`, `pickupDate`, `pickupTime`, `travellersCount`, `notes`.
4. **Step 4 — Booking Submission:**
   - `POST /api/public/booking/create` -> creates real booking record with initial `PENDING` / `confirmStatus: "0"` awaiting Fleet Admin confirmation.

#### B. Company User Login & Corporate Booking Flow (`UserLogin.tsx`, `UserInvoice.tsx`, `UserAccount.tsx`, `MyorderDetails.tsx`, `MyAccount.tsx`)
1. **Authentication (`UserLogin.tsx`):**
   - Calls `POST /api/auth/companyLogin` (with `{ email, password, fleetSlug, companySlug, seoUrl }`) or `POST /api/auth/userLogin` (`{ email, password }`).
   - Stores JWT `token`, `role`, `userId`, `username`, `companyId`, `fleetName`, `tenantName`, `tenantId`, `user` metadata.
   - Navigates to `/users/userinvoice/:userId?companyId=...`.
2. **Corporate Booking Form (`UserInvoice.tsx`):**
   - Company profile: `GET /api/company/getCompanyById/:companyId`
   - Pickup cities: `GET /api/city/listCity?status=0`
   - Vehicle types: `GET /api/vehicleType/getAllVehicleType`
   - Vehicles per type: `GET /api/vehicle/:vehicleTypeId/getVehiclesByVehicleTypeForWeb`
   - Packages per vehicle type / city / company: `GET /api/vehicle/getPackagesByVehicleType?vehicleTypeId=...&pickupPoint=...&companyId=...` and `GET /api/packageData/getAllPackageData`
   - Company employees & manager approval: `GET /api/user/getAllUserByCompany/:companyId`, `GET /api/user/getManagerByUserId/:userId`, `GET /api/user/company/:companyId/managers`
   - Booking submission: `POST /api/emp/createBookingForWeb`
3. **Dashboard, History & Profile (`UserAccount.tsx`, `MyorderDetails.tsx`, `MyAccount.tsx`):**
   - Stats: `GET /api/invoiceRoutes/user-order-stats/:userId`
   - Queues: `/api/order/user/:userId/pending`, `/payment-pending`, `/closed`, `/payment-completed`, `/order/user/:userId/all`
   - Profile: `GET /api/user/:userId` and `PUT /api/user/updateUser/:userId`

---

## 2. Backend API & Role / Tenant Isolation Audit

### 2.1 Existing Public Customer APIs (`backend/src/routes/customerPublicRoutes.ts` & `publicBookingRoutes.ts`)
- `POST /api/public/customer/session` (creates 30-day Customer JWT validated by `optionalCustomerAuthMiddleware` / `customerAuthMiddleware`)
- `GET /api/public/customer/profile` & `PUT /api/public/customer/profile`
- `GET /api/public/customer/rides`, `GET /api/public/customer/rides/:bookingCode`, `GET /api/public/customer/rides/:bookingCode/track`
- `POST /api/public/customer/bookings` (delegates to `createPublicBooking`)
- `POST /api/public/customer/estimate-fare`
- `POST /api/public/customer/logout`

### 2.2 Identified Gaps Requiring Small, Safe, Additive Fixes
1. **Repeat Bookings for Authenticated Public Customers (`publicBookingServices.ts`):**
   - `createPublicBooking` consumes/deletes `verificationToken` after one booking (`line 1239`) and expires it after 30 minutes, whereas authenticated Customer JWT sessions last 30 days.
   - **Fix:** When `req.isCustomer && req.customerPhone` is verified by `customerAuthMiddleware` / `optionalCustomerAuthMiddleware`, allow `createPublicBooking` to accept the verified customer JWT phone as a valid verified session when `verificationToken` is absent or consumed, while preserving strict `verificationToken` enforcement for unauthenticated public submissions.
2. **Company User Mobile Login Without Client-Side Slug (`authServices.ts`):**
   - `CompanyLogin` currently requires `companySlug`, whereas mobile users log in with just Corporate Email + Password. Meanwhile, `userLogin` accepts `{ email, password }` without rejecting inactive/deleted/admin accounts or deriving tenant/company context cleanly.
   - **Fix:** Enhance `userLogin` (or support slug-free mobile resolution cleanly) so active company `user`/`manager` accounts authenticate with `email` + `password`, server-side resolving `companyId`, `companyName`, `tenantId`, and `fleetName` from DB, rejecting inactive/deleted or non-company admin roles.
3. **Anti-Spoofing & Tenant/Company Isolation (`empServices.ts`, `bookingServices.ts`, `userServices.ts`):**
   - When `req.role` is `'user'` or `'manager'`, `createBookingForWeb` and user order/profile endpoints must strictly verify authenticated `req.userId` and `req.companyId` / token `tenantId`, explicitly rejecting mismatched `companyId` or `tenantId` payloads rather than accepting spoofed values from `req.body`.
4. **Company `LOCAL` Package Array Parsing (`vehicleServices.ts`):**
   - `demodb.packagedata` contains company `LOCAL` records whose `packages` JSON is an array (e.g., `[{"packageName":"Standard 4hr/40km","hours":4,"kms":40,"amount":1500,...}]`). Ensure `getPackagesByVehicleType` parses array-format `LOCAL` packages alongside object-format `localCity` packages so mobile and web callers see real DB packages.

---

## 3. Existing Mobile App Audit (`cabz-customer-mobile`)

Inspected `constants/theme.ts`, `app/_layout.tsx`, `app/(auth)/login.tsx`, `app/(tabs)/*`, `app/booking/*`, `context/AuthContext.tsx`, `context/BookingContext.tsx`, and `services/*`:
1. **Brand Mismatch:** Uses emerald green (`#059669`) instead of CABZ Purple/Indigo (`#5B3DF5` / `#7C3AED` / `#4F46E5`) and lacks `cabz_logo.png`.
2. **Guest Bypass Violates Login-First Rule:** `login.tsx` exposes `"Explore as Guest"` allowing unauthenticated entry into the booking dashboard.
3. **Hardcoded / Mocked Vehicle Categories:** Uses `/api/public/customer/vehicles/categories` (4 hardcoded categories) rather than real `/api/public/booking/packages`, `/fleets`, and `/fleets/:fleetSlug/vehicles` from DB.
4. **Missing Company User Journey:** Zero Company Login, Corporate Dashboard, `UserInvoice`-equivalent Company Booking Form, Company Order History, or Corporate Profile support.
5. **Single Mixed AuthContext:** Needs two strictly separated auth contexts (`PublicAuthContext` and `CompanyAuthContext`) with distinct storage keys so public OTP tokens and corporate JWT tokens are never mixed.
