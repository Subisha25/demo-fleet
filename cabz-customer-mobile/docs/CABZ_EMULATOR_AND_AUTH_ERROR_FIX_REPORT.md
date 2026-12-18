# CABZ Mobile – Final Emulator Crash & AuthProvider SecureStore Fix Report

**Document Reference:** `CABZ-EMU-AUTH-FIX-20261201`  
**Date:** December 1, 2026  
**Project:** `D:\demobooking\demo-bookings\cabz-customer-mobile`  
**Platform Preserved:** `backend/`, `frontend/`, MySQL `demodb` (Zero modifications)  
**Overall Status:** **RESOLVED & VERIFIED**

---

## 1. Executive Summary

Both reported issues in the relocated CABZ Customer Mobile App (`D:\demobooking\demo-bookings\cabz-customer-mobile`) have been diagnosed to their exact root causes, fixed safely, and verified on both **Expo Web (`http://localhost:8081`)** and the **Android Emulator (`Resizable_Experimental` / `emulator-5554`)**:

1. **Web `AuthProvider` Red Toast (`Failed to read from SecureStore`):**
   - **Root Cause:** `AuthContext.tsx` called `expo-secure-store` (`getItemAsync`, `setItemAsync`, `deleteItemAsync`) directly on all platforms. On Web (`Platform.OS === 'web'`), `expo-secure-store` throws because native encrypted keychain/keystore APIs do not exist in browsers, triggering `console.error('[AuthProvider] Failed to read from SecureStore:', err)` and showing the red error toast in Expo Web dev mode. Additionally, `restoreSession()` previously wiped valid customer tokens on *any* error (including temporary network/timeout failures).
   - **Fix:** Added a cross-platform storage adapter ([utils/secureStorage.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/utils/secureStorage.ts)) that preserves **native `expo-secure-store`** on Android/iOS (never replacing it with `AsyncStorage`) and uses **`window.localStorage` with an in-memory fallback** on Web. Updated [services/api.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/api.ts) (`ApiError`) and [context/AuthContext.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/context/AuthContext.tsx) so stored sessions are only cleared on explicit `401`/`403` auth rejections, preserving valid sessions across temporary network/storage unavailability.

2. **Android Emulator `Resizable_Experimental` Startup & Blue `"View error log"` Screen:**
   - **Root Cause Diagnostics:**
     1. **`qemu-system-x86_64.exe` & `crashpad_handler.exe`:** On Windows, `npx expo start --android` spawns `emulator.exe @Resizable_Experimental`, which launches `qemu-system-x86_64.exe` (the QEMU virtual machine GUI) and two `crashpad_handler.exe` monitoring processes (`12556`, `15524` in the initial run).
     2. **System Memory & Vulkan Driver Fallback:** The host has `8,071 MB` physical RAM (`382 MB` free physical RAM when backend, frontend webpack TS checkers, Chrome, and IDE were running), while Android API 37 (`android-37.0`) automatically increases `Resizable_Experimental` guest RAM from `2048 MB` to `3072 MB` (`INFO | Increasing RAM size to 3072MB`). In addition, host GPU `Intel(R) UHD Graphics 620` reports Vulkan `1.1.114` (below emulator minimum `1.3.240`), causing automatic fallback to **`vulkan_mode_selected:lavapipe`** (CPU software Vulkan) + **`gles_mode_selected:host`**. Under tight RAM, initial snapshot load + paging stalls emulator rendering.
     3. **Blue `"View error log"` Dialog:** Inspection of `emulator-5554` via `dumpsys window` and UI screenshots (`check_now_20261201.png`, `expo_error_log_20261201.png`) proved the blue dialog was **Expo Go's `host.exp.exponent/.experience.ErrorActivity`** displaying:
        `Uncaught Error: java.io.IOException: Failed to download remote update`
        because `npx expo start --android` served the bundle URL `http://127.0.0.1:8081/...` while `adb reverse --list` was empty (`127.0.0.1:8081` inside the Android VM failed with `Connection refused`).
   - **Resolution:** Gracefully stopped stale Expo/emulator processes (clearing `hardware-qemu.ini.lock`), launched `Resizable_Experimental` cleanly with `AEHD (version 2.2)` verified, configured `adb reverse tcp:8081 tcp:8081` and `adb reverse tcp:5000 tcp:5000`, and started Metro with `npx expo start --localhost --clear`.

---

## 2. Changed Files

| File | Change Summary | Link |
| :--- | :--- | :--- |
| `utils/secureStorage.ts` | Created platform-aware storage adapter: native `expo-secure-store` on Android/iOS, `window.localStorage` + `Map` fallback on Web, safe error handling without `console.error`. | [secureStorage.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/utils/secureStorage.ts) |
| `services/api.ts` | Exported `ApiError` carrying HTTP `status` and backend `code` so auth failures can be distinguished from transient network/timeout errors. | [api.ts](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/services/api.ts) |
| `context/AuthContext.tsx` | Switched to `secureStorage`, preserved sessions during temporary network/server/storage errors, and cleared tokens only on explicit `401`/`403` or auth error codes. | [AuthContext.tsx](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/context/AuthContext.tsx) |

**Existing Platform Preservation:** `git status -s backend frontend` confirmed zero new edits to `backend/` or `frontend/`, and MySQL `demodb` was not modified or reset.

---

## 3. Emulator Diagnostics & Log Findings

- **AVD:** `Resizable_Experimental` (`target=android-37.0`, `abi.type=x86_64`, `hw.cpu.ncore=4`, `hw.gpu.mode=auto`)
- **Emulator Version:** `36.5.10.0 (build_id 15081367)`
- **Hypervisor Acceleration (`emulator.exe -accel-check`):**
  `AEHD (version 2.2) is installed and usable.`
- **Host Resources:**
  - Total Physical Memory: `8,071 MB` (initial Available Physical Memory before cleanup: `382 MB`; Virtual Memory Max: `25,479 MB`, Available: `7,325 MB`)
  - Disk Free: Drive `C:` `~16.37 GB`, Drive `D:` `~335.95 GB`
- **Relevant Emulator Startup Log Excerpts (`-verbose`):**
  ```text
  INFO    | Graphics backend: gfxstream
  INFO    | Increasing RAM size to 3072MB
  INFO    | emuglConfig_get_vulkan_hardware_gpu_support_info: Found physical GPU 'Intel(R) UHD Graphics 620', type: VK_PHYSICAL_DEVICE_TYPE_INTEGRATED_GPU, apiVersion: 1.1.114
  WARNING | hasSufficientHostVulkanDriver: unsupported Vulkan API level (1.1.114, min required: 1.3.240, vendor: Intel(R) UHD Graphics 620)
  INFO    | emuglConfig_init: vulkan_mode_selected:lavapipe gles_mode_selected:host
  DEBUG   | CPU Acceleration status: AEHD (version 2.2) is installed and usable.
  INFO    | Critical: Failed to load opengl32sw (The specified module could not be found.) (:0, )
  INFO    | Warning: Software OpenGL failed. Falling back to system OpenGL. (:0, )
  ```
- **Boot & Process Health After Clean Start:**
  - `adb devices` -> `emulator-5554	device`
  - `adb -s emulator-5554 shell getprop sys.boot_completed` -> `1`
  - `qemu-system-x86_64.exe` -> `WS_MB: 2457.4`, `PM_MB: 1922.7`, `Responding: True`

---

## 4. Verification Results

### A. TypeScript & Expo Configuration
| Check | Scope | Command | Exit Code | Result |
| :--- | :--- | :--- | :---: | :--- |
| Mobile TypeScript Check | `cabz-customer-mobile` | `npx tsc --noEmit` | `0` | **PASS** (0 errors) |
| Expo Config Validation | `cabz-customer-mobile` | `npx expo config --type public` | `0` | **PASS** |

### B. Expo Web Preview Verification (`http://localhost:8081`)
Verified via HTTP checks and headless Google Chrome CDP (`--headless=new`):
- **SSR + Web Bundle (`localhost:8081`):** HTTP `200`, `Web Bundled 20268ms (835 modules)`.
- **Rendered Home Screen:** `CABZ Mobility`, `Welcome, Passenger`, `SELECTED FLEET OPERATOR: Active Express 1426`, `Where to today?`, `Search Cabs & Fares`, `Available Categories` (`Mini Cab`, `Prime Sedan`).
- **SecureStore Error Toast Check:** Browser `Runtime.consoleAPICalled` and `Runtime.exceptionThrown` recorded **0 `console.error` messages** and **0 exceptions** (`Failed to read from SecureStore` toast completely eliminated).
- **Web Session Restoration / Rejection Check:** Seeded `localStorage` with an invalid token and reloaded `http://localhost:8081`; `AuthProvider` called `GET http://localhost:5000/api/public/customer/profile`, received HTTP `401 Invalid customer token.` (`ApiError`), logged warnings only (no red toast), and cleared `cabz_customer_token` / `cabz_customer_user`.

### C. Android Emulator & Backend Connectivity Verification (`emulator-5554`)
- **App Launch:** Opened `exp://127.0.0.1:8081` in Expo Go (`host.exp.exponent/.experience.ExperienceActivity`), bundled `1544` modules in `43,123 ms` with zero red error screens.
- **Login Screen (`/(auth)/login`):** Verified `Welcome to CABZ`, `Mobile Number` input, `Continue with OTP` button, and `Explore as Guest ->` action.
- **Guest Booking Home (`/(tabs)/index`):** Tapped `Explore as Guest`; verified `Welcome, Guest Passenger`, live backend fleet `Active Express 1426` loaded via `http://10.0.2.2:5000/api/public/customer/fleets`, route inputs, passenger counter, and `Search Cabs & Fares`.
- **Vehicle Selection (`/booking/select-vehicle`):** Tapped `Search Cabs & Fares`; verified live backend vehicle categories and computed fares for `ACTIVE EXPRESS 1426` (`Mini Cab` ₹253, `Prime Sedan` ₹341, `Spacious SUV` ₹468, `Executive Luxury` ₹708) via `http://10.0.2.2:5000/api/public/customer/vehicles/categories`.

---

## 5. Visual Evidence & Screenshots

| Evidence | Description | File |
| :--- | :--- | :--- |
| **Root Cause (Expo Go Blue Dialog)** | Initial `ErrorActivity` screenshot showing `"Something went wrong... View error log"` | [check_now_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/check_now_20261201.png) |
| **Root Cause (Expo Error Log)** | Expanded error log showing `Uncaught Error: java.io.IOException: Failed to download remote update` | [expo_error_log_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/expo_error_log_20261201.png) |
| **Web Preview Fixed** | Chrome headless capture of `http://localhost:8081` with zero SecureStore toast | [web_preview_home_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/web_preview_home_20261201.png) |
| **Android Login Screen** | Clean CABZ Smart Mobility login screen inside `Resizable_Experimental` | [android_login_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/android_login_20261201.png) |
| **Android Guest Home** | Guest dashboard displaying live fleet `Active Express 1426` from backend | [android_guest_home_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/android_guest_home_20261201.png) |
| **Android Vehicle Selection** | Live backend categories & fare calculations (`Mini Cab` through `Executive Luxury`) | [android_select_vehicle_20261201.png](file:///D:/demobooking/demo-bookings/cabz-customer-mobile/docs/screenshots/android_select_vehicle_20261201.png) |

---

## 6. Recommended Startup Sequence (Avoids Emulator & Port Errors)

```powershell
# 1. Start Android Emulator first (close heavy unused browser/IDE tabs if free RAM < 1 GB)
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Resizable_Experimental

# 2. Wait for boot and set ADB reverse tunnels for Metro (8081) and Backend (5000)
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" wait-for-device
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:8081 tcp:8081
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:5000 tcp:5000

# 3. Start Metro in localhost mode (serves both Android at exp://127.0.0.1:8081 and Web at http://localhost:8081)
cd D:\demobooking\demo-bookings\cabz-customer-mobile
npx expo start --localhost
```
