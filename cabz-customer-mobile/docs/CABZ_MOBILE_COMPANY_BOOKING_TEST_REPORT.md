# CABZ Mobile App — Company User Booking E2E Test Report

**Test Environment:** Android Emulator `Resizable_Experimental` (`emulator-5554`) + Node.js API Test (`verify_e2e_api.js`) + Live MySQL `demodb`  
**Verified Corporate Account:** `passenger.085673@cabzfleetops.in` (`Apex Corporate Services 085673` / Fleet `Trial Express 085673`)

---

## 1. Test Cases & Observed Results

| Test Case | Steps Executed | Observed Outcome | Evidence |
|---|---|---|---|
| **Company Portal Tab & Invalid Credential Rejection** | Switched to `Company Login`; verified wrong password (`401`), inactive user (`401`), and `fleet_admin` (`403`) rejections via API | Non-company/invalid logins blocked cleanly | `08_company_login_screen.png`, `verify_e2e_api.js` |
| **Corporate Login & Server Context** | Entered `passenger.085673@cabzfleetops.in` + `Password@123`, tapped `Sign In to Company Portal` | Logged into Company Dashboard displaying `Apex Corporate Services 085673`, `Powered by Trial Express 085673`, and live Confirm Pending queue count (`5`) | `09_company_dashboard.png` |
| **Corporate Booking Form & Real Packages** | Opened `Book Ride`, entered `Apex_Office_Gate_1` -> `DLF_IT_Park_Porur`, scrolled to Vehicle & Company Tariff | Loaded `Sedan Standard (4 Seats)`, `Active Fleet Sedan` models (`17 Available`), and real DB local package `Standard 4hr/40km` (`4 hrs / 40 km • Extra ₹15/km • ₹1500`) | `10_company_booking_form.png` |
| **Corporate Booking Submission & DB Sync** | Tapped `Submit Corporate Booking`, confirmed alert (`Corporate Booking Submitted`), opened `Orders` tab & Fleet Admin `/orders/confirmpending` | Created booking `#202612010013` (`confirmStatus: '0'`), visible in mobile `Corporate Orders` (`Confirm Pending`) and Fleet Admin web table | `11_company_booking_confirmation_history.png`, `14_website_fleet_admin_confirm_pending.png` |
| **Company Account Profile & Sign Out** | Opened `Account` tab, inspected Company / Fleet / Role (`USER`) details, tapped `Sign Out of Corporate Portal` & confirmed alert | Returned cleanly to Login-First screen with corporate keys cleared | `12_company_account_profile.png`, `task-21532.log` |
| **Anti-Spoofing & Cross-Company Isolation** | Attempted `companyId` spoofing (`Apex Corporate Services 729958`), cross-user order fetch, cross-user profile read, and invalid `X-Tenant-ID` | All unauthorized actions rejected with `HTTP 403` | `verify_e2e_api.js` |
