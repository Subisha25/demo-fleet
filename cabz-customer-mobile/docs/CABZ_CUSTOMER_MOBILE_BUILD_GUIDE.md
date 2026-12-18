# CABZ CUSTOMER MOBILE APP – PRODUCTION BUILD & PACKAGING GUIDE

**Application Name:** CABZ Customer Mobile  
**Package Name:** `com.cabz.customermobile`  
**Expo SDK:** 58  
**JavaScript Engine:** Hermes (Precompiled Bytecode)  
**Output Formats:** Android App Bundle (AAB for Google Play Store) & Standalone APK (Internal Testing)

---

## 1. PRE-BUILD VERIFICATION

Before triggering a production build, perform static analysis and bundle export checks:

### 1.1. TypeScript Compilation
Ensure zero TypeScript compilation errors across the entire codebase:
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile
npx tsc --noEmit
```
*Expected Result: Exit code 0 with no diagnostic messages.*

### 1.2. App Configuration Audit
Verify `app.json` configuration and native plugins:
```powershell
npx expo config --type public
```
Ensure `package: "com.cabz.customermobile"`, `version: "1.0.0"`, and `versionCode: 1` are set.

### 1.3. Local Hermes Bundle Export
Verify that all 1,380+ modules bundle cleanly into Hermes bytecode:
```powershell
npx expo export --platform android
```
*Expected Result: `dist/` directory generated containing `_expo/static/js/android/entry-*.hbc` (approx. 3.3 MB).*

---

## 2. BUILD PROFILES CONFIGURATION (`eas.json`)

Ensure `eas.json` is configured in the root of `cabz-customer-mobile`:

```json
{
  "cli": {
    "version": ">= 14.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      }
    }
  },
  "submit": {
    "production": {}
  }
}
```

---

## 3. BUILDING STANDALONE APK VIA EAS (EXPO APPLICATION SERVICES)

For internal QA, distribution to testers, and direct sideloading onto physical Android devices:

### Step 1: Install EAS CLI
```powershell
npm install -g eas-cli
```

### Step 2: Log In to Expo
```powershell
eas login
```

### Step 3: Run APK Preview Build
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile
eas build --platform android --profile preview
```
EAS builds the standalone APK on cloud runners and provides a direct `.apk` download link upon completion.

---

## 4. LOCAL NATIVE BUILD VIA GRADLE (ALTERNATIVE TO EAS)

If you prefer building locally on your workstation without cloud services:

### Step 1: Generate Android Native Project (`android/`)
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile
npx expo prebuild --platform android
```
This generates the full `android/` directory with `settings.gradle`, `build.gradle`, and native Android manifest files.

### Step 2: Generate Release Keystore
In PowerShell, generate a cryptographic release key using JDK `keytool`:
```powershell
cd android/app
keytool -genkeypair -v -keystore cabz-release-key.keystore -alias cabz-key-alias -keyalg RSA -keysize 2048 -validity 10000
```
Enter keystore password and organization details when prompted.

### Step 3: Configure Signing in `android/app/build.gradle`
Add the signing config inside `android { signingConfigs { ... } }`:
```groovy
signingConfigs {
    release {
        storeFile file('cabz-release-key.keystore')
        storePassword System.getenv("CABZ_KEYSTORE_PASSWORD") ?: "your-store-password"
        keyAlias "cabz-key-alias"
        keyPassword System.getenv("CABZ_KEY_PASSWORD") ?: "your-key-password"
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled true
        proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
    }
}
```

### Step 4: Build Release APK or AAB
```powershell
cd D:\demobooking\demo-bookings\cabz-customer-mobile\android
.\gradlew assembleRelease   # Generates APK in app/build/outputs/apk/release/
.\gradlew bundleRelease     # Generates AAB in app/build/outputs/bundle/release/
```

---

## 5. GOOGLE PLAY STORE RELEASE CHECKLIST

Before uploading `cabz-customer-mobile.aab` to Google Play Console:
1. **Target API Level:** Target SDK 34 or 35 (Android 14/15) is enforced by Google Play.
2. **App Icons & Adaptive Icons:** Verified transparent PNG foreground + `#FFFFFF` background in `assets/adaptive-icon.png`.
3. **Permissions Disclosure:** The app requests minimal permissions:
   - `INTERNET` (API requests & socket tracking)
   - `ACCESS_NETWORK_STATE` (offline detection)
   - `POST_NOTIFICATIONS` (ride updates)
4. **Production API Base URL:** Update `config/api.ts` with your live HTTPS production domain (e.g., `https://api.cabz.com/api`).
5. **App Bundle Verification:** Test installing the AAB on a physical device using `bundletool`:
   ```powershell
   java -jar bundletool.jar build-apks --bundle=app-release.aab --output=app.apks --mode=universal
   java -jar bundletool.jar install-apks --apks=app.apks
   ```
