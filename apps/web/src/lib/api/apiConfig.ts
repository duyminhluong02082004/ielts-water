// RD-22B: the smallest Web -> API boundary seam — apps/web has never
// called apps/api from the browser before this. Deliberately just a base
// URL getter, not a generic HTTP client/wrapper: no other browser-facing
// apps/api call exists yet to justify more shared machinery than this.
// NEXT_PUBLIC_* is required (not a server-only env var) since Quick
// Translate's fetch call runs in the browser, not in a Next.js server
// context.
const DEFAULT_API_BASE_URL = "http://localhost:3001";

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
}
