# CABZ CUSTOMER MOBILE APP – DEVELOPER SETUP & ONBOARDING GUIDE

**Project:** CABZ Customer Mobile Application  
**Framework:** React Native + Expo SDK 58 (TypeScript)  
**Backend:** Node.js / Express SaaS Platform  
**Target Platform:** Android (Google Pixel / Resizable AVD & Physical Devices)

---

## 1. PREREQUISITES & ENVIRONMENT REQUIREMENTS

Before setting up the mobile application, ensure your workstation meets the following requirements:

| Tool | Recommended Version | Verification Command |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.x` (Tested on `v25.9.0`) | `node -v` |
| **npm** | `>= 10.x` | `npm -v` |
| **Java JDK** | `OpenJDK 17` | `java -version` |
| **Android SDK** | API 33 - 35 (Android 13 - 15) | `adb --version` |
| **Expo CLI** | Included via `npx expo` | `npx expo -v` |

### Environment Variables (Windows)
Ensure the following environment variables are set in your User or System variables:
- `ANDROID_HOME`: `C:\Users\<username>\AppData\Local\Android\Sdk`
- `JAVA_HOME`: `C:\Program Files\Java\jdk-17` (or your OpenJDK 17 path)
- Add to `PATH`:
  - `%ANDROID_HOME%\platform-tools` (provides `adb.exe`)
  - `%ANDROID_HOME%\emulator` (provides `emulator.exe`)
  - `%JAVA_HOME%\bin`

---

## 2. DIRECTORY STRUCTURE

```
D:\demobooking\
├── demo-bookings\              <-- Existing CABZ Fleet Management Platform
│   ├── backend\                <-- Express server on port 5000
│   └── frontend\               <-- React web portal on port 3000
└── cabz-customer-mobile\       <-- Standalone Customer Mobile App (Port 8081)
    ├── app\                    <-- File-based routing (Expo Router)
    │   ├── (auth)\             <-- Login & Register screens
    │   ├── (tabs)\             <-- Tab bar (Book Cab, My Rides, Account)
    │   └── booking\            <-- Select Vehicle, Confirm, Live Track
    ├── components\             <-- Reusable UI components (Button, Card, Input)
    ├── constants\              <-- Design tokens, theme, API endpoints
    ├── context\                <-- AuthContext & BookingContext
    ├── docs\                   <-- Project documentation & specifications
    ├── services\               <-- Real API clients (authService, bookingService)
    └── types\                  <-- TypeScript interfaces & data contracts
```

---

## 3. STEP-BY-STEP SETUP PROCEDURE

### Step 1: Install Dependencies
Open a PowerShell terminal in the mobile application directory:
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile
npm install
```

Verify that all peer dependencies and Expo SDK 58 native modules are satisfied:
```powershell
npx expo-doctor
```

### Step 2: Start the Backend Server
In a separate terminal, start the CABZ backend server:
```powershell
cd D:\demobooking\demo-bookings\backend
npm run dev
```
Verify the server starts and listens on `http://localhost:5000`.

### Step 3: Configure Android Port Forwarding (Critical for Emulator & USB)
Because Android emulators run inside a virtual network, requests to `localhost:5000` from the mobile app would normally hit the emulator itself instead of your PC.

Run ADB reverse port forwarding to bridge ports directly from Android to your PC:
```powershell
# Forward Expo Metro Bundler port
adb reverse tcp:8081 tcp:8081

# Forward Express Backend API port
adb reverse tcp:5000 tcp:5000
```

> [!TIP]
> With `adb reverse tcp:5000 tcp:5000` active, your mobile application can communicate with the backend at `http://localhost:5000/api` without needing hardcoded LAN IP addresses!

### Step 4: Start Android Emulator
Launch your Android Virtual Device:
```powershell
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Resizable_Experimental -no-snapshot-load
```
Wait until the emulator finishes booting and displays the Android home screen (`adb devices` should show `emulator-5554 device`).

### Step 5: Start Expo Bundler
In the `cabz-customer-mobile` directory, run:
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile
npx expo start --localhost --android
```
Expo will build the JavaScript bundle, launch Expo Go on the emulator, and render the CABZ customer home screen automatically.

---

## 4. RUNNING ON PHYSICAL ANDROID DEVICE

To test on a physical Android phone:
1. Connect your phone via USB cable and enable **USB Debugging** under Developer Options.
2. Verify connection:
   ```powershell
   adb devices
   ```
3. Run port forwarding:
   ```powershell
   adb reverse tcp:8081 tcp:8081
   adb reverse tcp:5000 tcp:5000
   ```
4. Start Expo:
   ```powershell
   npx expo start --android
   ```
5. Alternatively, connect both your PC and phone to the same Wi-Fi network and scan the Expo QR code using the **Expo Go** app from Google Play Store.

---

## 5. TROUBLESHOOTING & COMMON ISSUES

### Issue 1: "Network request failed" when connecting to backend
- **Cause:** Android emulator cannot reach host `localhost:5000`.
- **Solution:** Run `adb reverse tcp:5000 tcp:5000`. If testing over Wi-Fi without ADB, change `API_BASE_URL` in `config/api.ts` to your machine's LAN IP (e.g., `http://192.168.1.100:5000/api`).

### Issue 2: Expo SecureStore throws "Cannot read property of null"
- **Cause:** App is running in a browser mock environment instead of native Android.
- **Solution:** Run on Android native runtime (`--android` flag) or verify fallback dummy storage in `AuthContext.tsx`.

### Issue 3: Port 8081 already in use
- **Cause:** A stale Metro bundler instance or Node process is occupying port 8081.
- **Solution:**
  ```powershell
  Get-Process -Id (Get-NetTCPConnection -LocalPort 8081).OwningProcess | Stop-Process -Force
  ```
