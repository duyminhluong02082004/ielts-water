import { getApiBaseUrl } from "./apiConfig";

/**
 * ACC-01's browser client.
 *
 * There is deliberately **no token handling here**. The session lives in an
 * httpOnly cookie the browser attaches by itself, so this file never reads,
 * stores or forwards a credential — which is the point: a token this code
 * could touch would be a token an injected script could touch too.
 *
 * `credentials: "include"` is required on every call because apps/web and
 * apps/api are separate origins (PLAT-01). Without it the browser sends no
 * cookie and every authenticated request looks like a signed-out one, which
 * is a confusing failure to debug — so it is set once, here, rather than at
 * each call site.
 */

export type Account = {
  id: string;
  email: string;
  displayName: string | null;
  role: "LEARNER" | "TEACHER" | "MODERATOR" | "ADMIN";
  emailVerified: boolean;
  createdAt: string;
  /** ACC-11: "/api/v1/auth/avatar?v=…" (own session only), or null. */
  avatarUrl: string | null;
  /** PLAN-01b: only sent by GET /auth/me; true for a learner who still owes the entry test. */
  placementRequired?: boolean;
};

export type AuthFailure =
  | { kind: "invalid_credentials" }
  | { kind: "email_taken" }
  | { kind: "locked" }
  | { kind: "deactivated" }
  // ADM-01: an admin suspended the account (can be appealed) or banned it for good.
  | { kind: "suspended"; contactEmail: string | null }
  | { kind: "banned"; contactEmail: string | null }
  | { kind: "reset_code_invalid" }
  | { kind: "verification_code_invalid" }
  // ACC-09: the password was right but the email is not confirmed yet; a
  // fresh code has been emailed to `email`.
  | { kind: "not_verified"; email: string }
  | { kind: "validation"; fields: Record<string, string> }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type AuthResult =
  | { ok: true; account: Account }
  | { ok: false; failure: AuthFailure };

type ErrorBody = {
  error?: { code?: string; details?: { fields?: Record<string, string>; email?: string; contactEmail?: string | null } };
};

async function send(method: string, path: string, body: unknown): Promise<Response | null> {
  try {
    return await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
  } catch {
    // A genuine network failure and a CORS rejection are indistinguishable
    // from fetch(), exactly as quickTranslateClient.ts already found.
    return null;
  }
}

const post = (path: string, body: unknown) => send("POST", path, body);

/**
 * Maps the API's error envelope onto something the form can act on.
 *
 * The `code` is the contract (PLAT-02 §5) and the only thing branched on;
 * `message` is English developer copy and is never shown to a learner. The
 * Vietnamese a learner reads is chosen by the component from `kind`.
 */
async function toFailure(response: Response): Promise<AuthFailure> {
  let body: ErrorBody = {};
  try {
    body = (await response.json()) as ErrorBody;
  } catch {
    // An error response with no JSON body is still an error.
  }

  const code = body.error?.code;

  if (code === "INVALID_CREDENTIALS") return { kind: "invalid_credentials" };
  if (code === "EMAIL_ALREADY_REGISTERED") return { kind: "email_taken" };
  if (code === "ACCOUNT_TEMPORARILY_LOCKED") return { kind: "locked" };
  if (code === "ACCOUNT_DEACTIVATED") return { kind: "deactivated" };
  if (code === "ACCOUNT_SUSPENDED") return { kind: "suspended", contactEmail: body.error?.details?.contactEmail ?? null };
  if (code === "ACCOUNT_BANNED") return { kind: "banned", contactEmail: body.error?.details?.contactEmail ?? null };
  if (code === "PASSWORD_RESET_CODE_INVALID") return { kind: "reset_code_invalid" };
  if (code === "EMAIL_VERIFICATION_CODE_INVALID") return { kind: "verification_code_invalid" };
  if (code === "EMAIL_NOT_VERIFIED") return { kind: "not_verified", email: body.error?.details?.email ?? "" };
  if (code === "VALIDATION_FAILED") {
    return { kind: "validation", fields: body.error?.details?.fields ?? {} };
  }

  return { kind: "unexpected", status: response.status };
}

export async function register(input: {
  email: string;
  password: string;
  displayName?: string;
  acceptTerms: true;
}): Promise<AuthResult | { ok: true; pendingVerification: string }> {
  const response = await post("/auth/register", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.status === 202) {
    // ACC-09: a code was emailed; signing in happens on the verify page.
    const body = (await response.json()) as { email: string };
    return { ok: true, pendingVerification: body.email };
  }
  if (response.ok) return { ok: true, account: (await response.json()) as Account };

  return { ok: false, failure: await toFailure(response) };
}

export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  const response = await post("/auth/login", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, account: (await response.json()) as Account };

  return { ok: false, failure: await toFailure(response) };
}

/**
 * Always resolves. Logging out is the state the caller wants, so a failure
 * to reach the server must not leave the UI claiming they are still signed
 * in — the caller clears local state either way, and the cookie is the
 * server's to revoke when it next hears from this browser.
 */
export async function logout(): Promise<void> {
  await post("/auth/logout", {});
}

/**
 * The signed-in account, or `null`.
 *
 * `401` is the ordinary answer for a visitor who is not signed in, so it
 * returns `null` rather than throwing. Only a network failure is reported
 * separately, because "we could not tell" and "you are signed out" should
 * not look the same in the header.
 */
/**
 * ACC-02 — updates the display name. `null` clears it.
 *
 * Separate from the auth calls above because it is the one request here that
 * requires an existing session rather than creating one, so a `401` means
 * "your session ended", not "wrong password".
 */
export async function updateAccount(input: {
  displayName: string | null;
}): Promise<AuthResult> {
  const response = await send("PATCH", "/auth/me", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, account: (await response.json()) as Account };

  return { ok: false, failure: await toFailure(response) };
}

/** The browser URL of an account's profile picture, or null. */
export function avatarSrc(account: Pick<Account, "avatarUrl">): string | null {
  return account.avatarUrl ? `${getApiBaseUrl()}${account.avatarUrl}` : null;
}

export type AvatarResult = { ok: true; account: Account } | { ok: false; reason: "network" | "too_large" | "unsupported" | "storage" | "unexpected" };

/** ACC-11 — upload a (browser-cropped) profile picture. */
export async function uploadAvatar(picture: Blob): Promise<AvatarResult> {
  const form = new FormData();
  form.set("avatar", picture, "avatar");
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/avatar`, { method: "POST", credentials: "include", body: form });
  } catch {
    return { ok: false, reason: "network" };
  }
  if (response.ok) return { ok: true, account: (await response.json()) as Account };
  if (response.status === 413) return { ok: false, reason: "too_large" };
  if (response.status === 415) return { ok: false, reason: "unsupported" };
  if (response.status === 503) return { ok: false, reason: "storage" };
  return { ok: false, reason: "unexpected" };
}

export async function removeAvatar(): Promise<AvatarResult> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/avatar`, { method: "DELETE", credentials: "include" });
  } catch {
    return { ok: false, reason: "network" };
  }
  if (response.ok) return { ok: true, account: (await response.json()) as Account };
  return { ok: false, reason: response.status === 503 ? "storage" : "unexpected" };
}

/**
 * ACC-08 — both require the current password, because a live session alone is
 * not enough authorisation to end an account.
 *
 * They return only success or failure: there is no account left to return in
 * either case, and the caller's next move is to leave the page.
 */
async function confirmed(path: string, password: string): Promise<
  { ok: true } | { ok: false; failure: AuthFailure }
> {
  const response = await post(path, { password });
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

/** ACC-07 — one of the learner's own sessions. */
export type SessionSummary = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  current: boolean;
};

export async function fetchSessions(): Promise<
  { ok: true; sessions: SessionSummary[] } | { ok: false }
> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/sessions`, {
      credentials: "include",
    });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  const body = (await response.json()) as { items: SessionSummary[] };
  return { ok: true, sessions: body.items };
}

/**
 * Ends every session except this one. Always resolves: the caller re-reads the
 * list afterwards, which is a more honest source of truth than this return.
 */
export async function revokeOtherSessions(): Promise<void> {
  await post("/auth/sessions/revoke-others", {});
}

/**
 * ACC-06. Returns only success or failure: the one thing that changed is the
 * session cookie, which the browser handles on its own.
 */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; failure: AuthFailure }> {
  const response = await post("/auth/password", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

export const deactivateAccount = (password: string) => confirmed("/auth/deactivate", password);
export const deleteAccount = (password: string) => confirmed("/auth/delete", password);

/**
 * ACC-05 — request a reset link. Always resolves `{ ok: true }` on a real
 * response, whatever the server found: the endpoint deliberately answers the
 * same way for an unknown email as for a real one, so there is nothing for
 * this client to branch on either. Only a genuine network failure is
 * distinguished, because "we could not reach the server" and "check your
 * inbox" must not look the same on screen.
 */
export async function requestPasswordReset(email: string): Promise<{ ok: true } | { ok: false; failure: AuthFailure }> {
  const response = await post("/auth/password-reset/request", { email });
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

/** ACC-09 — set a new password with the 6-digit code that was emailed. */
export async function confirmPasswordReset(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; failure: AuthFailure }> {
  const response = await post("/auth/password-reset/confirm", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

/** ACC-09 — confirm the email with its emailed code; this also signs in. */
export async function verifyEmailCode(input: { email: string; code: string }): Promise<AuthResult> {
  const response = await post("/auth/email-verification/verify", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, account: (await response.json()) as Account };

  return { ok: false, failure: await toFailure(response) };
}

/** ACC-09 — another verification code for someone not signed in yet. Always "sent" on a real response. */
export async function resendEmailCode(email: string): Promise<{ ok: true } | { ok: false; failure: AuthFailure }> {
  const response = await post("/auth/email-verification/resend-code", { email });
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

/**
 * ACC-04 — ask for another verification link. Requires a session, unlike
 * password reset's request call: a learner needing this by definition still
 * has one, since registration issues it automatically.
 */
export async function resendEmailVerification(): Promise<{ ok: true } | { ok: false; failure: AuthFailure }> {
  const response = await post("/auth/email-verification/resend", {});
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true };

  return { ok: false, failure: await toFailure(response) };
}

/** Reactivates a deactivated account and signs in, in one step. */
export async function reactivate(input: { email: string; password: string }): Promise<AuthResult> {
  const response = await post("/auth/reactivate", input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, account: (await response.json()) as Account };

  return { ok: false, failure: await toFailure(response) };
}

export async function fetchAccount(): Promise<
  { ok: true; account: Account | null } | { ok: false }
> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/auth/me`, {
      credentials: "include",
    });
  } catch {
    return { ok: false };
  }

  if (response.status === 401) return { ok: true, account: null };
  if (!response.ok) return { ok: false };

  return { ok: true, account: (await response.json()) as Account };
}
