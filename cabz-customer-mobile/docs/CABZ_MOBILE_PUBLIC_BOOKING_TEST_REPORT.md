# CABZ Mobile App — Public Customer Booking E2E Test Report

**Test Environment:** Android Emulator `Resizable_Experimental` (`emulator-5554`) + Node.js API Test (`verify_e2e_api.js`) + Live MySQL `demodb`

---

## 1. Test Cases & Observed Results

| Test Case | Steps Executed | Observed Outcome | Evidence |
|---|---|---|---|
| **Login-First Enforcement** | Cold-launched app after `pm clear host.exp.exponent` | App opened directly on CABZ Login screen with zero guest bypass | `01_login_first_screen.png` |
| **OTP Dispatch & Validation** | Entered 10-digit mobile `9840198855`, tapped Send Verification OTP, retrieved OTP `877859` from `demodb.otp`, verified & entered `QA_Android` | Verified OTP issued JWT customer session & opened Public Home (`+91 9840198855`) | `02_public_mobile_otp_entry.png`, `03_public_home_screen.png` |
| **Cold-Start Session Restore** | Force-stopped Expo Go and relaunched `exp://127.0.0.1:8081` | App automatically restored `QA_Android` Public Customer Home without re-login | `03_public_home_screen.png` |
| **Real Package & Fleet Discovery** | Entered `Adyar_Bus_Depot` -> `Chennai_Airport_T1`, selected `30 km`, tapped `View Real Fleet Packages` | Loaded live DB packages: `Trial Express 085673` & `Trial Express 873160`, `Standard Sedan`, `₹14/km` (`₹420`) | `04_public_packages_fleet_discovery.png` |
| **Fare Summary & Booking Submission** | Selected `Trial Express 085673` package, reviewed itinerary & `₹420` quote, tapped `Confirm Booking (Est. ₹420)` | Submitted `POST /api/public/customer/bookings` (`201 Created`), generated `#202612010012` | `05_public_fare_confirmation.png` |
| **Booking Status & Fleet Admin Sync** | Inspected tracking screen `#202612010012` -> opened `My Bookings` tab -> inspected Fleet Admin web `/orders/confirmpending` | Showed `Confirmation Pending` (`confirmStatus: '0'`) on Track, My Bookings, and live Website Fleet Admin table | `06_public_booking_success_track.png`, `07_public_my_bookings_and_profile.png`, `14_website_fleet_admin_confirm_pending.png` |
| **Repeat Booking with Customer JWT** | Executed API test submitting `POST /api/public/customer/bookings` using Customer JWT without `verificationToken` | Accepted (`201 Created`, `#202612010010`) and saved in MySQL `demodb` | `verify_e2e_api.js` |
| **Public Profile & Sign Out** | Opened `Profile` tab -> tapped `Sign Out` -> confirmed Android alert | Cleared Public storage keys and returned to Login-First screen | UIAutomator logs (`task-21513.log`) |
