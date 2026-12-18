# CABZ Mobile App – Login Bug Fix & Complete Booking Workflow Validation Report

**Date:** December 1, 2026  
**Project Root:** `D:\demobooking\demo-bookings`  
**Mobile Project:** `D:\demobooking\demo-bookings\cabz-customer-mobile`  
**Backend Project:** `D:\demobooking\demo-bookings\backend`  
**Website Frontend:** `D:\demobooking\demo-bookings\frontend` *(Unmodified – zero changes confirmed via `git status --short frontend`)*  
**Security Redaction Notice:** All passwords, OTPs, and JWT bearer tokens are strictly omitted/redacted from this report.

---

## 1. Root Cause Analysis of Company Login Rejection

### Reported Issue
A newly created Company User (`subipcs@gmail.com`) received the official `USER_REGISTRATION_EMAIL_TO_USER` account creation email with company email, temporary password, and company portal URL (`zoho` fleet / `surya` company). Entering those credentials in the CABZ Mobile App (`POST /api/auth/userLogin`) produced:

> `"Administrators cannot log in through the customer/company portal."`

### Verified Root Cause in Live `demodb` & `backend/src/services/authServices.ts`
Inspection of MySQL `demodb` and `authServices.ts` revealed:
1. **Valid Company User Record Exists:**
   - `user.userId`: `88b5327d-e7ad-4718-83d3-87387ad48229`
   - `user.email`: `subipcs@gmail.com`
   - `user.role`: `'user'`, `status`: `'active'`, `isDeleted`: `false`, `isConfirmed`: `1`
   - `user.companyId`: `85c0e458-f6a4-4947-b816-b8f5742ee723` (`surya`), `user.tenantId`: `e07b2512-6cda-4d2b-851e-b72c59868a05` (`zoho`)
2. **Pre-Existing Employee Record Shared the Same Email:**
   - `employee.employeeId`: `fa7ae2ae-e947-4762-a106-36ddaf61f056`
   - `employee.email`: `subipcs@gmail.com`
   - `employee.role`: `'fleet_admin'`, `employee.tenantId`: `0f435868-8132-432d-ad5d-2e41933daace` (`jesss`)
3. **Faulty Lookup Order in `authServices.ts` (`userLogin` & `CompanyLogin`):**
   - `userLogin` previously queried `Employee.findOne({ where: { email } })` **first** and immediately returned HTTP `403` whenever an `employee` row existed for that email, **without ever checking `User` for an active non-admin company user account**.
   - `CompanyLogin` contained a similar premature `empUser` short-circuit before matching scoped non-admin `User` rows.

---

## 2. Backend Fix & Safety Controls Implemented

**Backup Created:** `cabz-customer-mobile/docs/backend_backups/company_login_fix_pre_edit/authServices.ts.bak`  
**Modified File:** [authServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/authServices.ts) (`userLogin` and `CompanyLogin`)

### Security & Authentication Guarantees
1. **Both Tables Evaluated Cleanly (`User` + `Employee`):**
   - `userLogin` fetches all non-deleted `User` rows matching `email` along with `Employee` for that `email`.
   - Filters for non-admin, non-driver `User` accounts associated with a `companyId` (`companyUsers`).
2. **Admin-Only Accounts Strictly Blocked (`HTTP 403`):**
   - If `companyUsers.length === 0` and the email belongs to an admin `Employee` (`superadmin`, `fleet_admin`, `admin`) or admin `User`, returns `HTTP 403`: `"Administrators cannot log in through the customer/company portal."`
3. **Strict Password Hash Separation for Dual-Role Emails:**
   - Authentication checks the password hash **only** against `activeCompanyUsers`.
   - If the entered password matches an `Employee` admin hash instead of a `User` hash, `userLogin` returns `HTTP 403` (`"Administrators cannot log in through the customer/company portal."`).
   - Otherwise, wrong password returns `HTTP 401` (`"Invalid email or password"`), and deactivated accounts return `HTTP 403`.
4. **Server-Side Tenant & Company Resolution:**
   - Resolves `Company`, `Tenant`, `managerApproval`, and `isManagerApprovalRequired` strictly on the server (`demodb`) and embeds `userId`, `roles`, `companyId`, `tenantId`, and `email` in the signed JWT.

---

## 3. Mobile Application Updates Implemented

- **Error Handling & Request Timeouts ([api.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/api.ts)):** Preserved `ApiError` HTTP status propagation and added user-friendly timeout (`AbortError`) and connectivity messages while keeping `API_CONFIG.BASE_URL` targeted at `http://192.168.1.11:5000` (with env override `EXPO_PUBLIC_API_URL`).
- **Duplicate Booking Protection ([confirm.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/public-flow/confirm.tsx), [book.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/company/book.tsx)):** Added `useRef` submission locks (`submittingRef`) alongside loading states to prevent rapid double-tap duplicate bookings.
- **Responsive Android Optimization:** See companion report [CABZ_MOBILE_RESPONSIVE_UI_REPORT.md](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/CABZ_MOBILE_RESPONSIVE_UI_REPORT.md) for all updated mobile UI files and Itel P40 (`360dp`) viewport screenshots.

---

## 4. Compilation Verification Results

All three TypeScript codebases passed compilation with zero errors after all final edits:

| Workspace | Command | Exit Code | Notes |
|---|---|---|---|
| Backend | `npx tsc --noEmit` | `0` (`BACKEND_TSC_EXIT=0`) | Verified post-fix |
| Mobile App | `npx tsc --noEmit` | `0` (`MOBILE_TSC_EXIT=0`) | Verified after final `history.tsx` modal fix |
| Mobile Config | `npx expo config --json` | `0` (`EXPO_CONFIG_EXIT=0`) | Valid Expo SDK 54 config |
| Website Frontend | `npx tsc --noEmit` | `0` (`FRONTEND_TSC_EXIT=0`) | `git status --short frontend` empty |

---

## 5. Customer OTP Login Test Results

Executed via automated E2E runner (`verify_mobile_full.ts`, `NODE_ENV=test`, `SMS_MOCK_MODE=true`, `EMAIL_MOCK_MODE=true` — **zero real SMS or emails sent**):

| Test Case | Endpoint | Result | Observed Output |
|---|---|---|---|
| Send OTP | `POST /api/public/booking/send-otp` | PASS (`200`) | Mock SMS mode verified; OTP record saved in `demodb.otp` |
| Verify OTP | `POST /api/public/booking/verify-otp` | PASS (`200`) | Short-lived verification token issued |
| Customer JWT Session | `POST /api/public/customer/session` | PASS (`200`) | Customer session created for `QA_Validation_Runner` |
| Profile Restore | `GET /api/public/customer/profile` | PASS (`200`) | Authenticated mobile profile returned |
| Logout & Re-Login | `POST /api/public/customer/logout` -> re-OTP | PASS (`200`) | Clean logout followed by fresh OTP re-authentication |

---

## 6. Company User Login Test Results

Tested against **live running backend (`http://192.168.1.11:5000`)**, **Android UI (`Resizable_Experimental` @ 360dp Itel P40)**, and **controlled dual-role controller verification**:

| Test Case | Target | Result | Observed Output |
|---|---|---|---|
| Authorized Company User (`passenger.085673@cabzfleetops.in`) | Live `:5000` + Android UI | PASS (`200`) | Resolved `Apex Corporate Services 085673` & fleet `Trial Express 085673` |
| Invalid Password | Live `:5000` | PASS (`401`) | `"Invalid email or password"` |
| Platform SuperAdmin (`subisha2002.m@gmail.com`) | Live `:5000` | PASS (`403`) | `"Administrators cannot log in through the customer/company portal."` |
| Fleet Admin (`fleet.trial.085673@cabzfleetops.in`) | Live `:5000` + Android UI | PASS (`403`) | `"Administrators cannot log in through the customer/company portal."` shown inline |
| Real Dual-Role Email (`subipcs@gmail.com`) w/ Wrong Password | Live `:5000` | PASS (`401`) | Reached `User` password verification cleanly instead of premature `403` |
| Dual-Role User + FleetAdmin Email w/ Company Password | Controller Verification | PASS (`200`) | Authorized `User` record authenticated with company & fleet context |
| Dual-Role Email w/ Admin Password | Controller Verification | PASS (`403`) | Admin password rejected on Company portal |
| Inactive Company User | Controller Verification | PASS (`403`) | `"Your corporate user account is inactive..."` |
| Company SEO Slug Login (`CompanyLogin`) Dual-Role | Controller Verification | PASS (`200`) | Scoped non-admin `User` prioritized cleanly |

*Note on legacy `backend/src/tests/testDriverConfirmAndCompanySeoLogin.ts`:* Executed pre-check; stopped at its legacy static assertion expecting `employee` table count `= 3` (`actual: 30` in live `demodb`). Live `:5000` and isolated `verify_mobile_full.ts` covered all company login scenarios dynamically without mutating baseline tables.

---

## 7. Public Customer Booking & Fleet Admin Confirm Pending Results

Executed under `NODE_ENV=test` with `EMAIL_MOCK_MODE=true` & `SMS_MOCK_MODE=true` using synthetic recipient `test-qa-customer@cabzfleetops.in`:

| Step | Observed Result |
|---|---|
| Fleet & Package Discovery | Loaded real active tariff package from `/api/public/booking/packages?slug=...` |
| Submit Public Booking | `POST /api/public/customer/bookings` returned `HTTP 201`, Booking Code `#202612010041` (`confirmStatus: '0'`) |
| Email Dispatch Safety | `[NotificationService: MOCK MODE]` logged `PUBLIC_BOOKING_CONFIRMATION` without external SMTP delivery |
| My Bookings & Track Sync | Booking `#202612010041` immediately visible in `GET /api/public/customer/rides` and `/rides/202612010041/track` |
| Fleet Admin Confirm Pending | Verified visible in `Trial Express 085673` Fleet Admin `GET /api/emp/getAllPendingBooking` |

---

## 8. Company User Booking & Fleet Admin Confirm Pending Results

| Step | Observed Result |
|---|---|
| Master Data Load | Loaded company active cities & vehicle types (`Sedan Standard`) + contracted package (`Standard 4hr/40km` - `₹1500` observed in UI) |
| Submit Corporate Booking | `POST /api/emp/createBookingForWeb` returned `HTTP 201`, Booking Code `#202612010042` (`confirmStatus: '0'`) |
| Email Dispatch Safety | `[EmailConfServices: MOCK MODE]` logged `ORDER_BOOKING_EMAIL_TO_CLIENT` without external SMTP delivery |
| Company History & UI Sync | Verified `#202612010042` visible in `GET /api/order/user/:userId/pending`, Android Company Dashboard, Orders list, and Booking Details modal |
| Fleet Admin Confirm Pending | Verified visible in `Trial Express 085673` Fleet Admin `GET /api/emp/getAllPendingBooking` |

---

## 9. Tenant & Role Isolation Security Validation

| Security Boundary Check | Endpoint Tested | Result |
|---|---|---|
| Customer JWT Blocked From Corporate Booking Route | `POST /api/emp/createBookingForWeb` | PASS (`403`) |
| Cross-Company Orders Read Blocked | `GET /api/order/user/{otherUserId}/all` | PASS (`403`) |
| Spoofed `X-Tenant-ID` Header Blocked | `GET /api/invoiceRoutes/user-order-stats/{userId}` | PASS (`403`) |
| Cross-Company `companyId` Spoofing on Booking Submit | `POST /api/emp/createBookingForWeb` | PASS (`403`) |
| Cross-Fleet Pending Booking Isolation | `GET /api/emp/getAllPendingBooking` (`Trial Express 729958`) | PASS (`0` leaked bookings; isolated `6` own rows) |

---

## 10. Final Parity & Data Integrity Declaration

- Zero `frontend/` website files modified.
- Zero database tables altered, reset, or deleted.
- Zero external customer SMS messages or external emails transmitted during validation runs.
- Existing `backend/src/services/authServices.ts` pre-edit backup retained safely.
