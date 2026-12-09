# MOB-17: Android release config for the fixed demo link

**Status:** In Review. Builds on MOB-09 (which waited for a fixed public address). The address now exists as a Tailscale Funnel.

## 1. The link

`https://desktop-ob7nats.taila815f0.ts.net` is a Tailscale Funnel to the web on port 3000 of the demo computer. The web proxies `/api/v1/*` to the API, so **one origin serves both the API and the web**. That is why `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` hold the same value (`apps/mobile/src/lib/api.ts` reads both).

The values live in `apps/mobile/eas.json`, under `env` of the `preview` (APK) and `production` (AAB) profiles. They are public URLs, not secrets.

## 2. Building the APK

From `apps/mobile`:

1. `npx eas-cli login` (Expo account `itsmire`).
2. `npx eas-cli init` once. It creates the EAS project and writes `extra.eas.projectId`. Because the config is now `app.config.ts`, add the printed `projectId` to it by hand (`extra: { eas: { projectId: "..." } }`) if `eas init` cannot write it automatically.
3. `npx eas-cli build -p android --profile preview`. When it ends, EAS prints a download link for the `.apk`.

Release builds fail fast: `app.config.ts` throws when an EAS build (any profile except `development`) or any `NODE_ENV=production` build has no `EXPO_PUBLIC_API_URL`, or one that is not `https://`. `expo start` is unaffected and still uses the computer's LAN address. Note that `npm run export:web` sets `NODE_ENV=production`, so run it with `EXPO_PUBLIC_API_URL` set.

## 3. The demo computer must be on

The phone reaches the demo only while the demo computer is running **the launcher with Funnel turned on** (web, API and database up). If it is off, the app shows its normal "no connection" states.

## 4. Changing the link

Edit both `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` in the `preview` and `production` profiles of `apps/mobile/eas.json`, then **build a new APK**: the value is baked into the build, an installed app cannot be redirected. (`eas env:create` values can replace them per environment, but the profile `env` is the committed default.)

## 5. App configuration (`app.config.ts`)

| Item | Value |
|---|---|
| `android.package` / `ios.bundleIdentifier` | `com.ieltswater.app` |
| `android.versionCode` | `1` (EAS owns the counter: `appVersionSource` is `remote`, `production` auto-increments) |
| Icons | `icon` plus Android adaptive icon (foreground, background, monochrome) |
| Android permissions | `RECORD_AUDIO` (from the `expo-audio` plugin, Vietnamese message), `MODIFY_AUDIO_SETTINGS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `INTERNET`, `VIBRATE`, `READ_EXTERNAL_STORAGE` (API 32 and below only, for the photo permission prompt) |
| Blocked | `CAMERA` (no camera screen), `WRITE_EXTERNAL_STORAGE` (cache only), `SYSTEM_ALERT_WINDOW` |
| Cleartext traffic | Not enabled (https only) |
| iOS | `ITSAppUsesNonExemptEncryption = false`; the microphone text is set by the `expo-audio` plugin |

## 6. Screen stays awake in exams

`src/lib/useExamKeepAwake.ts` holds a tagged `expo-keep-awake` lock only while a timed sitting runs: Reading exam mode (until handed in), Listening exam (`running`), Speaking examiner room (started, not finishing). It is released on finish, on pause (leaving the app pauses the Speaking test) and on unmount.

## 7. payOS on the phone

The API builds `returnUrl` and `cancelUrl` from `WEB_APP_ORIGIN` (`<origin>/bookings`), so **payOS sends the learner back to the website, not to the app**; there is no native deep link back. The app copes like this:

- Checkout opens in the phone's browser through `Linking.openURL` (`expo-web-browser` is not a dependency, so it was not used).
- When the learner returns to the app (it comes to the foreground), "Buổi học của tôi" refreshes at once; it also keeps polling every 5 seconds while a payment is pending. The webhook confirms the lesson, so the status flips to confirmed by itself.
- A `PENDING_PAYMENT` booking shows **"Thanh toán tiếp"**, which reopens the checkout address. The API exposes that address only in the booking response (`redirectUrl`), not in the bookings list, so the app remembers it for the current app session. After the app is closed it shows a message instead (finish on the website, or cancel the hold and book again).
