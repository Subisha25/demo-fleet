# CABZ – Demo Email Cleanup Report (`ganthimurugan1977@gmail.com`)

## 1. Execution Summary

- **Target Email Processed**: `ganthimurugan1977@gmail.com`
- **Database**: `demodb` (MySQL)
- **Outcome**: Safely removed the 1 obsolete orphaned `employee` identity record blocking registration, backed up all matching records prior to deletion, verified zero remaining identity/registration records across all tables, kept all DB unique constraints and email uniqueness checks intact, and confirmed `ganthimurugan1977@gmail.com` can now be used for fleet registration while existing accounts (`zoho`, `subisurya525@gmail.com`, etc.) remain protected.

---

## 2. Schema Scan & Rows Found per Table

Queried `INFORMATION_SCHEMA.COLUMNS` across `demodb` using case-insensitive trimmed matching (`LOWER(TRIM(col)) = 'ganthimurugan1977@gmail.com'`) across all **15 tables containing email/mail/recipient columns**:

| Table | Column Checked | Rows Found | Action Taken |
| :--- | :--- | :---: | :--- |
| `employee` | `email` | **1** | **Deleted (1 row)** in transaction after backup & FK check |
| `notification_logs` | `recipient` | **8** | **Preserved (8 rows)** — audit delivery log, not an identity/login table |
| `tenants` | `contactEmail`, `businessEmail` | 0 | Clean (none found) |
| `tenant_registration_requests` | `contactEmail`, `businessEmail` | 0 | Clean (none found) |
| `tenant_activation_tokens` | `adminEmail` | 0 | Clean (none found) |
| `user` | `email`, `managerEmail` | 0 | Clean (none found) |
| `drivers` | `driverEmail` | 0 | Clean (none found) |
| `vendor` | `email` | 0 | Clean (none found) |
| `company` | `managerEmail` | 0 | Clean (none found) |
| `owner` | `email` | 0 | Clean (none found) |
| `partners` | `email` | 0 | Clean (none found) |
| `booking` | `passengerEmail`, `guestEmail`, `customerEmail` (all email fields) | 0 | Clean (none found) |
| `configuration` | `smtpEmailAddress` | 0 | Clean (none found) |
| `emailconfiguration` | `fromAddress`, `emailBcc` | 0 | Clean (none found) |
| `sms_logs` | recipient/email columns | 0 | Clean (none found) |

---

## 3. Foreign-Key Dependency & Preservation Details

### Deleted Row Details
- **Table**: `employee`
- **Primary Key (`employeeId`)**: `a2f3f58c-2728-4c4a-b5b0-ca927b1a349a`
- **Email (`email`)**: `ganthimurugan1977@gmail.com`
- **Role**: `fleet_admin`
- **Associated `tenantId`**: `0bae7f2f-af43-4060-aefb-79ae9efa7e9a` (orphaned; `0` rows exist in `tenants`, `tenant_subscriptions`, or `tenant_registration_requests` for this `tenantId`)
- **Foreign-Key Dependency Verification**:
  - `company.employeeId`: `0` rows
  - `booking.employeeId`: `0` rows
  - `drivers.createdBy`: `0` rows
  - `vendor.createdBy`: `0` rows
  - Confirmed zero active operational dependencies referenced `a2f3f58c-2728-4c4a-b5b0-ca927b1a349a` inside the deletion transaction before deleting the single exact row (`WHERE LOWER(TRIM(email)) = 'ganthimurugan1977@gmail.com' AND employeeId = 'a2f3f58c-2728-4c4a-b5b0-ca927b1a349a'`, `affectedRows = 1`).

### Rows Preserved & Rationale
1. **`notification_logs` (8 historical audit rows where `recipient = 'ganthimurugan1977@gmail.com'`)**: Preserved intact for notification/email delivery audit history; `notification_logs` does not participate in login authentication or email uniqueness checks (`checkFleetEmailConflict` / `checkUserEmailConflict`).
2. **Other emails sharing orphaned `tenantId` (`0bae7f2f-af43-4060-aefb-79ae9efa7e9a`)**:
   - `user` row `f741ccff-7ab8-42a6-bc18-f883ed80bf0c` (`email = ganthim1977@gmail.com`) and `vendor` row `0689b6e3-b476-4874-bc27-e82876f47da2` (`email = subipcs@gmail.com`) do NOT match `ganthimurugan1977@gmail.com` and were preserved untouched per strict single-email scope.
3. **`zoho` and all unrelated fleet/user accounts**: Preserved 100% untouched.

---

## 4. Backup Location

All matching pre-deletion rows (`employee` [1 row] and `notification_logs` [8 rows]) were exported to:
- [backup_ganthimurugan1977.json](file:///C:/Users/PCS/.gemini/antigravity/brain/e18f1677-ec07-45c1-84e5-b7be80bc79a7/scratch/backup_ganthimurugan1977.json)

---

## 5. Post-Deletion & Registration Reuse Verification (`cleanup_ganthi_email.ts`)

1. **Identity Table Re-Scan**: Confirmed `0` matching rows across `tenants`, `tenant_registration_requests`, `tenant_activation_tokens`, `user`, `employee`, `drivers`, `vendor`, `owner`, `partners`, and `company.managerEmail`.
2. **Database Unique Constraints Intact**:
   - `tenants.uq_tenants_contact_email`: Verified present (`1` index)
   - `user.uq_user_email`: Verified present (`1` index)
   - `employee.uq_employee_email`: Verified present (`1` index)
3. **Registration Validation & Reuse Checks**:
   - `checkFleetEmailConflict('ganthimurugan1977@gmail.com')` -> `conflict: false`
   - `submitFleetRegistration` with `'  GanthiMurugan1977@GMAIL.COM '` -> **HTTP 201** (successfully created `TenantRegistrationRequest`, then temporary verification row and mock log were removed in `finally` so the email remains clean for live registration).
   - Second concurrent/duplicate `submitFleetRegistration` while pending -> **HTTP 409** (`"This email address is already registered."`).
   - Duplicate protection for existing emails (`ramalakshmimuruganit@gmail.com`, `subisurya525@gmail.com`) -> **HTTP 409** preserved.
4. **Final State Confirmation**: `0` rows remain in `employee`, `user`, `tenants`, and `tenant_registration_requests` for `ganthimurugan1977@gmail.com`; `zoho` remains intact.
