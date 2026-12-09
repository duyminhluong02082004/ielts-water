import type { ExpoConfig } from "expo/config";

/**
 * MOB-17: app.json turned into code only so a release build can refuse to start without a public https API.
 * Everything below is the old app.json, plus the release fields (permissions, iOS encryption flag, versionCode).
 *
 * A "release build" is an EAS build whose profile is not `development`, or any build with NODE_ENV=production
 * (for example `expo export`, `expo run --variant release`). Plain `expo start` is neither, so it keeps working
 * without EXPO_PUBLIC_API_URL and falls back to the computer's LAN address (see src/lib/api.ts).
 */
function assertReleaseApiUrl(): void {
  const onEas = process.env.EAS_BUILD === "true";
  const profile = process.env.EAS_BUILD_PROFILE;
  const release = (onEas && profile !== "development") || process.env.NODE_ENV === "production";
  if (!release) return;

  const value = process.env.EXPO_PUBLIC_API_URL?.trim();
  let ok = false;
  try {
    ok = !!value && new URL(value).protocol === "https:";
  } catch {
    ok = false;
  }
  if (!ok) {
    throw new Error(
      `EXPO_PUBLIC_API_URL must be set to a public https:// address for a release build (got ${value ? `"${value}"` : "nothing"}). ` +
        "Set it under env in the build profile of apps/mobile/eas.json (or with `eas env:create`). Never ship a build that points at a LAN or http address.",
    );
  }
}

assertReleaseApiUrl();

const config: ExpoConfig = {
  name: "IELTS Water",
  slug: "ielts-water",
  owner: "itsmire",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.ieltswater.app",
    infoPlist: {
      // The app only uses HTTPS from the OS; no custom cryptography, so no export-compliance questionnaire.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#0891B2",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    package: "com.ieltswater.app",
    // Ignored while eas.json uses appVersionSource "remote" (EAS counts it); kept so a local build has a value.
    versionCode: 1,
    // RECORD_AUDIO comes from the expo-audio plugin below. These are added by Expo libraries or its template
    // but the app never uses them: it has no camera screen, writes nothing to shared storage (cache only), and draws no overlays.
    blockedPermissions: ["android.permission.CAMERA", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.SYSTEM_ALERT_WINDOW"],
  },
  web: {
    favicon: "./assets/favicon.png",
    bundler: "metro",
  },
  plugins: [
    "expo-router",
    "expo-status-bar",
    [
      "expo-audio",
      {
        microphonePermission: "IELTS Water dùng micro để ghi âm câu trả lời Speaking của bạn.",
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 160,
        resizeMode: "contain",
        backgroundColor: "#F5FDFF",
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "IELTS Water dùng ảnh bạn chọn làm ảnh đại diện.",
      },
    ],
  ],
  scheme: "ieltswater",
  experiments: {
    typedRoutes: true,
  },
  extra: {
    eas: {
      projectId: "1256809b-07f0-45d7-b3cf-430a687c9db2",
    },
  },
};

export default config;
