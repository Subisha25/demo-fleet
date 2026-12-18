# CABZ Existing Website Regression Report

**Website Directory:** `D:\demobooking\demo-bookings\frontend` (Unmodified)  
**Test Method:** Headless Chrome (`puppeteer-core` with isolated `--user-data-dir`), TypeScript Check (`npx tsc --noEmit`), Live Backend Verification

---

## 1. Regression Findings

1. **Zero Modifications to Existing Website Source (`frontend/`):**
   - No files inside `D:\demobooking\demo-bookings\frontend` were edited, deleted, or overwritten.
   - `npx tsc --noEmit` in `D:\demobooking\demo-bookings\frontend` completed with `exit code 0`.
2. **Public Website Branding & Public Homepage (`http://localhost:3000/`):**
   - Rendered CABZ Smart Fleet Mobility homepage with zero page errors (`WEB_PAGE_ERRORS: 0 []`).
   - Screenshot captured: `docs/screenshots/13_website_public_homepage_regression.png`.
3. **Fleet Admin Portal & Mobile Booking Integration (`http://localhost:3000/orders/confirmpending`):**
   - Authenticated as Fleet Admin `fleet.trial.085673@cabzfleetops.in` (`Trial Express 085673`) via `POST /api/auth/empLogin`.
   - Loaded Operations Dashboard and `Orders -> Confirm Pending` (`/orders/confirmpending`) with zero page errors.
   - Verified both Public Customer mobile booking (`202612010012` / `QA_Android` / `Adyar_Bus_Depot`) and Company User mobile booking (`202612010013` / `Passenger One` / `Apex_Office_Gate_1`) appear in the live **List Confirm Pending Order** table.
   - Screenshot captured: `docs/screenshots/14_website_fleet_admin_confirm_pending.png`.
4. **Backward Compatibility of Backend Enhancements:**
   - All backend enhancements are additive/protective: existing Fleet Admin (`empLogin`), SuperAdmin, Public Booking (`send-otp`/`verify-otp`/`create`), and Corporate Web Booking (`createBookingForWeb`) routes continue to function identically for existing web clients while adding cross-portal JWT isolation and `LOCAL` array package parsing.
