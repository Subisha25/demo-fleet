# CABZ Mobile App – Email Notification Parity Report

## 1. Existing Website Email Notification Matrix (Source of Truth)

Audited directly from existing website and backend source code ([`frontend`](file:///d:/demobooking/demo-bookings/frontend), [`backend/src/services/`](file:///d:/demobooking/demo-bookings/backend/src/services)):

| Booking Event | Recipient | Email Address Source | Existing Template / Mechanism | Actual Code Trigger |
|---|---|---|---|---|
| **Public Website Booking Created** (`POST /api/public/booking/create`) | Public Customer (when email provided) | `req.body.customerEmail` | `PUBLIC_BOOKING_CONFIRMATION` (DB `emailConfiguration` lookup + `renderBrandEmailHtml` via `notificationService.ts:sendNotification`) | [`publicBookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts) (`createPublicBooking`) |
| **Company User Booking Created – Direct (`managerApproval === false`)** (`POST /api/emp/createBookingForWeb`) | Corporate User | `User.findByPk(userId).email` (gated by `Company.needEmail !== false` and `pickupMoment.isAfter(now)`) | `ORDER_BOOKING_EMAIL_TO_CLIENT` (`"Order booking request created. Order #: ###OrderNumber### - ###FleetName###"`) via `emailConfServices.ts:sendEmailFromTemplate` | [`empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts) (`createBookingForWeb` -> `sendBookingEmailToUser`) |
| **Company User Booking Created – Manager Approval** (`managerEmail` provided) | Approving Manager(s) | `req.body.managerEmail` (comma-separated) | `MANAGER_ALERT` (`"Requested Manager Approval: ###BookingNumber### with Gracecabs.com"`) via `sendEmailFromTemplate` | [`empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts) (`createBookingForWeb` -> `sendEmailForDanManager`) |
| **Manager Auto-Approve Timeout (20 mins)** | Corporate User & Manager | `User.email` & `Booking.managerEmail` | `BOOKING_AUTOAPPROVE_EMAIL_TO_CLIENT` & `BOOKING_AUTOAPPROVE_EMAIL_TO_MANAGER` | [`empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts) (`autoApproveIfNoAction`) |
| **Manager Approval / Rejection Action** (`confirmBookingByManager`, `cnfrmBookingByManagerEmail`, `rejectBookingByManager`) | Corporate User | `User.email` (gated by `Company.needEmail !== false`) | `ORDER_BOOKING_EMAIL_TO_CLIENT` (approve) / `ManagerCancelBooking` (reject) | [`empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts) |
| **Fleet Admin Confirms Booking & Assigns Driver** (`PATCH /api/vendor/confirmBookingforWeb`, `confirmBooking`) | Corporate User (`User.email`) & Assigned Driver (`Drivers.driverEmail`) | `User.findByPk(booking.userId).email` & `Drivers.findByPk(driverId).driverEmail` (gated by `Company.needEmail !== false` & future pickup check) | `ORDER_CONFIRMATION_NOTIF` (`"Your booking request has been confirmed. Order #: ####OrderNumber### - ###FleetName###"`) & `ORDER_CONFIRMATION_DRIVER` (`"Order booking request created. Order #: ###OrderNumber### - ###FleetName###"`) | [`vendorServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/vendorServices.ts) (`confirmBooking`, `confirmBookingforWeb`) |
| **Fleet Admin Cancels Booking** (`PUT /api/order/cancelBooking`) | Corporate User | `booking.user.email` (gated by `Company.needEmail !== false`) | `ORDER_CANCEL_EMAIL_TO_CLIENT` (`"The Order #: ###OrderNumber### has been cancelled - ###FleetName###"`) | [`bookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/bookingServices.ts) (`cancelBooking`) |
| **Invoice Close / Cancel / Reminder** | Corporate User / Admin fallback | `User.email` (or tenant/company contact email on invoice cancel when `needEmail === false`) | `USER_INVOICE_EMAIL`, `MONTHLY_BOOKING`, `ORDER_CANCEL_EMAIL_TO_ADMIN`, `INVOICE_MSG` | [`closependingorderServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/closependingorderServices.ts), [`invServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/invServices.ts) |

*(Audit note: `ORDER_BOOKING_EMAIL_TO_ADMIN` and `ADMIN_CANCEL_ORDER` exist as inactive rows in `emailConfiguration` with zero callers in `backend/src/services/` on the existing website.)*

---

## 2. Actual Recipients Discovered from Source Code
- **Public Customer Creation**: Optional customer email supplied at booking time (`cleanEmail`), resolved dynamically without hardcoding.
- **Company Booking Creation**: Registered `user.email` for direct trips (`needEmail !== false`), or dynamic `managerEmail` list when manager approval is required.
- **Fleet Admin Confirmation**: Registered `user.email` (booking owner) and assigned `driver.driverEmail`.
- **Fleet Admin Cancellation**: Registered `booking.user.email` (when `Company.needEmail !== false`).

---

## 3. Existing Email Template Names & Subjects
Preserved unmodified in `demodb.emailConfiguration` and `notificationService.ts`:
- `PUBLIC_BOOKING_CONFIRMATION`: `"FleetFlow Ride Request Received: Booking #<bookingCode>"`
- `ORDER_BOOKING_EMAIL_TO_CLIENT`: `"Order booking request created. Order #: ###OrderNumber### - ###FleetName###"`
- `MANAGER_ALERT`: `"Requested Manager Approval: ###BookingNumber### with Gracecabs.com"`
- `BOOKING_AUTOAPPROVE_EMAIL_TO_CLIENT`: `"Order booking request created. Order #: ###OrderNumber### - ###FleetName###"`
- `BOOKING_AUTOAPPROVE_EMAIL_TO_MANAGER`: `"Booking Autoapproved. Order #: ###OrderNumber### - ###FleetName###"`
- `ManagerCancelBooking`: `"Booking Cancelled By Manager: ###BookingNumber### "`
- `ORDER_CONFIRMATION_NOTIF`: `"Your booking request has been confirmed. Order #: ####OrderNumber### - ###FleetName###"`
- `ORDER_CONFIRMATION_DRIVER`: `"Order booking request created. Order #: ###OrderNumber### - ###FleetName###"`
- `ORDER_CANCEL_EMAIL_TO_CLIENT`: `"The Order #: ###OrderNumber### has been cancelled - ###FleetName###"`

---

## 4. Backend & Frontend Files Inspected
- **Website Frontend (Read-Only)**: [`PublicBookingWizard.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/components/PublicSite/PublicBookingWizard.tsx), [`UserInvoice.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Users/UserInvoice.tsx), [`MyorderDetails.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Users/BookingHistory/MyorderDetails.tsx), [`ConfirmPending.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Users/List/ConfirmPending.tsx), [`viewConfrimPendingList.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Orders/view/viewConfrimPendingList.tsx)
- **Backend Routes, Middleware & Services**: [`publicBookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts), [`customerPublicServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/customerPublicServices.ts), [`customerAuthMiddleware.ts`](file:///d:/demobooking/demo-bookings/backend/src/middleware/customerAuthMiddleware.ts), [`empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts), [`vendorServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/vendorServices.ts), [`bookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/bookingServices.ts), [`emailConfServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/emailConfServices.ts), [`notificationService.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/notificationService.ts), [`closependingorderServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/closependingorderServices.ts), [`invServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/invServices.ts), [`appCreateBookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/appServices/appCreateBookingServices.ts), [`tenantMiddleware.ts`](file:///d:/demobooking/demo-bookings/backend/src/middleware/tenantMiddleware.ts)
- **Mobile Files Inspected & Aligned**: [`company/book.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/company/book.tsx), [`public-flow/booking-details.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/booking-details.tsx), [`public-flow/confirm.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/confirm.tsx), [`publicBookingService.ts`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/services/publicBookingService.ts), [`companyBookingService.ts`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/services/companyBookingService.ts)

---

## 5. Files Modified & Backup Locations

### Pre-Edit Backups Created
Stored in [`cabz-customer-mobile/docs/backend_backups/email_parity_pre_edit/`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/docs/backend_backups/email_parity_pre_edit):
- `publicBookingServices.ts.bak` (`51,645` bytes)
- `empServices.ts.bak` (`99,738` bytes)
- `vendorServices.ts.bak` (`48,333` bytes)
- `bookingServices.ts.bak` (`184,873` bytes)

### Minimal Additive Changes Applied
1. [`backend/src/services/publicBookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/publicBookingServices.ts): In `createPublicBooking`, when `customerEmail` is omitted (`undefined`) by an authenticated OTP Customer JWT (`req.isCustomer && req.customerEmail`), resolves `(req as any).customerEmail` so repeat bookings trigger `PUBLIC_BOOKING_CONFIRMATION` while keeping explicit empty string blank.
2. [`backend/src/services/empServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/empServices.ts): Propagated `tenantId: booking.tenantId` into `sendEmailFromTemplate` (`sendBookingEmailToUser`, `sendBookingEmailToUserAuto`, `sendEmailForDanManager`, `sendEmailForDanManagerFromMob`, `confirmBookingByManager`, `rejectBookingByManager`, `autoApproveIfNoAction`), used `effectiveUserId` in `createBookingForWeb` email dispatch, and normalized pickup location fallback so `Airport` / `Railway station` emails never render `null`.
3. [`backend/src/services/vendorServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/vendorServices.ts): Propagated `tenantId: booking.tenantId` and clean pickup fallback into `ORDER_CONFIRMATION_NOTIF` and `ORDER_CONFIRMATION_DRIVER` calls inside `confirmBooking`, `confirmBookingforWeb`, and driver assignment notifications.
4. [`backend/src/services/bookingServices.ts`](file:///d:/demobooking/demo-bookings/backend/src/services/bookingServices.ts): Propagated `tenantId: booking.tenantId` and clean pickup fallback into `ORDER_CANCEL_EMAIL_TO_CLIENT` inside `cancelBooking`.
5. [`cabz-customer-mobile/app/company/book.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/company/book.tsx): Fixed `getFutureTimeDefaults()` to use local calendar date instead of UTC `toISOString().split('T')[0]` (preventing `00:00–05:30 IST` past-date skew that suppressed `ORDER_BOOKING_EMAIL_TO_CLIENT`), and gated `managerEmail`/`managerUserId`/`costCenter` behind `requireManagerApproval` to match [`UserInvoice.tsx`](file:///d:/demobooking/demo-bookings/frontend/src/SuperAdmin/pages/Users/UserInvoice.tsx).
6. [`cabz-customer-mobile/app/public-flow/booking-details.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/booking-details.tsx) & [`confirm.tsx`](file:///d:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/confirm.tsx): Synced optional customer email from hydrated `PublicAuthContext` profile (`customer?.email`) without overriding an intentionally blank value.

---

## 6. Mobile Booking Notification Integration Details
- **Public Customer Channel**: Website (`POST /api/public/booking/create`) and Mobile (`POST /api/public/customer/bookings`) execute the exact same `publicBookingServices.ts:createPublicBooking` handler, guaranteeing shared validation, idempotency, rate snapshotting, and `PUBLIC_BOOKING_CONFIRMATION` dispatch without creating a second email service.
- **Company User Channel**: Mobile calls Website's `POST /api/emp/createBookingForWeb` (`empServices.ts:createBookingForWeb`) with aligned local/IST `bookingDate`, `needEmail` / `managerApproval` semantics, and `X-Tenant-ID`, guaranteeing identical `ORDER_BOOKING_EMAIL_TO_CLIENT` / `MANAGER_ALERT` / confirmation / cancellation dispatch.

---

## 7. Public Customer Email Test Results
Verified via [`verify_email_parity.js`](file:///C:/Users/PCS/.gemini/antigravity/brain/e18f1677-ec07-45c1-84e5-b7be80bc79a7/scratch/verify_email_parity.js) using an isolated backend worker (`127.0.0.1:5056`) connected to a local in-process SMTP capture server (`127.0.0.1:2526` — zero external emails delivered) and live `localhost:5000` validation:
- **Website Public Booking (`#202612010031`)**: Captured `1` email from `"CABZ Platform <traveldesk@gracecabs.com>"` to `"qa.web.public@cabzfleetops.in"`, Subject `"FleetFlow Ride Request Received: Booking #202612010031"`.
- **Mobile OTP Public Booking (`#202612010032`)**: Captured `1` email from `"CABZ Platform <traveldesk@gracecabs.com>"` to `"qa.mob.public@cabzfleetops.in"`, Subject `"FleetFlow Ride Request Received: Booking #202612010032"`.
- **Mobile OTP Repeat Booking without `verificationToken` or `customerEmail` in body (`#202612010033`)**: Resolved JWT email `"qa.mob.public@cabzfleetops.in"`, captured `1` email, Subject `"FleetFlow Ride Request Received: Booking #202612010033"`.
- **Live Port `5000` Repeat Booking (`#202612010039`, synthetic `test-live5000@cabzfleetops.in`)**: Logged `PUBLIC_BOOKING_CONFIRMATION` (`MOCK`) in `demodb.notification_logs`.

---

## 8. Company User Email Test Results
Tested on `Apex Corporate Services 729958` / `Trial Express 729958` (`passenger.729958@cabzfleetops.in`) over local SMTP wire capture:
- **Website Company `Local city use` (`#202612010034`)**: `1` email, `From="Trial Express 729958 <traveldesk@gracecabs.com>"`, `Subject="Order booking request created. Order #: 202612010034 - Trial Express 729958"`.
- **Mobile Company across all 4 website trip types**:
  - `Local city use` (`#202612010035`): `1` email, normalized subject/header parity matched Website `#202612010034` identically.
  - `Outstation` (`#202612010036`): `1` email, `"Order booking request created. Order #: 202612010036 - Trial Express 729958"`.
  - `Airport` (`#202612010037`): `1` email, clean pickup rendering (zero `null` literals).
  - `Railway station` (`#202612010038`): `1` email, clean pickup rendering (zero `null` literals).

---

## 9. Booking Confirmation & Cancellation Notification Results
- **Fleet Admin Confirmation (`PATCH /api/vendor/confirmBookingforWeb`)**:
  - Confirmed Website Company `#202612010034` and Mobile Company `#202612010035` with assigned driver `Suresh Pilot` (`suresh.729958@cabzfleetops.in`).
  - Each confirmation delivered exactly `2` emails: `ORDER_CONFIRMATION_NOTIF` (`Your booking request has been confirmed. Order #: #<code > - Trial Express 729958`) to `passenger.729958@cabzfleetops.in`, and `ORDER_CONFIRMATION_DRIVER` to `suresh.729958@cabzfleetops.in`.
- **Fleet Admin Cancellation (`PUT /api/order/cancelBooking`)**:
  - Cancelled Mobile Company `#202612010036`; delivered exactly `1` email (`ORDER_CANCEL_EMAIL_TO_CLIENT`: `"The Order #: 202612010036 has been cancelled - Trial Express 729958"`) to `passenger.729958@cabzfleetops.in`.
- **Cross-Tenant Isolation**: Attempting cancellation of `#202612010035` (`Trial Express 729958`) using `fleet.trial.085673@cabzfleetops.in` (`Trial Express 085673`) returned `HTTP 403` and triggered `0` emails.

---

## 10. Duplicate Email Verification
- All 13 SMTP capture assertions verified exact recipient counts after a trailing settling wait (`1` email per create/repeat/cancel event, `2` emails — `1` client + `1` driver — per confirmation). Zero duplicate emails occurred in any workflow.

---

## 11. Website Regression & Build Results
- **TypeScript & Config Checks (Post-Final Edit)**:
  - `backend`: `npx tsc --noEmit` -> `BACKEND_TSC_EXIT=0`
  - `cabz-customer-mobile`: `npx tsc --noEmit` -> `MOBILE_TSC_EXIT=0`; `npx expo config --json` -> `EXPO_CONFIG_EXIT=0`
  - `frontend`: `npx tsc --noEmit` -> `FRONTEND_TSC_EXIT=0`; `git status --short frontend` -> empty (zero modified website files)
- **Live Website Regression (`verify_web_regression.js`)**: Exited `0`, `WEBSITE_HOME_CABZ_BRAND: true`, `WEB_PAGE_ERRORS: 0 []`, and verified `/orders/confirmpending` renders new booking `#202612010039` cleanly.

---

## 12. Remaining Limitations
- Public bookings (`userId: null`) on both the existing website and mobile app currently send `PUBLIC_BOOKING_CONFIRMATION` on creation, while `vendorServices.ts` (`ORDER_CONFIRMATION_NOTIF`) and `bookingServices.ts` (`ORDER_CANCEL_EMAIL_TO_CLIENT`) send customer confirmation/cancellation emails only when `Booking.userId` resolves a `User.email` record (preserving existing website behavior unchanged).
- `ORDER_BOOKING_EMAIL_TO_ADMIN` and `ADMIN_CANCEL_ORDER` exist as seeded templates in `emailConfiguration` without active triggers in existing website booking services, so mobile parity matches the website by not introducing unconfigured admin emails.
- `testEmailSmsRecipientRoutingE2E` (`backend`) references historical table row counts; verification of this parity fix was performed dynamically via `verify_email_parity.js`, `verify_web_regression.js`, and compiler builds without mutating protected database seed counts.
