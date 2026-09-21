import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";

/**
 * ACC-01 session tokens and the cookie that carries them.
 *
 * **Why an opaque token and not a JWT.** A JWT's advantage is that it can be
 * verified without touching the database; its cost is that it cannot be
 * revoked without one. This product needs revocation — `ACC-08` deletes an
 * account, `ACC-06` will list and end sessions, and logging out must actually
 * end the session rather than ask the browser politely to forget it. Paying a
 * single indexed lookup per request to get that is the right trade at any
 * scale this project will see. An opaque token also has no structure to
 * forge, no algorithm to confuse, and no claims to mis-parse.
 *
 * **Why only a hash is stored.** The database holds `SHA-256(token)`. A leak
 * of the `Session` table therefore yields no usable cookies — the same reason
 * the `User` table holds no passwords. SHA-256 rather than a KDF is correct
 * here and not a shortcut: the token is 32 bytes of CSPRNG output, so there
 * is no low-entropy guess to slow down, and the lookup has to be fast.
 */

export const SESSION_COOKIE_NAME = "ielts_water_session";

/** 30 days. Absolute: a session ends here whatever happened in between. */
export const SESSION_ABSOLUTE_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * How stale `lastUsedAt` must be before a request rewrites it. Without this
 * every authenticated request would issue a write, turning a read-only page
 * view into a database write per request.
 */
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000;

const TOKEN_BYTES = 32;

export function createSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Reads the session cookie without a cookie-parser dependency.
 *
 * Express 5 does not populate `req.cookies` on its own, and pulling in
 * middleware to split a header this project sets itself is more moving parts
 * than the job needs. Only this one cookie is ever read.
 */
export function readSessionCookie(request: Request): string | null {
  const header = request.headers.cookie;
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE_NAME) continue;

    const value = part.slice(separator + 1).trim();
    return value.length > 0 ? decodeURIComponent(value) : null;
  }

  return null;
}

type CookieOptions = {
  isProduction: boolean;
};

/**
 * `httpOnly` so script cannot read it — which is the whole reason the token
 * is not in `localStorage`. `sameSite: "lax"` blocks the cross-site POST that
 * CSRF depends on while still allowing a normal top-level navigation back
 * into the app.
 *
 * **`lax` carries a deployment constraint, and it is the one thing about this
 * file that can silently break in production.** "Same site" is the
 * registrable domain, not the origin: `localhost:3000` → `localhost:3001` is
 * same-site, so local development works, and `app.example.com` →
 * `api.example.com` is same-site too. `app.example.com` → `example-api.net`
 * is **not**, and the cookie would simply never be sent. `DEP-01` must put
 * the API and the web app on one registrable domain, or this becomes
 * `sameSite: "none"` plus real CSRF tokens. Recorded in the ACC-01 record §5.
 *
 * `secure` only outside development, because a local HTTP origin would
 * otherwise drop the cookie and the whole flow would look broken for no
 * visible reason.
 */
export function setSessionCookie(
  response: Response,
  token: string,
  { isProduction }: CookieOptions,
): void {
  response.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: SESSION_ABSOLUTE_LIFETIME_MS,
  });
}

export function clearSessionCookie(
  response: Response,
  { isProduction }: CookieOptions,
): void {
  // The attributes must match those the cookie was set with, or the browser
  // treats this as a different cookie and leaves the original in place.
  response.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
  });
}
