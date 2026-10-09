import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * The one place the app talks to the IELTS Water API.
 *
 * Base URL, in order:
 *  1. EXPO_PUBLIC_API_URL from .env — e.g. a public demo link
 *     (https://<name>.trycloudflare.com) or a deployed API. Used for APKs.
 *  2. In development, the computer running `expo start` (its LAN address,
 *     from Expo's host URI) on port 3001 — so a phone on the same Wi-Fi works.
 *  3. http://localhost:3001 (the web build on this computer).
 *
 * Auth is the same httpOnly session cookie the website uses: React Native's
 * fetch keeps a native cookie store on Android and iOS (and the browser does
 * on web), so the app never sees or stores the token itself (MOB-02).
 */
function resolveBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  if (host && Platform.OS !== "web") return `http://${host}:3001`;
  return "http://localhost:3001";
}

export const API_BASE_URL = resolveBaseUrl();

/** Where "Mở trên web" links go: EXPO_PUBLIC_WEB_URL, else the API host on the web port. */
export const WEB_BASE_URL = (process.env.EXPO_PUBLIC_WEB_URL || API_BASE_URL.replace(/:3001$/, ":3000")).replace(/\/+$/, "");

export type ApiFailure =
  | { kind: "network"; detail?: string }
  | { kind: "http"; status: number; code: string | null; fields?: Record<string, string>; details?: Record<string, unknown> };

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; failure: ApiFailure };

export async function api<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 90_000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "include",
      signal: controller.signal,
    });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  } finally {
    clearTimeout(timer);
  }

  if (response.ok) {
    const data = response.status === 204 ? (undefined as T) : ((await response.json().catch(() => undefined)) as T);
    return { ok: true, data, status: response.status };
  }
  let code: string | null = null;
  let fields: Record<string, string> | undefined;
  let details: Record<string, unknown> | undefined;
  try {
    const body = (await response.json()) as { error?: { code?: string; details?: Record<string, unknown> & { fields?: Record<string, string> } } };
    code = body.error?.code ?? null;
    fields = body.error?.details?.fields;
    details = body.error?.details;
  } catch {
    code = null;
  }
  return { ok: false, failure: { kind: "http", status: response.status, code, fields, details } };
}

/** The learner's time zone, for day-based numbers (streak, activity). */
export function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
