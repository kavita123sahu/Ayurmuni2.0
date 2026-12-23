# Ayurmuni deep linking

Production WhatsApp buttons keep using HTTPS website URLs. When the Ayurmuni app is installed and the domain is verified, Android App Links and iOS Universal Links open the app on the matching screen. When the app is not installed, the same URL opens the website.

Do not change live AiSensy templates until the steps below are verified.

## What was audited

- App navigation is a root stack (`SplashStack` → `Welcome` / `AuthStack` → `HomeStack`) with nested tabs and detail screens. There was no URL linking config.
- Android `MainActivity` is already `singleTask`, but it had only the launcher intent filter.
- iOS already had custom scheme `com.ayurmuniecosystem`, but no Associated Domains and SceneDelegate did not forward Universal Links.
- Live website routes are the source of truth, for example `/products/:variantId`, `/profile/orders/:orderId`, `/profile/appointments/:appointmentId`.
- `https://ayurmuni.com` redirects to `https://www.ayurmuni.com`. Association files were missing and the SPA returned Page not found.
- Website `RequireAuth` already sends logged-out users to login and returns them to the original path.
- Backend push payloads use relative paths such as `/orders/{id}` and `/products/{id}`. AiSensy sending is not implemented in this Django repo; templates live in AiSensy.

## URL map

| Incoming URL | App screen | Website fallback |
| --- | --- | --- |
| `/products/:id` or `/product/:id` | `ProductDetails` | `/products/:id` |
| `/profile/orders/:id` or `/order/:id` | `OrderDetailsScreen` | `/profile/orders/:id` |
| `/profile/appointments/:id` or `/appointment/:id` | `AppointmentDetails` | `/profile/appointments/:id` |
| `/doctor/consultation/:id` | `AppointmentDetails` | `/profile/appointments/:id` |
| `/consult/doctors/:id` | `DoctorProfile` | same |
| `/profile/prescriptions/:id` | `PrescriptionDetail` | same |
| `/diet/:planId` | `DietPlanDetail` | same |

Query strings such as `?variant_id=` are preserved.

## Required production values

Android package: `com.ayurmuniecosystem`

Upload / release key SHA-256:

`16:3B:D7:A0:20:35:D6:6E:75:88:22:47:1F:1D:07:A1:D4:D3:D8:D2:59:2C:73:46:03:21:A1:FC:B5:00:37:26`

Debug key SHA-256 (local QA builds only):

`FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`

Play App Signing SHA-256 fingerprints (required for Play Store installs). This app uses quantum-ready hybrid signing, so all three Play keys must be listed:

`52:D9:99:08:2F:38:28:86:2B:44:25:C3:E7:8B:27:7D:FD:CA:7B:C3:F0:8E:45:FA:E1:1E:91:FB:EF:E2:37:71`

`7F:0F:FA:C0:98:B7:FB:2F:81:A8:97:B8:18:73:C5:96:9A:FE:01:DF:0D:51:DE:54:C6:35:A8:E1:93:FD:A9:26`

`3F:C5:9B:A4:D9:C6:7F:A8:BA:26:7E:DC:31:0C:56:F3:61:2E:BE:7A:54:9B:1E:B2:92:96:22:53:62:6B:6C:16`

Copy these from Play Console → Protected with Play → Play Store protection → Manage Play app signing. Use SHA-256 only; SHA-1 is not used in `assetlinks.json`.

iOS App ID: `3JFS7CPTKF.com.ayurmuniecosystem`

Enable Associated Domains on the App ID in Apple Developer, then rebuild the iOS app.

## Deployment order

1. Confirm `public/.well-known/assetlinks.json` lists the upload key, debug key, and all three Play App Signing SHA-256 fingerprints.
2. Deploy the website so both hosts serve the files with HTTP 200, `Content-Type: application/json`, and **no redirect**:
   - `https://ayurmuni.com/.well-known/assetlinks.json`
   - `https://www.ayurmuni.com/.well-known/assetlinks.json`
   - `https://ayurmuni.com/.well-known/apple-app-site-association`
   - `https://www.ayurmuni.com/.well-known/apple-app-site-association`
3. If the apex host currently redirects every path to `www`, exclude `/.well-known/*` from that redirect. Apple does not follow redirects for AASA.
4. Confirm:
   - [Google Digital Asset Links tester](https://developers.google.com/digital-asset-links/tools/generator)
   - `https://app-site-association.cdn-apple.com/a/v1/ayurmuni.com`
5. Ship the Android and iOS app updates.
6. After store builds are installed, verify App Links:
   - `adb shell pm get-app-links com.ayurmuniecosystem`
   - `adb shell pm verify-app-links --re-verify com.ayurmuniecosystem`
7. Only then consider optional AiSensy template edits. Existing website URLs already work.

## Testing

Use a real notification URL, for example `https://www.ayurmuni.com/profile/orders/789`. Replace `789` with an actual order id. Do not paste angle brackets such as `<orderId>`: PowerShell and Android `sh` treat `<` and `>` as redirection.

| Scenario | Expected |
| --- | --- |
| Android, app installed, link verified | App opens on the matching screen |
| Android, app not installed | Website page opens |
| iOS, app installed | App opens on the matching screen |
| iOS, app not installed | Website page opens |
| App in background | Same screen opens without restarting to Home |
| App fully closed | Cold start, splash, then destination |
| Logged in | Destination opens immediately |
| Logged out | Login, then original destination |
| WhatsApp in-app browser | Android App Links usually open the app after verification. iOS WhatsApp may keep the in-app browser; the website page remains the fallback |
| Invalid / unknown URL | App shows an error toast and does not crash. Website shows its existing not-found or login flow |

Local device checks on Windows PowerShell. Use a real id, and keep the URL in quotes:

```powershell
adb shell am start -a android.intent.action.VIEW -d "https://www.ayurmuni.com/products/456"
adb shell am start -a android.intent.action.VIEW -d "https://www.ayurmuni.com/profile/orders/789"
```

`xcrun` works only on a Mac with Xcode. On Windows, test iOS from a Mac:

```bash
xcrun simctl openurl booted "https://www.ayurmuni.com/profile/appointments/123"
```

## Change list

### Android
- `AndroidManifest.xml`: verified HTTPS intent filters for `ayurmuni.com` and `www.ayurmuni.com`
- `MainActivity.kt`: `onNewIntent` so background taps are delivered to React Native

### iOS
- Debug and Release entitlements: Associated Domains
- `SceneDelegate` and `AppDelegate`: forward Universal Links and custom-scheme URLs to React Native

### React Native
- URL parser and runtime handler for cold start, background, login resume, and invalid links
- Existing screens and params reused (`varientID`, `order_id`, `appointment_id`)

### Website
- Host association files
- Keep SPA routes unchanged
- Add short alias redirects so example notification URLs still open the matching website page

### Backend
- Canonical URL helpers only. Existing notification payloads and AiSensy templates are unchanged
