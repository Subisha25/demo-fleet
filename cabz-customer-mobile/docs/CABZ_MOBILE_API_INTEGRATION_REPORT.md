# CABZ Mobile App — API Integration & Security Isolation Report

**Target API Base:** `http://127.0.0.1:5000` (Android via `adb reverse tcp:5000 tcp:5000`), `http://localhost:5000` (Web)  
**Backups Stored At:** `D:\demobooking\demo-bookings\cabz-customer-mobile\docs\backend_backups\`

---

## 1. Integrated API Endpoints

### A. Public Customer Portal (`services/publicAuthService.ts`, `services/publicBookingService.ts`)
- `POST /api/public/booking/send-otp` -> Dispatches OTP, returns `sessionId`.
- `POST /api/public/booking/verify-otp` -> Validates OTP, returns `verificationToken`.
- `POST /api/public/customer/session` -> Issues 30-day Public Customer JWT (`role: 'customer'`, `type: 'MOBILE_PASSENGER'`).
- `GET /api/public/customer/profile` & `PUT /api/public/customer/profile` -> Reads/updates passenger profile.
- `GET /api/public/booking/packages` -> Returns live DB packages (`amountPerKm`, `estimatedFare`, `fleetName`, `vehicleType`, `seatCapacity`).
- `GET /api/public/booking/fleets` & `/fleets/:slug/vehicles` -> Discovers verified fleet operators and fleet vehicles.
- `POST /api/public/customer/bookings` -> Creates booking (`201 Created`, top-level `bookingCode`, `confirmStatus: '0'`).
- `GET /api/public/customer/rides` & `/rides/:bookingCode/track` -> Lists and tracks authenticated customer bookings.
- `POST /api/public/customer/logout` -> Terminates session.

### B. Company User Portal (`services/companyAuthService.ts`, `services/companyBookingService.ts`)
- `POST /api/auth/userLogin` -> Authenticates company employee email & password, resolves `company` and `fleet` server-side from DB, returns JWT (`userId`, `roles`, `companyId`, `tenantId`).
- `GET /api/company/getCompanyById/:companyId` -> Refreshes corporate metadata & manager approval configuration.
- `GET /api/city/listCity?status=0`, `GET /api/vehicleType/getAllVehicleType`, `GET /api/vehicle/:vehicleTypeId/getVehiclesByVehicleTypeForWeb`, `GET /api/vehicle/getPackagesByVehicleType` -> Loads real corporate trip options, vehicles, and contracted tariff packages (`localCity.packages`, `outstation`).
- `GET /api/user/getManagerByUserId/:userId` -> Resolves approving manager metadata.
- `POST /api/emp/createBookingForWeb` -> Submits corporate booking into Confirm Pending (`201 Created`, `confirmStatus: '0'`).
- `GET /api/invoiceRoutes/user-order-stats/:userId` & `/api/order/user/:userId/{all,pending,payment-pending,closed,payment-completed}` -> Loads live counts & queue records.
- `GET /api/user/:userId` & `PUT /api/user/updateUser/:userId` -> Views & updates employee profile.

---

## 2. Minimal, Backed-Up Backend Enhancements Applied

1. **`backend/src/services/publicBookingServices.ts` (`createPublicBooking`):**
   - When a caller holds a verified Customer JWT (`req.isCustomer && req.customerPhone`), accepts the JWT-verified mobile identity when short-lived `verificationToken` is absent or consumed, enabling repeat/restored mobile bookings while keeping OTP verification mandatory for unauthenticated requests.
2. **`backend/src/services/authServices.ts` (`userLogin`):**
   - Rejects inactive/deleted users (`403`) and admin `Employee` accounts (`403`), verifies bcrypt password (`401` invalid), resolves `Company` and `Tenant` from DB to embed authoritative `tenantId` in JWT, and returns `company` + `fleet` context in JSON.
3. **`backend/src/middleware/authMiddleware.ts` (`authMiddleware`):**
   - Enforces strict token boundary: tokens carrying `role: 'customer'` or `type: 'MOBILE_PASSENGER'` are rejected with `403 Forbidden` on non-public corporate/admin endpoints.
4. **`backend/src/services/empServices.ts`, `bookingServices.ts`, `userServices.ts`:**
   - Enforces server-side `userId`, `companyId`, and `tenantId` checks for `role: 'user'`, rejecting client-side `companyId`/`tenantId` spoofing (`403`), cross-company order queries (`403`), and cross-user profile reads/mutations (`403`).
5. **`backend/src/services/vehicleTypeServices.ts` & `vehicleServices.ts`:**
   - Resolves `VehicleType` rows referenced by tenant vehicles when the tenant uses shared platform `vehicleTypeId`s without duplicating rows, and parses array-format `LOCAL` `packagedata` records (`Standard 4hr/40km`, ₹1500) alongside object-format definitions.

---

## 3. Automated API & Security Isolation Results (`verify_e2e_api.js`)

All **21 assertions passed** (`Command exited with code 0`):
- Wrong corporate password -> Rejected `HTTP 401`
- Inactive user login -> Rejected `HTTP 401`
- Admin (`fleet_admin`) on user login -> Rejected `HTTP 403`
- Public Customer JWT on corporate `POST /api/emp/createBookingForWeb` -> Rejected `HTTP 403`
- Company User JWT on public `GET /api/public/customer/profile` -> Rejected `HTTP 403`
- Client `companyId` spoofing in corporate booking -> Rejected `HTTP 403`
- Cross-company `GET /api/order/user/:otherUserId/all` -> Rejected `HTTP 403`
- Cross-user `GET /api/user/:otherUserId` -> Rejected `HTTP 403`
- Invalid `X-Tenant-ID` header (`invalid-tenant-999`) -> Rejected `HTTP 403`
