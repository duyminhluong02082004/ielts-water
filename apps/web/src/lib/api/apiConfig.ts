// RD-22B: the smallest Web -> API boundary seam — apps/web has never
// called apps/api from the browser before this. Deliberately just a base
// URL getter, not a generic HTTP client/wrapper: no other browser-facing
// apps/api call exists yet to justify more shared machinery than this.
// NEXT_PUBLIC_* is required (not a server-only env var) since Quick
// Translate's fetch call runs in the browser, not in a Next.js server
// context.
//
// PLAT-03: in the browser the default is now same-origin — next.config.ts
// proxies /api/v1/* to the API — so the site works from any address it is
// served on (a LAN IP, a public demo link, a deployed domain) with one URL
// and first-party cookies. Server-side code (server components fetching
// content) still calls the API directly. NEXT_PUBLIC_API_BASE_URL, when set,
// keeps the old direct-call behaviour in the browser too.
const DEFAULT_API_BASE_URL = "http://localhost:3001";

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
  }
  return process.env.NEXT_PUBLIC_API_BASE_URL || "";
}
