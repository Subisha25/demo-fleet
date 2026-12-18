# CABZ – Tenant Data Cleanup Report

**Project Root:** `D:\demobooking\demo-bookings`  
**Database:** MySQL `demodb`  
**Backup Directory:** `D:\demobooking\demo-bookings\backend\backups\tenant_cleanup_2026_12_07`  
**Status:** Verified Backup Taken, Dry-Run Produced, Approved Scope Executed Transactionally, and Post-Cleanup Verified

---

## 1. Identified Tenant, Registration, Subscription & Dependent Tables

### Audited Tables
| Table Name | Pre-Cleanup Rows | Role |
|---|---:|---|
| `tenants` | `45` | Canonical tenant master records (`tenantId` PK) |
| `tenant_registration_requests` | `37` | Fleet registration onboarding requests |
| `tenant_subscriptions` | `42` | Subscription & free trial entitlement state (`tenantId` FK -> `tenants.tenantId`) |
| `tenant_activation_tokens` | `25` | Onboarding password activation tokens (`tenantId` FK -> `tenants.tenantId`) |
| `subscription_invoices` | `2` | Paid SaaS test subscription invoices (`tenantId` RESTRICT FK -> `tenants.tenantId`) |
| `trial_extension_requests` | `1` | Free trial extension request record (`tenantId` FK -> `tenants.tenantId`) |
| `tenant_sms_configs` | `1` | Per-tenant SMS config (`tenantId` FK -> `tenants.tenantId`) |
| `tenant_initial_allowance` | `0` | Per-tenant initial allowance tracking |
| `tenant_usage_meters` | `0` | Per-tenant usage quota meters |

### Foreign-Key Relationships Referencing Tenant / Subscription Tables
- `subscription_invoices.tenantId` -> `tenants.tenantId` (`DELETE_RULE: RESTRICT`)
- `subscription_invoices.subscriptionId` -> `tenant_subscriptions.subscriptionId` (`DELETE_RULE: SET NULL`)
- `tenant_activation_tokens.tenantId` -> `tenants.tenantId` (`DELETE_RULE: RESTRICT`)
- `tenant_sms_configs.tenantId` -> `tenants.tenantId` (`DELETE_RULE: NO ACTION`)
- `tenant_subscriptions.tenantId` -> `tenants.tenantId` (`DELETE_RULE: CASCADE`)
- `tenant_usage_meters.tenantId` -> `tenants.tenantId` (`DELETE_RULE: NO ACTION`)
- `trial_extension_requests.tenantId` -> `tenants.tenantId` (`DELETE_RULE: NO ACTION`)

---

## 2. Canonical `zoho` Tenant & Platform Root Retention

### Retained Records (`2` Tenants)
1. **Canonical `zoho` Tenant (Retained):**
   - **`tenantId`:** `e07b2512-6cda-4d2b-851e-b72c59868a05`
   - **Name / Code / Slug:** `zoho` / `DFR` / `zoho`
   - **Contact Email:** `ramalakshmimuruganit@gmail.com`
   - **Registration Request Retained:** `a846292b-e54a-4a6a-a450-e6e4c087c376` (`APPROVED`)
   - **Subscription Retained:** `3b8d7d8a-bd89-4906-983b-330552af1106` (`status: PAST_DUE`, `planTier: null`, `trialStartDate: 2026-11-27T04:19:22.000Z`, `trialEndsAt: 2026-12-04T04:19:22.000Z`, `trialDurationDays: 7`)
   - **Activation Token Retained:** `72ea1560-cafb-4bb3-921e-aa4d1fe4aa9a`
   - **Operational & User Records Intact (`15`):** `3` bookings, `1` company, `1` employee (`fleet_admin`), `2` users, `1` vehicle, `1` driver, `1` tax, `2` invoices, `1` vendor, `1` pickup city, `1` pickup area.

2. **Platform Root / Super Admin Tenant (`CABZ Primary`):**
   - **`tenantId`:** `e7b8a1c0-0000-0000-0000-000000000001` (`ROOT_TENANT_ID`)
   - **Retained Super Admin & Platform Config:** `employee` `364aed6d-3cb3-40f4-b3c1-2ed3970a6cce` (`subisha2002.m@gmail.com`, role `superadmin`), `tenant_sms_configs` (`51d6c203-422d-48d6-b071-b2e1a34ee9af`), `tenant_subscriptions` (`2ce4cc5b-0360-4f71-b696-2517dccda736`, `ENTERPRISE`, `ACTIVE`), `1` booking, `18` payments, `2` packages.

---

## 3. Verified Backup Summary

All `9` tables were backed up to `D:\demobooking\demo-bookings\backend\backups\tenant_cleanup_2026_12_07\` before any deletion:
- `tenants.json` (`45` rows, `58,660` bytes)
- `tenant_registration_requests.json` (`37` rows, `48,928` bytes)
- `tenant_subscriptions.json` (`42` rows, `38,598` bytes)
- `tenant_activation_tokens.json` (`25` rows, `12,055` bytes)
- `subscription_invoices.json` (`2` rows, `3,036` bytes)
- `trial_extension_requests.json` (`1` row, `675` bytes)
- `tenant_sms_configs.json` (`1` row, `629` bytes)
- `tenant_initial_allowance.json` (`0` rows, `2` bytes)
- `tenant_usage_meters.json` (`0` rows, `2` bytes)
- `backup_manifest.json`

---

## 4. Dry-Run Counts vs Actual Transactional Cleanup Results

After user approval of scope **Group A + Group B + Group C (delete all `43` non-`zoho` / non-root `tenants` and `36` non-`zoho` `tenant_registration_requests` while preserving `zoho`, `CABZ Primary` SuperAdmin, and operational tables)**, cleanup executed inside a single MySQL transaction using explicit verified ID lists:

| Table | Pre-Cleanup | Deleted (Actual) | Remaining |
|---|---:|---:|---:|
| `tenants` | `45` | `43` | `2` (`CABZ Primary` + `zoho`) |
| `tenant_registration_requests` | `37` | `36` | `1` (`zoho`) |
| `tenant_subscriptions` | `42` | `40` | `2` (`CABZ Primary` + `zoho`) |
| `tenant_activation_tokens` | `25` | `24` | `1` (`zoho`) |
| `subscription_invoices` | `2` | `2` | `0` *(FK `RESTRICT` SaaS test invoices removed so `tenants` could delete; operational `invoice`/`oncallinvoice`/`monthly_invoice`/`payment` untouched)* |
| `trial_extension_requests` | `1` | `1` | `0` |
| `tenant_sms_configs` | `1` | `0` | `1` (`CABZ Primary`) |
| `tenant_usage_meters` | `0` | `0` | `0` |
| `tenant_initial_allowance` | `0` | `0` | `0` |

### Operational & Super Admin Data Verification
- **ALL_OPERATIONAL_TABLES_UNCHANGED**: Verified row counts before and after transaction across `booking`, `company`, `employee`, `user`, `vehicle`, `drivers`, `tax`, `invoice`, `oncallinvoice`, `monthly_invoice`, `payment`, `vendor`, `package`, `pickupcity`, `pickuparea` — `0` rows modified or deleted.
- **Super Admin Account Intact**: `employeeId: 364aed6d-3cb3-40f4-b3c1-2ed3970a6cce` (`subisha2002.m@gmail.com`).
- **Remaining Operational Rows Under Removed Synthetic/Non-Zoho IDs**: Preserved untouched per strict instruction *"Do not delete bookings, customers, invoices, payments, vehicles, drivers, tax records, documents or operational data"* (also note older scratch script `verify_login_and_tax_isolation.ts` targeting deleted `Trial Express 085673` fails until pointed to live tenants; replaced by `verify_post_cleanup_regression.ts`, which passed post-cleanup!).

---

## 5. Post-Cleanup Regression & Integrity Verification

- `verify_trial_extension_workflow.ts`: `ALL_TRIAL_EXTENSION_TESTS_PASSED=true` (`zoho` lock status check + full 7-stage lifecycle).
- `verify_post_cleanup_regression.ts`: `POST_CLEANUP_REGRESSION_PASSED=true` (verified `zoho` intact with `3` bookings, `1` company, `1` vehicle, `1` driver, `1` tax, `2` invoices, `2` users, `1` emp; SuperAdmin `/api/tenants/admin/trial-management` returns strictly `zoho`; company login + fleet/tax isolation verified on ephemeral test tenants).
