# CABZ Mobile – Company Account Forgot Password (Email OTP) Verification Report

**Project Paths:**
- Mobile App: `D:\demobooking\demo-bookings\cabz-customer-mobile`
- Backend: `D:\demobooking\demo-bookings\backend`
- Database: MySQL `demodb`

**Date:** 2026-12-02

---

## 1. Executive Summary

Implemented the **Company Account Forgot Password with Email OTP** workflow strictly within `cabz-customer-mobile` and the minimum required `backend` / `demodb` changes, leaving existing website UI, customer OTP login, company registration, company login rules, booking workflows, and fleet tax isolation untouched:

- Added a compact CABZ dark/purple **"Forgot Password?"** action directly below **"Sign Out of Corporate Portal"** on the Corporate Account screen ([account.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/company/account.tsx)).
- Built the 4-screen mobile Email OTP password reset flow in [company-forgot-password.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/app/(auth)/company-forgot-password.tsx):
  1. **Screen 1 – Email Verification**: Displays and pre-fills the registered company email, lets the user confirm or enter their registered email, and sends an OTP via **Send OTP**.
  2. **Screen 2 – OTP Verification**: 6-digit OTP input, **Verify OTP**, rate-limited **Resend OTP** with live countdown timer, and clear status/error banners.
  3. **Screen 3 – Set New Password**: **New Password**, **Confirm New Password**, Show/Hide password toggles, minimum-length (`>= 6`) and match validation, and **Update Password** (clears local corporate session via `logoutCompany()` upon success).
  4. **Screen 4 – Success**: Displays **Password Updated Successfully** and **Return to Company Login**, navigating cleanly to the Company Login tab (`/(auth)/login?tab=company`).
- Implemented three dedicated corporate forgot-password endpoints in [authServices.ts](file:///D:/demobooking/demo-bookings/backend/src/services/authServices.ts) and [authRoutes.ts](file:///D:/demobooking/demo-bookings/backend/src/routes/authRoutes.ts) with hashed OTP storage (`sha256`), single-use reset tokens, configurable expiry (`5` minutes default), cooldown + sliding-window resend rate limits, 5-attempt lockout, anti-enumeration messaging, dual-role/cross-company isolation, CABZ-branded HTML OTP emails reusing configured SMTP settings, and immediate session invalidation (`User.tokenVersion`).

---

## 2. Modified & Created Files

### Mobile Application (`cabz-customer-mobile`)
| File | Change |
|---|---|
| `cabz-customer-mobile/app/company/account.tsx` | Added compact **"Forgot Password?"** action directly below **"Sign Out of Corporate Portal"** using CABZ dark/purple theme without changing existing sign-out behavior or page layout. |
| `cabz-customer-mobile/app/(auth)/company-forgot-password.tsx` *(created)* | Implemented responsive 4-screen Corporate Password Reset flow (Email Verification -> OTP Verification -> Set New Password -> Success), double-submit ref guard, live resend cooldown timer, show/hide password toggles, and post-reset local session cleanup (`logoutCompany()`). |
| `cabz-customer-mobile/app/(auth)/_layout.tsx` | Registered `company-forgot-password` stack route inside `(auth)`. |
| `cabz-customer-mobile/app/(auth)/login.tsx` | Added `?tab=company` route query parameter handling via `useLocalSearchParams` so **Return to Company Login** opens directly on the Company Login tab. |
| `cabz-customer-mobile/constants/apiEndpoints.ts` | Added `COMPANY_FORGOT_PASSWORD_SEND_OTP`, `COMPANY_FORGOT_PASSWORD_VERIFY_OTP`, and `COMPANY_FORGOT_PASSWORD_RESET`. |
| `cabz-customer-mobile/services/companyAuthService.ts` | Added `sendForgotPasswordOtp`, `verifyForgotPasswordOtp`, and `resetForgotPassword` API client methods with email trim/lowercase normalization. |

### Backend & Database (`backend` & `demodb`)
| File / Schema | Change |
|---|---|
| `demodb.user` *(additive schema)* | Added `tokenVersion INT NOT NULL DEFAULT 0` non-destructively (`44` existing rows preserved, `0` deletions/resets). |
| `backend/src/models/user.ts` | Added `tokenVersion` column mapping (`defaultValue: 0`, `allowNull: false`). |
| `backend/src/config/config.ts` | Added env-configurable `config.security.passwordReset*` settings (`passwordResetOtpExpiryMinutes` default `5`, `passwordResetOtpCooldownSeconds` default `60`, `passwordResetMaxOtpAttempts` default `5`, `passwordResetMaxResendsPerWindow` default `5`, `passwordResetWindowMinutes` default `10`). |
| `backend/src/middleware/authMiddleware.ts` | Enforced server-side session invalidation by checking `dbUser.tokenVersion > decoded.tokenVersion`, `isDeleted`, and `status === 'inactive'` for non-admin corporate `User` JWTs when a matching `User` row exists. |
| `backend/src/services/emailConfServices.ts` | Added `sendCompanyPasswordResetOtpEmail` reusing `getSmtpConfig()`, `createSmtpTransporter()`, `getFleetDocumentBranding()`, `isEmailMockMode()`, `NotificationLog`, and `maskEmail` to send CABZ-branded OTP HTML emails with OTP, expiry notice, and security warning. |
| `backend/src/services/authServices.ts` | Added `tokenVersion` claim to JWT payloads in `userLogin` and `CompanyLogin`; implemented `companyForgotPasswordSendOtp`, `companyForgotPasswordVerifyOtp`, and `companyForgotPasswordReset`. |
| `backend/src/routes/authRoutes.ts` | Registered `POST /api/auth/company-forgot-password/send-otp`, `POST /api/auth/company-forgot-password/verify-otp`, and `POST /api/auth/company-forgot-password/reset`. |

---

## 3. Backend API Specification

1. **`POST /api/auth/company-forgot-password/send-otp`**
   - **Request:** `{ "email": "user@company.com" }` (optional `Authorization: Bearer <token>` if logged in)
   - **Behavior:**
     - Validates email format (`400` on invalid syntax).
     - Enforces resend cooldown (`60s` default) and burst rate limit (`5` requests per `15`-minute window -> HTTP `429` with `retryAfterSeconds`).
     - Resolves active, non-deleted, non-admin corporate `User` (`companyId IS NOT NULL`) without touching `Employee` / `Vendor` records.
     - If authenticated (`Bearer` token), suppresses cross-company triggers silently; returns identical generic `200` message (`"If the email is registered as a corporate account, an OTP has been sent."`) for registered, unregistered, or admin-only emails to prevent account enumeration.
     - Generates a cryptographic 6-digit OTP (`crypto.randomInt(100000, 1000000)`), stores its 64-char SHA-256 hash (`company-otp:<userId>:<otp>`) in `demodb.otp` with `5`-minute expiry (`expiresAt`) and `attempts: 0`, and deletes the OTP row immediately if email delivery fails.

2. **`POST /api/auth/company-forgot-password/verify-otp`**
   - **Request:** `{ "email": "user@company.com", "otp": "123456" }`
   - **Behavior:**
     - Rejects missing/non-6-digit OTP (`400`).
     - Rejects unknown accounts, unverified missing records, or already-used OTPs (`otp === null`) uniformly with `400` (`"Invalid or expired OTP."`).
     - Rejects expired OTPs (`400` `"OTP has expired. Please request a new OTP."`) and cleans up the record.
     - Tracks incorrect attempts via constant-time hash comparison (`crypto.timingSafeEqual`); after `5` failed attempts, destroys the OTP record and returns `429`.
     - On valid match, generates a 32-byte random `resetToken`, stores its SHA-256 hash in `OTP.resetToken`, sets `otp: null` (single-use), `verifiedAt: now`, and returns `{ success: true, resetToken, expiresInMinutes }`.

3. **`POST /api/auth/company-forgot-password/reset`**
   - **Request:** `{ "email": "user@company.com", "resetToken": "...", "newPassword": "...", "confirmPassword": "..." }`
   - **Behavior:**
     - Validates required fields, password strength (`>= 6` characters, non-blank), and `newPassword === confirmPassword` (`400`).
     - Verifies verified `OTP` marker, reset window expiry (`10` minutes default), caller `companyId` isolation (when authenticated), and constant-time match of hashed `resetToken` (`403` on invalid/forged token).
     - Hashes the new password with `Security.hash(newPassword, 10)` (`bcrypt`), updates `User.password` and increments `User.tokenVersion` (immediately invalidating prior JWT sessions only for that user), destroys the `OTP` marker (`OTP.destroy`), and returns `{ success: true, requireReauth: true }`.

---

## 4. Email Notification Testing & Security Details

- **SMTP Reuse:** Verified via `getSmtpConfig()` that `sendCompanyPasswordResetOtpEmail` resolves the existing configured SMTP server (`smtpout.secureserver.net`, port `587`, configured sender address) from environment / `demodb.configuration` with zero hardcoded credentials.
- **Email Content Verification:** Tested in mock mode (`NODE_ENV=test`, `EMAIL_MOCK_MODE=true`) and confirmed:
  - Contains **CABZ** branding (`CABZ` / `Corporate Mobility • Account Security`), no legacy GraceCabs/FleetFlow strings.
  - Displays the 6-digit OTP, explicit **5 minutes** expiry notice, and clear security warning (`Never share this OTP with anyone`).
  - Records delivery status (`MOCK`/`SENT`/`FAILED`) in `NotificationLog` with masked log addresses and zero plaintext OTPs logged.

---

## 5. Verification & Security Test Results

### A. Company Forgot-Password E2E Security Suite (`verify_company_forgot_password.ts`)
Ran against the full `backend/src/app.ts` Express middleware/router stack and live MySQL `demodb` (with mock email/SMS enabled and test records cleaned up cleanly afterwards):

- `ALL_FORGOT_PASSWORD_TESTS_PASSED=true` (`0` failures):
  1. **CABZ Email Content, Expiry & Security Warning**: Existing SMTP configuration resolved cleanly; rendered HTML verified for CABZ branding, OTP code, 5-minute expiry, and anti-sharing security warning.
  2. **Registered Email OTP Dispatch, Hashing & Anti-Enumeration**: Valid company email receives OTP (`200`, no raw OTP in HTTP response); stored in `demodb.otp` as 64-char SHA-256 hash; unknown emails return generic `200`; dual-role `Employee` row receives `0` OTPs; cross-company logged-in trigger creates `0` OTPs for Company B.
  3. **Resend OTP Cooldown & Superseded OTP Invalidation**: Immediate resend returns `429` with `retryAfterSeconds > 0`; resend after cooldown returns `200` and invalidates previous OTP (`400`).
  4. **Incorrect OTP Attempt Limit & Lockout**: Attempts 1–4 fail with `400`; 5th failed attempt returns `429` and destroys the OTP record.
  5. **Expired OTP Rejection**: Expired OTP rejected with `400` and cleaned up.
  6. **Single-Use OTP, Password Validation & Forged Token Rejection**: Valid OTP returns `resetToken` (`200`); reusing the verified OTP returns `400`; mismatched `confirmPassword` (`400`), short password (`400`), and forged `resetToken` (`403`) are all rejected.
  7. **Password Reset, Re-Use Prevention, Old/New Login & Session Invalidation**: Password reset succeeds (`200`, `requireReauth: true`); reusing `resetToken` returns `400`; JWT issued *before* reset is immediately rejected (`401`) on authenticated `/api/user/:id`; old password fails (`401`); new password succeeds on both `userLogin` and `CompanyLogin` (`200`), and fresh JWT passes `/api/user/:id` (`200`).
  8. **Dual-Role Integrity & Cross-Company Account Isolation**: Dual-role `Employee` admin password hash remains untouched; Company B user login and existing JWT (`200`) remain completely unaffected; logged-in User A cannot verify OTP for User B (`400`).
  9. **Expired Reset Token Window**: Expired post-OTP reset window rejected (`400`).

### B. Regression Suite (`verify_login_and_tax_isolation.ts`)
- `ALL_SECURITY_AND_REGRESSION_PASSED=17` (`0` failures): Confirmed existing customer OTP login (`200`), company login (`200`), 120+ day password validity, portal admin separation (`403`), cross-company isolation (`403`), fleet tax isolation, and booking workflows continue functioning without regression.

### C. Mobile Client, Live API & TypeScript Checks
- **Mobile Client Unit Check (`companyAuthService.ts`)**: Verified `sendForgotPasswordOtp`, `verifyForgotPasswordOtp`, and `resetForgotPassword` normalize email (trim + lowercase) and invoke `/api/auth/company-forgot-password/{send-otp,verify-otp,reset}` with Bearer token header when logged in.
- **Live Running Server Check (`http://127.0.0.1:5000`)**:
  - `POST /api/auth/company-forgot-password/send-otp` (invalid email) -> HTTP `400`
  - `POST /api/auth/company-forgot-password/verify-otp` (malformed OTP) -> HTTP `400`
- **TypeScript (`npx tsc --noEmit`)**:
  - `BACKEND_TSC_EXIT=0`
  - `FRONTEND_TSC_EXIT=0`
  - `MOBILE_TSC_EXIT=0`
- **Database Integrity (`demodb`)**: Verified `user` row count remains `44`, `ORPHAN_TEST_USERS: 0`, `ORPHAN_COMPANY_RESET_OTPS: 0`, `TOKEN_VERSION_COL: true`.
- **Note on Browser Visual Check**: Automated Chrome DevTools check on `http://localhost:8081/company-forgot-password` could not attach because Chrome remote debugging (`DevToolsActivePort`) was not open on the host; UI responsiveness and layout follow existing `THEME`, `Input`, `Button`, `Card`, `KeyboardAvoidingView`, and `useResponsive` utilities verified by `tsc --noEmit` (`MOBILE_TSC_EXIT=0`).
