# MOB-09: Android release preparation

**Status (09/10/2026):** prepared, not released. The product owner chose to **prepare now and release later**. An Android build is only useful to other people once the API has a fixed public address, and that address does not exist yet (DEP-01: Railway project, billing and domain are still pending).

## 1. Why release waits for DEP-01

The app talks to the API at `EXPO_PUBLIC_API_URL`, and that value is fixed into a build when it is made (`apps/mobile/src/lib/api.ts`). There are two addresses today, and neither works for an app installed on someone else's phone:

- **The computer running the API.** The app reaches it at `192.168.1.49:3001`, but only from a phone on the same Wi-Fi network.
- **A Cloudflare quick tunnel.** Its address changes every time the computer restarts, so a build pointing at it stops working as soon as the address changes.

The website is in the same situation, so both wait for the same step.

## 2. What is prepared

- **`apps/mobile/eas.json`** defines two build profiles:
  - `preview` builds an **APK** with internal distribution: a file anyone can install directly.
  - `production` builds an **AAB** (Android App Bundle) for Google Play, with the version number increased by EAS on each build.
- **The website's hero chip.** When `NEXT_PUBLIC_ANDROID_APK_URL` is set at build time, the "App di động · Sắp ra mắt" chip becomes a **"Tải app Android"** download link, still tagged "iPhone sắp có". When the variable is unset, the chip stays as it is.
- **The app's identity is already set** in `app.json`: Android package and iOS bundle ID `com.ieltswater.app`, and the Vietnamese microphone permission text.

## 3. Releasing, once DEP-01 has a public API

1. **Expo account and CLI.** Use the Expo account `itsmire`, which is already signed in on the development machine. Run `npm i -g eas-cli`, then `eas login`.
2. **Link the project.** In `apps/mobile`, run `eas init` once. It writes the EAS project id into `app.json`.
3. **Point builds at the public API.**
   ```
   eas env:create --name EXPO_PUBLIC_API_URL --value https://api.<domain> --environment preview
   eas env:create --name EXPO_PUBLIC_WEB_URL --value https://app.<domain> --environment preview
   ```
   Repeat both commands for `--environment production`.
4. **Build the APK.** Run `eas build -p android --profile preview`. The build runs on Expo's servers; the free tier includes a limited number of builds per month. When it finishes, EAS gives a download link for the `.apk`.
5. **Publish it.** Put the APK somewhere stable, either the EAS link or the app's own storage. Then set `NEXT_PUBLIC_ANDROID_APK_URL` to that URL in the web service's environment and redeploy the website.
6. **Google Play (later, optional).** Build with `eas build -p android --profile production`, then submit with `eas submit -p android`. This needs a Google Play developer account (one-time USD 25).

## 4. iPhone

Without an Apple Developer account (USD 99 per year), the app can only be installed as a developer build through **Expo Go**, and Expo Go is for development. TestFlight and the App Store both need that account. The website keeps saying "iPhone sắp có" until it exists.

## 5. Traceability

| Task | What it needs from this |
|---|---|
| DEP-01 | The public API and web addresses (§3 step 3) |
| MOB-01..08 | The app being released |
