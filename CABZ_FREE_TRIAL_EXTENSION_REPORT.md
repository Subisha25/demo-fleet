# CABZ – Free Trial Extension Request System Verification Report

**Project Root:** `D:\demobooking\demo-bookings`  
**Workspaces:** `backend`, `frontend`, MySQL database `demodb`  
**Date:** 2026-12-07

---

## 1. Root Cause & System Findings

1. **Why Expired Free Trial Accounts Saw "Subscription Expired" Without Extension Option:**
   - Unpaid trial tenants whose 7-day trial expired (such as `zoho`, `e07b2512-6cda-4d2b-851e-b72c59868a05`, `status: PAST_DUE`, `planTier: null`, `trialStartDate: 2026-11-27`, `trialEndsAt: 2026-12-04`, zero paid `subscription_invoices`) were previously moved to `PAST_DUE` by subscription lifecycle evaluation.
   - `evaluateTenantSubscriptionLock` in `backend/src/middleware/subscriptionGuard.ts` only checked trial lifecycle inside `if (sub.status === 'TRIALING')` and fell through to Case D (`Subscription Expired`) with no `trialDetails` when `sub.status === 'PAST_DUE'`.
   - Consequently, `SubscriptionLockModal.tsx` evaluated `isTrialExpired === false`, hid the extension request UI, and displayed only paid renewal options.
2. **Additional Entitlement & UI Gaps Fixed:**
   - `quotaService.ts` (`isSubscriptionExpired`) omitted `PAST_DUE` checks.
   - `subscriptionGuard.ts` (`requireSubscriptionAccess`) and `frontend/src/utils/axiosInstance.ts` omitted `trialDetails`, `periodEnd`, and tenant metadata when emitting `403 SUBSCRIPTION_PAYMENT_REQUIRED` lock events.
   - Super Admin Dashboard (`Dashboard.tsx`) lacked the **Free Trial Extension Requests** management table, **View Details**, **Tenant ID**, **Current Plan**, and pre-confirmation **Current Expiry -> Approved Extension -> New Expiry** calculation preview.
   - `notificationService.ts` deduplicated repeat trial extension requests/approvals from the same tenant because `referenceId` shared `tenantId` instead of unique per-request `idempotencyKey`s.

---

## 2. Database Design & Reuse

Reused existing Sequelize models and MySQL tables in `demodb` (zero redundant tables created):
- **`tenants` (`Tenant`)**: Canonical fleet/tenant record and status (`TRIALING`, `PAST_DUE`, `ACTIVE`, `SUSPENDED`).
- **`tenant_subscriptions` (`TenantSubscription`)**: Authoritative entitlement fields (`status`, `planTier`, `trialStartDate`, `trialEndsAt`, `trialDurationDays`, `currentPeriodStart`, `currentPeriodEnd`, `trialExtensionHistory`).
- **`trial_extension_requests` (`TrialExtensionRequest`)**: Stores `requestId`, `tenantId`, `requestedDays`, `approvedDays`, `reason`, `status` (`PENDING | APPROVED | REJECTED`), `requestedAt`, `reviewedBy`, `reviewedAt`, `previousExpiry`, `newExpiry`, `extensionType`, `adminNotes`.
- **`subscription_invoices` (`SubscriptionInvoice`)**: Used to distinguish paid plans from unpaid free-trial accounts accurately.

---

## 3. Implemented Backend Changes

| File | Summary of Changes |
|---|---|
| `backend/src/config/config.ts` | Added configurable trial extension policy limits (`config.trial.extensionMinDays = 1`, `extensionMaxDays` default `60` via `TRIAL_EXTENSION_MAX_DAYS`, `defaultRequestDays` default `7`). |
| `backend/src/middleware/subscriptionGuard.ts` | Updated `evaluateTenantSubscriptionLock` to recognize trial-origin `TRIALING` / unpaid `PAST_DUE` / unpaid `SUSPENDED` subscriptions and return `lockReason: 'TRIAL_EXPIRED'`, `tenantName`, `tenantId`, policy bounds, and full `trialDetails` (including `latestExtensionRequest`, `pendingExtensionRequest`, `canRequestTrialExtension`). Forwarded these fields in `requireSubscriptionAccess` `403` JSON responses. |
| `backend/src/services/quotaService.ts` | Updated `isSubscriptionExpired(sub)` to treat `PAST_DUE` consistently as expired across quota middleware checks. |
| `backend/src/services/subscriptionLifecycleService.ts` | Prevented paid-dunning lifecycle pass from misclassifying free-trial `TRIALING` accounts without a paid `planTier`. |
| `backend/src/services/trialExtensionService.ts` | Hardened `requestTrialExtension` (role check blocking corporate end-users `403`, optional `requestedDays` defaulting cleanly to `7` when omitted, strict `1..policyMaxDays` validation, duplicate `PENDING` prevention `400`), `getSuperAdminTrialExtensionRequests` (enriched with `tenantName`, `tenantId`, `currentPlan`, `currentTrialExpiry`, `subscriptionStatus`, `PENDING`-first ordering), `approveTrialExtensionRequest` (row-locked DB transaction preventing double-approval, exact calculation `newExpiry = previousExpiry + approvedDays * 24h`, sync of `TenantSubscription` + `Tenant` statuses, reactivation **only** when `newExpiry > now`, SuperAdmin attribution via `resolveReviewerLabel`), `rejectTrialExtensionRequest` (transactional rejection requiring reason, subscription untouched), and unique per-request `idempotencyKey`s for notifications. |

---

## 4. Frontend Changes

| File | Summary of Changes |
|---|---|
| `frontend/src/utils/axiosInstance.ts` | Forwarded `tenantId`, `tenantName`, `policyMinDays`, `policyMaxDays`, `periodEnd`, and `trialDetails` in `fleetflow:subscription_required` lock events. |
| `frontend/src/routes/PrivateRoutes.tsx` & `frontend/src/App.tsx` | Passed `tenantName`, `policyMinDays`, and `policyMaxDays` props through to `SubscriptionLockModal`. |
| `frontend/src/components/SubscriptionLockModal.tsx` | Preserved all existing plan cards, Monthly/Annual toggle, GST/pricing breakdown, payment activation, and Sign Out button. Added clearly visible **Request Free Trial Extension** action, compact modal form displaying **Tenant Name**, **Current Plan**, **Current Trial Expiry Date**, **Current Subscription Status**, required **Request Reason**, optional **Requested Extension Days** (`1..policyMaxDays`), **Submit Extension Request** button, **Pending** status card, and **Rejected** status banner with rejection reason. |
| `frontend/src/components/TrialExtensionRequestsPanel.tsx` *(created)* | Shared Super Admin requests panel displaying **Tenant Name**, **Tenant ID**, **Current Plan**, **Current Trial Expiry Date**, **Request Date**, **Reason**, **Requested Days**, **Request Status**, plus **View Details**, **Approve**, and **Reject** actions. Approve modal validates policy days and displays live **Current expiry -> Approved extension -> New expiry** calculation preview before confirmation (plus past-expiry warning if still expired). |
| `frontend/src/SuperAdmin/pages/Dashboard/Dashboard.tsx` | Mounted `<TrialExtensionRequestsPanel />` in the Super Admin view (`isSuperAdmin && !isDemo`) directly on `/dashboard`. |
| `frontend/src/SuperAdmin/pages/Tenants/FreeTrialManagement.tsx` | Reused `<TrialExtensionRequestsPanel hideContainerCard />` on Tab 1 (`Trial Extension Requests`) for consistent View Details, Tenant ID, Current Plan, and Approve expiry preview without duplicate table logic. |

---

## 5. Verification, Entitlement, Email & Regression Results (Post-Cleanup)

### A. Free Trial Extension Security & Lifecycle Suite (`verify_trial_extension_workflow.ts`)
Executed after final edits and after Task 1 database cleanup under `NODE_ENV=test`, `EMAIL_MOCK_MODE=true`, `SMS_MOCK_MODE=true`, `NOTIFICATION_MOCK_MODE=true`:
- `ALL_TRIAL_EXTENSION_TESTS_PASSED=true` (`0` failures):
  - **Existing `zoho` Tenant Lock Status Check (Read-Only)**: `GET /api/tenants/current/subscription-lock-status` returned HTTP `200`, `isLocked: true`, `lockReason: 'TRIAL_EXPIRED'`, `subscriptionStatus: 'TRIAL_EXPIRED'`, `tenantName: 'zoho'`, `trialDetails.canRequestTrialExtension: true`.
  - **1. Active Free Trial**: Returns `isLocked: false`, `TRIAL_ACTIVE`, and protected operational endpoints return `200`.
  - **2. Expired Free Trial (`PAST_DUE` / `04 Dec 2026`)**: Returns `isLocked: true`, `TRIAL_EXPIRED`, `isSubscriptionExpired === true`, and `canRequestTrialExtension === true`.
  - **3. Request Submission & Validation**: Rejects non-admin users (`403`), short reasons (`400`), out-of-policy days (`400`), and duplicate pending requests (`400`); accepts optional omitted `requestedDays` (defaults to `7`), saves `PENDING`, and logs SuperAdmin notification (`TRIAL_EXTENSION_REQUESTED_SUPERADMIN`).
  - **4. Pending Isolation & RBAC**: Pending request keeps `isLocked === true`; cross-tenant history check isolates per tenant; non-SuperAdmin calls to admin list/approve/reject all return `403`.
  - **5. Rejection Workflow**: Empty reason rejected (`400`); valid rejection updates status to `REJECTED`, keeps subscription locked, exposes rejection reason to tenant, and logs `TRIAL_EXTENSION_REJECTED` email.
  - **6. Approval Expiry Calculation & Double-Approve Block**: Approving `15` days on `04 Dec 2026` extended `previousExpiry` (`2026-12-04T00:00:00.000Z`) to exact `newExpiry` (`2026-12-19T00:00:00.000Z`), recorded `reviewedBy`, updated `TenantSubscription` & `Tenant` to `TRIALING`, blocked repeat approval (`400`), dispatched `TRIAL_EXTENSION_APPROVED` email without deduplication drop, and immediately unlocked tenant (`isLocked: false`, `TRIAL_ACTIVE`).
  - **7. Re-Expiry, Valid-Only Guard & Paid Plan Continuity**: Advancing expiry back into the past locked access again; insufficient extension (`newExpiry <= now`) kept access locked (`accessRestored: false`); paid `PRO` invoice + `ACTIVE` status unlocked cleanly (`ACTIVE_PAID`).

### B. Post-Cleanup Regression & Build Checks
- `verify_post_cleanup_regression.ts`: `POST_CLEANUP_REGRESSION_PASSED=true` (`zoho` intact, SuperAdmin trial overview shows strictly `zoho`, company login + fleet/tax isolation + cross-fleet edit blocking verified).
- **TypeScript (`npx tsc --noEmit`)**: `BACKEND_TSC_EXIT=0`, `FRONTEND_TSC_EXIT=0`.
- **Remaining Issue / Scope Note**: Legacy scratch suite `verify_login_and_tax_isolation.ts` fails post-cleanup at line 67 (`Cannot read properties of null (reading 'tenantId')`) because it queried deleted test tenant `Trial Express 085673` removed during approved Task 1 cleanup; post-cleanup coverage was verified via `verify_post_cleanup_regression.ts`. Live interactive UI rendering on `:3000` was not verified in Chrome because remote Chrome DevTools (`DevToolsActivePort`) was unavailable on host.
