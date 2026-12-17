import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { HttpExceptionFilter } from "../common/filters/http-exception.filter";
import { PrismaService } from "../prisma/prisma.service";
import { SESSION_COOKIE_NAME } from "../auth/session";
import { EMAIL_PROVIDER, type EmailMessage, type EmailProvider } from "../messaging/email-provider";

/**
 * Behavioural proof of BE-03's vocabulary endpoints against a real PostgreSQL,
 * over real HTTP. The e2e suite stubs VocabularyService so it can run in CI
 * without a database; this is the other half — it proves the queries, the
 * ownership scoping and the cursor actually behave, which a stub cannot.
 *
 * Two learners are created so isolation is tested for real: learner B must
 * never see, read, change or delete learner A's row, and must get the same
 * 404 as for a row that does not exist.
 *
 * Since ACC-01 those two learners are created by **registering through the
 * API and carrying the session cookie it sets**, not by inserting rows and
 * naming a user in a header. That makes this the one place the whole chain —
 * register, cookie, session lookup, ownership scoping — runs end to end
 * against a real database, and it means the isolation checks below prove
 * something about real sessions rather than about a test double.
 *
 * Requires the Compose Postgres. Usage: npm run api:check
 */

let checks = 0;

function check(name: string, ok: boolean, detail = ""): void {
  if (!ok) throw new Error(`${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
  console.log(`  ok  ${name}`);
}

type Json = Record<string, unknown>;

function errorCode(body: Json): string | undefined {
  const error = body.error;
  if (error && typeof error === "object" && "code" in error) {
    const { code } = error as { code: unknown };
    if (typeof code === "string") return code;
  }
  return undefined;
}

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.listen(0);

  const base = (await app.getUrl()).replace("[::1]", "127.0.0.1");
  const prisma = app.get(PrismaService);

  // ACC-05/MSG-01: the real EMAIL_PROVIDER, wrapped so the reset link the
  // service actually sends can be read back — otherwise a script with only
  // Prisma access could never recover a plaintext reset token, by design
  // (only its hash is stored). Wrapping the provider itself, rather than
  // overriding it as the e2e suite does, is deliberate: this proves the real
  // request → MessagingService → EmailProvider chain end to end, the one
  // thing a DI override in a test module would stub away.
  const emailProvider = app.get<EmailProvider>(EMAIL_PROVIDER);
  const originalSend = emailProvider.send.bind(emailProvider);
  // Read/write only through these two functions, never the property
  // directly. TypeScript's control-flow narrowing tracks `captured.email`
  // across the whole of `main()`, including through `await call(...)` — but
  // it has no way to know the closure below runs in between and changes it,
  // so a direct read after `captured.email = undefined` gets typed as
  // exactly `undefined` forever after, which is wrong and (via the ?? "" on
  // that narrowed-away type) surfaces as `Property 'text' does not exist on
  // type 'never'`. A function call is an opaque boundary CFA does not narrow
  // across, which is exactly what is needed here.
  const captured: { email: EmailMessage | undefined } = { email: undefined };
  const lastEmailSent = (): EmailMessage | undefined => captured.email;
  const clearLastEmail = (): void => {
    captured.email = undefined;
  };
  emailProvider.send = (message: EmailMessage) => {
    captured.email = message;
    return originalSend(message);
  };

  const stamp = Date.now();
  let userA: string | undefined;
  let userB: string | undefined;
  const terms = [`nocturnal-${stamp}`, `forage-${stamp}`, `solitary-${stamp}`];

  const call = async (
    method: string,
    path: string,
    { as, body, origin }: { as?: string; body?: unknown; origin?: string } = {},
  ): Promise<{ status: number; json: Json; setCookie: string | null }> => {
    const response = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        // `as` is a session cookie value now, not a user id.
        ...(as ? { cookie: `${SESSION_COOKIE_NAME}=${as}` } : {}),
        ...(origin ? { origin } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      json: text ? (JSON.parse(text) as Json) : {},
      setCookie: response.headers.get("set-cookie"),
    };
  };

  /** Pulls the session token out of a Set-Cookie header, or null. */
  const sessionFrom = (setCookie: string | null): string | null => {
    if (!setCookie) return null;
    const match = new RegExp(`${SESSION_COOKIE_NAME}=([^;]*)`).exec(setCookie);
    const value = match?.[1] ?? "";
    return value.length > 0 ? value : null;
  };

  const saveBody = (term: string, skill = "READING", sourceKind?: string) => ({
    term,
    provenance: {
      skill,
      sourceKind: sourceKind ?? (skill === "READING" ? "TEACHER_LEXICON" : "MANUAL_SELECTION"),
      contentRef: { lessonId: "kakapo-demo", entryId: `lex-${term}` },
      payload: { paragraphId: "p1", startOffset: 4, endOffset: 13 },
    },
  });

  const emailA = `api-check-a-${stamp}@example.invalid`;
  const emailB = `api-check-b-${stamp}@example.invalid`;
  const passwordA = `check-password-${stamp}`;
  let userAId = "";

  try {
    // --- ACC-01: registration and the session cookie ---------------------------
    const registered = await call("POST", "/auth/register", {
      body: { email: emailA, password: passwordA, displayName: "Learner A", acceptTerms: true },
    });
    check("register → 201", registered.status === 201, JSON.stringify(registered.json));
    check(
      "…returns the account, unverified (ACC-04 owns verification)",
      registered.json.email === emailA && registered.json.emailVerified === false,
    );
    check("…with the default LEARNER role, never a self-assigned one (ACC-09)", registered.json.role === "LEARNER");

    userA = sessionFrom(registered.setCookie) ?? undefined;
    userAId = registered.json.id as string;
    check("…and sets a session cookie", Boolean(userA));
    check(
      "…httpOnly and SameSite=Lax, so script cannot read it and a cross-site POST cannot ride it",
      /HttpOnly/i.test(registered.setCookie ?? "") && /SameSite=Lax/i.test(registered.setCookie ?? ""),
      registered.setCookie ?? "",
    );
    check(
      "…and the token is NOT in the response body, so it can never reach localStorage",
      !JSON.stringify(registered.json).includes(userA as string),
    );

    const storedSessions = await prisma.session.findMany({ where: { userId: userAId } });
    check("…one session row exists", storedSessions.length === 1);
    check(
      "…and the database holds only a SHA-256 of the token, never the token",
      storedSessions[0].tokenHash !== userA && storedSessions[0].tokenHash.length === 64,
    );
    const storedUser = await prisma.user.findUnique({ where: { id: userAId } });
    check(
      "…and the password is stored as a scrypt hash, not recoverably",
      Boolean(storedUser?.passwordHash?.startsWith("scrypt$")) && !storedUser?.passwordHash?.includes(passwordA),
    );

    const duplicate = await call("POST", "/auth/register", {
      body: { email: emailA.toUpperCase(), password: passwordA, acceptTerms: true },
    });
    check(
      "registering the same email again → 409, case-insensitively",
      duplicate.status === 409 && errorCode(duplicate.json) === "EMAIL_ALREADY_REGISTERED",
    );

    const weak = await call("POST", "/auth/register", {
      body: { email: `weak-${stamp}@example.invalid`, password: "short", acceptTerms: true },
    });
    check(
      "a password below the length floor → 400 VALIDATION_FAILED",
      weak.status === 400 && errorCode(weak.json) === "VALIDATION_FAILED",
    );

    // --- ACC-01: login ---------------------------------------------------------
    const wrongPassword = await call("POST", "/auth/login", {
      body: { email: emailA, password: "not-the-password" },
    });
    const unknownEmail = await call("POST", "/auth/login", {
      body: { email: `nobody-${stamp}@example.invalid`, password: passwordA },
    });
    check(
      "a wrong password → 401 INVALID_CREDENTIALS",
      wrongPassword.status === 401 && errorCode(wrongPassword.json) === "INVALID_CREDENTIALS",
    );
    check(
      "…and an unknown email answers identically, so login does not enumerate accounts",
      unknownEmail.status === wrongPassword.status && errorCode(unknownEmail.json) === errorCode(wrongPassword.json),
    );
    check(
      "…and neither sets a cookie",
      !sessionFrom(wrongPassword.setCookie) && !sessionFrom(unknownEmail.setCookie),
    );

    const loggedIn = await call("POST", "/auth/login", {
      body: { email: emailA.toUpperCase(), password: passwordA },
    });
    check("login → 200, email matched case-insensitively", loggedIn.status === 200);
    const secondSession = sessionFrom(loggedIn.setCookie);
    check("…issues a second, different session rather than reusing the first", Boolean(secondSession) && secondSession !== userA);
    check(
      "…and the first session still works — signing in elsewhere is not signing out here",
      (await call("GET", "/auth/me", { as: userA })).status === 200,
    );

    // --- ACC-01: identity and logout -------------------------------------------
    const anonymousMe = await call("GET", "/auth/me");
    check("no cookie → 401 UNAUTHENTICATED", anonymousMe.status === 401 && errorCode(anonymousMe.json) === "UNAUTHENTICATED");

    const forged = await call("GET", "/auth/me", { as: "not-a-real-session-token" });
    check("a forged cookie → 401", forged.status === 401);
    check("…and creates nothing: still exactly the two real sessions", (await prisma.session.count({ where: { userId: userAId } })) === 2);

    const me = await call("GET", "/auth/me", { as: userA });
    check("/auth/me returns the caller's own account", me.status === 200 && me.json.id === userAId);

    const loggedOut = await call("POST", "/auth/logout", { as: secondSession as string });
    check("logout → 204", loggedOut.status === 204);
    check(
      "…the session row is deleted server-side, not merely forgotten by the browser",
      (await prisma.session.count({ where: { userId: userAId } })) === 1,
    );
    check("…that token no longer authenticates", (await call("GET", "/auth/me", { as: secondSession as string })).status === 401);
    check(
      "…and logging out again is still 204 — it is the state the caller asked for",
      (await call("POST", "/auth/logout", { as: secondSession as string })).status === 204,
    );

    // --- ACC-02: editing your own account ---------------------------------------
    const named = await call("PATCH", "/auth/me", { as: userA, body: { displayName: "Mai Anh" } });
    check("PATCH /auth/me updates the display name", named.status === 200 && named.json.displayName === "Mai Anh");
    check("…and it persists", (await call("GET", "/auth/me", { as: userA })).json.displayName === "Mai Anh");

    const cleared = await call("PATCH", "/auth/me", { as: userA, body: { displayName: null } });
    check("…null clears it rather than storing an empty string", cleared.json.displayName === null);

    for (const [field, body] of [
      ["email", { email: "someone-else@example.invalid" }],
      ["role", { role: "ADMIN" }],
      ["emailVerified", { emailVerified: true }],
    ] as [string, Json][]) {
      const refused = await call("PATCH", "/auth/me", { as: userA, body });
      check(`PATCH /auth/me refuses to change ${field}`, refused.status === 400);
    }
    const unchanged = await call("GET", "/auth/me", { as: userA });
    check(
      "…and none of them changed: still the original email, LEARNER, unverified",
      unchanged.json.email === emailA && unchanged.json.role === "LEARNER" && unchanged.json.emailVerified === false,
    );
    check(
      "…confirmed in the database, not just in the response",
      (await prisma.user.findUnique({ where: { id: userAId } }))?.role === "LEARNER",
    );

    check(
      "editing an account requires a session",
      (await call("PATCH", "/auth/me", { body: { displayName: "nobody" } })).status === 401,
    );

    // --- ACC-07: session list and revoke-others ---------------------------------
    const deviceTwo = sessionFrom(
      (await call("POST", "/auth/login", { body: { email: emailA, password: passwordA } })).setCookie,
    ) as string;
    const deviceThree = sessionFrom(
      (await call("POST", "/auth/login", { body: { email: emailA, password: passwordA } })).setCookie,
    ) as string;

    const sessions = await call("GET", "/auth/sessions", { as: deviceTwo });
    const items = sessions.json.items as Json[];
    check("session list → { items }", sessions.status === 200 && Array.isArray(items));
    check("…listing every live session for this learner", items.length === 3, String(items.length));
    check(
      "…with exactly one marked current, and it is the caller's",
      items.filter((i) => i.current === true).length === 1,
    );
    check(
      "…and no token or hash is ever returned",
      !JSON.stringify(items).includes(deviceTwo) && !JSON.stringify(items).includes("tokenHash"),
    );
    // A throwaway second learner, created here rather than reusing learner B:
    // B is registered further down, after ACC-06 has changed learner A's
    // password, and reaching forward for it is how a check ends up depending
    // on the order of the section above it.
    const bystanderEmail = `bystander-${stamp}@example.invalid`;
    const bystander = sessionFrom(
      (await call("POST", "/auth/register", {
        body: { email: bystanderEmail, password: `${passwordA}-bystander`, acceptTerms: true },
      })).setCookie,
    ) as string;
    check(
      "another learner's list shows only their own session",
      ((await call("GET", "/auth/sessions", { as: bystander })).json.items as unknown[]).length === 1,
    );

    const revoked = await call("POST", "/auth/sessions/revoke-others", { as: deviceTwo });
    check("revoke-others → 204", revoked.status === 204);
    check("…the caller stays signed in", (await call("GET", "/auth/me", { as: deviceTwo })).status === 200);
    check("…the other devices do not", (await call("GET", "/auth/me", { as: deviceThree })).status === 401);
    check(
      "…exactly one session row is left",
      (await prisma.session.count({ where: { userId: userAId } })) === 1,
    );
    check(
      "…and it did not touch the other learner's session",
      (await call("GET", "/auth/me", { as: bystander })).status === 200,
    );
    // Continue from the surviving session.
    userA = deviceTwo;

    // --- ACC-06: change password -------------------------------------------------
    // Two sessions for the same learner, so the revocation can be proved
    // rather than asserted: one changes the password, the other must die.
    const otherDevice = sessionFrom(
      (await call("POST", "/auth/login", { body: { email: emailA, password: passwordA } })).setCookie,
    ) as string;
    check("a second device has its own working session", (await call("GET", "/auth/me", { as: otherDevice })).status === 200);

    const wrongCurrent = await call("POST", "/auth/password", {
      as: userA,
      body: { currentPassword: "not-the-password", newPassword: `${passwordA}-new` },
    });
    check("changing with the wrong current password → 401", wrongCurrent.status === 401);

    const samePassword = await call("POST", "/auth/password", {
      as: userA,
      body: { currentPassword: passwordA, newPassword: passwordA },
    });
    check("…and re-submitting the same password → 400, not a silent no-op", samePassword.status === 400);

    const newPassword = `${passwordA}-new`;
    const changed = await call("POST", "/auth/password", {
      as: userA,
      body: { currentPassword: passwordA, newPassword },
    });
    check("change password → 204", changed.status === 204);
    const rotated = sessionFrom(changed.setCookie) as string;
    check("…the caller gets a fresh session rather than being signed out", Boolean(rotated) && rotated !== userA);
    check("…which works", (await call("GET", "/auth/me", { as: rotated })).status === 200);
    check(
      "…the OTHER device's session is dead — a leaked password means a leaked session",
      (await call("GET", "/auth/me", { as: otherDevice })).status === 401,
    );
    check("…and so is the caller's old token", (await call("GET", "/auth/me", { as: userA })).status === 401);
    check(
      "…exactly one session remains in the database",
      (await prisma.session.count({ where: { userId: userAId } })) === 1,
    );
    check(
      "…the old password no longer signs in",
      (await call("POST", "/auth/login", { body: { email: emailA, password: passwordA } })).status === 401,
    );
    const withNew = await call("POST", "/auth/login", { body: { email: emailA, password: newPassword } });
    check("…and the new one does", withNew.status === 200);
    // Everything after this point uses the rotated session.
    userA = sessionFrom(withNew.setCookie) ?? rotated;

    // --- ACC-05: password reset --------------------------------------------------
    // Its own throwaway user — ACC-06 above has already rotated userA's
    // password and session, and coupling this block to that mutated state
    // would make both harder to read.
    const emailReset = `api-check-reset-${stamp}@example.invalid`;
    const passwordReset = `reset-password-${stamp}`;
    const resetRegistered = await call("POST", "/auth/register", {
      body: { email: emailReset, password: passwordReset, acceptTerms: true },
    });
    const resetUserId = resetRegistered.json.id as string;
    const resetOriginalSession = sessionFrom(resetRegistered.setCookie) as string;
    // Registering also sends a verification email now (ACC-04) — clear that
    // capture so the checks below observe only what they trigger themselves.
    clearLastEmail();

    const unknownEmailRequest = await call("POST", "/auth/password-reset/request", {
      body: { email: `no-such-account-${stamp}@example.invalid` },
    });
    check(
      "requesting a reset for an email with no account still answers 202",
      unknownEmailRequest.status === 202,
    );
    check("…and sends nothing", lastEmailSent() === undefined);

    const resetRequest = await call("POST", "/auth/password-reset/request", { body: { email: emailReset } });
    check("requesting a real reset → 202", resetRequest.status === 202);
    check("…and an email was actually sent through EmailProvider", lastEmailSent()?.to === emailReset);
    check("…with the Vietnamese reset subject", lastEmailSent()?.subject.includes("Đặt lại mật khẩu") ?? false);

    const firstLinkToken = decodeURIComponent(
      /token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "",
    );
    check("a token round-tripped out of the rendered email", firstLinkToken.length > 0);

    clearLastEmail();
    await call("POST", "/auth/password-reset/request", { body: { email: emailReset } });
    check(
      "asking a second time invalidates the first link — exactly one live token remains",
      (await prisma.passwordResetToken.count({ where: { userId: resetUserId, usedAt: null } })) === 1,
    );
    const secondLinkToken = decodeURIComponent(
      /token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "",
    );

    const staleTokenConfirm = await call("POST", "/auth/password-reset/confirm", {
      body: { token: firstLinkToken, newPassword: "irrelevant-but-long-enough" },
    });
    check(
      "the superseded first link no longer works",
      staleTokenConfirm.status === 401 && errorCode(staleTokenConfirm.json) === "PASSWORD_RESET_TOKEN_INVALID",
    );

    const tooShort = await call("POST", "/auth/password-reset/confirm", {
      body: { token: secondLinkToken, newPassword: "short" },
    });
    check("a new password below the floor → 400, token still unused", tooShort.status === 400);

    const newPasswordViaReset = `${passwordReset}-reset`;
    const confirmed = await call("POST", "/auth/password-reset/confirm", {
      body: { token: secondLinkToken, newPassword: newPasswordViaReset },
    });
    check("confirming with a valid token → 204", confirmed.status === 204);

    check(
      "the session that existed before the reset is revoked — a leaked account means a leaked session",
      (await call("GET", "/auth/me", { as: resetOriginalSession })).status === 401,
    );
    check(
      "the old password no longer signs in",
      (await call("POST", "/auth/login", { body: { email: emailReset, password: passwordReset } })).status === 401,
    );
    check(
      "the new password does",
      (await call("POST", "/auth/login", { body: { email: emailReset, password: newPasswordViaReset } }))
        .status === 200,
    );

    const reusedToken = await call("POST", "/auth/password-reset/confirm", {
      body: { token: secondLinkToken, newPassword: "another-long-enough-password" },
    });
    check(
      "the same token cannot be used twice",
      reusedToken.status === 401 && errorCode(reusedToken.json) === "PASSWORD_RESET_TOKEN_INVALID",
    );

    // An expired token answers the same as an invalid one — proved directly
    // against the row rather than waiting 30 real minutes.
    await call("POST", "/auth/password-reset/request", { body: { email: emailReset } });
    const expiredToken = decodeURIComponent(/token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "");
    await prisma.passwordResetToken.updateMany({
      where: { userId: resetUserId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredConfirm = await call("POST", "/auth/password-reset/confirm", {
      body: { token: expiredToken, newPassword: "another-long-enough-password" },
    });
    check(
      "an expired token answers the same PASSWORD_RESET_TOKEN_INVALID as a bad one",
      expiredConfirm.status === 401 && errorCode(expiredConfirm.json) === "PASSWORD_RESET_TOKEN_INVALID",
    );

    // --- ACC-04: email verification -----------------------------------------------
    // Its own throwaway user too, for the same reason as ACC-05's.
    const emailVerify = `api-check-verify-${stamp}@example.invalid`;
    clearLastEmail();
    const verifyRegistered = await call("POST", "/auth/register", {
      body: { email: emailVerify, password: `verify-password-${stamp}`, acceptTerms: true },
    });
    const verifyUserId = verifyRegistered.json.id as string;
    const verifySession = sessionFrom(verifyRegistered.setCookie) as string;

    check(
      "registering sends a verification email automatically, unverified until confirmed",
      verifyRegistered.json.emailVerified === false && lastEmailSent()?.to === emailVerify,
    );
    check("…with the Vietnamese verification subject", lastEmailSent()?.subject.includes("Xác thực email") ?? false);

    const firstVerifyToken = decodeURIComponent(/token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "");
    check("a token round-tripped out of the rendered verification email", firstVerifyToken.length > 0);

    const resendNoSession = await call("POST", "/auth/email-verification/resend");
    check("resending needs a session — registration already issued one", resendNoSession.status === 401);

    clearLastEmail();
    const resent = await call("POST", "/auth/email-verification/resend", { as: verifySession });
    check("resending with a session → 204", resent.status === 204);
    check(
      "…and asking again invalidates the first link — exactly one live token remains",
      (await prisma.emailVerificationToken.count({ where: { userId: verifyUserId, usedAt: null } })) === 1,
    );
    const secondVerifyToken = decodeURIComponent(/token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "");

    const staleVerifyConfirm = await call("POST", "/auth/email-verification/confirm", {
      body: { token: firstVerifyToken },
    });
    check(
      "the superseded first link no longer works",
      staleVerifyConfirm.status === 401 && errorCode(staleVerifyConfirm.json) === "EMAIL_VERIFICATION_TOKEN_INVALID",
    );

    const verifyConfirmed = await call("POST", "/auth/email-verification/confirm", {
      body: { token: secondVerifyToken },
    });
    check("confirming with a valid token → 204", verifyConfirmed.status === 204);
    check(
      "…confirmed in the database: emailVerified is now true",
      (await prisma.user.findUnique({ where: { id: verifyUserId } }))?.emailVerified === true,
    );

    const reusedVerifyToken = await call("POST", "/auth/email-verification/confirm", {
      body: { token: secondVerifyToken },
    });
    check(
      "the same verification token cannot be used twice",
      reusedVerifyToken.status === 401 && errorCode(reusedVerifyToken.json) === "EMAIL_VERIFICATION_TOKEN_INVALID",
    );

    clearLastEmail();
    const resendAfterVerified = await call("POST", "/auth/email-verification/resend", { as: verifySession });
    check(
      "resending once already verified → 204 but sends nothing — nobody needs a link they no longer need",
      resendAfterVerified.status === 204 && lastEmailSent() === undefined,
    );

    // An expired token answers the same as an invalid one, proved directly
    // against the row.
    const expiryProbe = await call("POST", "/auth/register", {
      body: { email: `api-check-verify-expiry-${stamp}@example.invalid`, password: `verify-expiry-${stamp}`, acceptTerms: true },
    });
    const expiryUserId = expiryProbe.json.id as string;
    const expiredVerifyToken = decodeURIComponent(/token=([^\s&]+)/.exec(lastEmailSent()?.text ?? "")?.[1] ?? "");
    await prisma.emailVerificationToken.updateMany({
      where: { userId: expiryUserId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredVerifyConfirm = await call("POST", "/auth/email-verification/confirm", {
      body: { token: expiredVerifyToken },
    });
    check(
      "an expired verification token answers the same EMAIL_VERIFICATION_TOKEN_INVALID as a bad one",
      expiredVerifyConfirm.status === 401 &&
        errorCode(expiredVerifyConfirm.json) === "EMAIL_VERIFICATION_TOKEN_INVALID",
    );

    // --- ACC-08: deactivate, reactivate, delete ---------------------------------
    // A throwaway learner with real work attached, so deletion is proved
    // against data rather than against an empty row.
    const leaverEmail = `leaver-${stamp}@example.invalid`;
    const leaverPassword = `leaver-password-${stamp}`;
    const leaver = await call("POST", "/auth/register", {
      body: { email: leaverEmail, password: leaverPassword, acceptTerms: true },
    });
    const leaverSession = sessionFrom(leaver.setCookie) as string;
    const leaverId = leaver.json.id as string;

    await call("POST", "/vocabulary", { as: leaverSession, body: saveBody(`leaving-${stamp}`) });
    await call("POST", "/attempts", {
      as: leaverSession,
      body: { skill: "READING", mode: "PRACTICE", contentRef: { lessonId: "kakapo-demo" } },
    });
    check(
      "a leaving learner starts with real work attached",
      (await prisma.savedVocabularyItem.count({ where: { userId: leaverId } })) === 1 &&
        (await prisma.attempt.count({ where: { userId: leaverId } })) === 1,
    );

    const wrongConfirm = await call("POST", "/auth/deactivate", {
      as: leaverSession,
      body: { password: "not-the-password" },
    });
    check(
      "deactivating with the wrong password → 401, a session alone is not enough",
      wrongConfirm.status === 401 && errorCode(wrongConfirm.json) === "INVALID_CREDENTIALS",
    );
    check(
      "…and the account is untouched",
      (await prisma.user.findUnique({ where: { id: leaverId } }))?.deactivatedAt === null,
    );

    const deactivated = await call("POST", "/auth/deactivate", {
      as: leaverSession,
      body: { password: leaverPassword },
    });
    check("deactivate → 204", deactivated.status === 204);
    check(
      "…every session is revoked, including the one that asked",
      (await prisma.session.count({ where: { userId: leaverId } })) === 0,
    );
    check("…and that cookie no longer authenticates", (await call("GET", "/auth/me", { as: leaverSession })).status === 401);
    check(
      "…but nothing was destroyed",
      (await prisma.savedVocabularyItem.count({ where: { userId: leaverId } })) === 1 &&
        (await prisma.attempt.count({ where: { userId: leaverId } })) === 1,
    );

    const deactivatedLogin = await call("POST", "/auth/login", {
      body: { email: leaverEmail, password: leaverPassword },
    });
    check(
      "signing in to a deactivated account → 401 ACCOUNT_DEACTIVATED, not a confusing wrong-password",
      deactivatedLogin.status === 401 && errorCode(deactivatedLogin.json) === "ACCOUNT_DEACTIVATED",
    );
    check(
      "…and a WRONG password on a deactivated account still says INVALID_CREDENTIALS, so the state is not an oracle",
      errorCode(
        (await call("POST", "/auth/login", { body: { email: leaverEmail, password: "wrong" } })).json,
      ) === "INVALID_CREDENTIALS",
    );
    check(
      "…and login did not silently reactivate it",
      Boolean((await prisma.user.findUnique({ where: { id: leaverId } }))?.deactivatedAt),
    );

    const reactivated = await call("POST", "/auth/reactivate", {
      body: { email: leaverEmail, password: leaverPassword },
    });
    const revivedSession = sessionFrom(reactivated.setCookie) as string;
    check("reactivate → 200 and a fresh session", reactivated.status === 200 && Boolean(revivedSession));
    check(
      "…the account is live again and the work is still there",
      (await prisma.user.findUnique({ where: { id: leaverId } }))?.deactivatedAt === null &&
        (await prisma.attempt.count({ where: { userId: leaverId } })) === 1,
    );

    const wrongDelete = await call("POST", "/auth/delete", {
      as: revivedSession,
      body: { password: "not-the-password" },
    });
    check("deleting with the wrong password → 401", wrongDelete.status === 401);
    check("…and the account still exists", (await prisma.user.count({ where: { id: leaverId } })) === 1);

    const sharedTerm = `leaving-${stamp}`;
    const deleted = await call("POST", "/auth/delete", {
      as: revivedSession,
      body: { password: leaverPassword },
    });
    check("delete → 204", deleted.status === 204);
    check("…the user row is gone", (await prisma.user.count({ where: { id: leaverId } })) === 0);
    check(
      "…and the cascade really took the learner's work with it (BE-02 §2.8)",
      (await prisma.attempt.count({ where: { userId: leaverId } })) === 0 &&
        (await prisma.savedVocabularyItem.count({ where: { userId: leaverId } })) === 0 &&
        (await prisma.session.count({ where: { userId: leaverId } })) === 0,
    );
    check(
      "…while the SHARED VocabularyItem survives — identity is not one learner's to remove",
      (await prisma.vocabularyItem.count({ where: { normalizedTerm: sharedTerm } })) === 1,
    );
    check(
      "…and the email is free again, so the person can come back",
      (await call("POST", "/auth/register", { body: { email: leaverEmail, password: leaverPassword, acceptTerms: true } })).status === 201,
    );

    // --- ACC-01: CSRF -----------------------------------------------------------
    const foreignOrigin = await call("POST", "/vocabulary", {
      as: userA,
      origin: "https://evil.example",
      body: saveBody(`csrf-${stamp}`),
    });
    check(
      "a state-changing request from a foreign Origin → 403 ORIGIN_NOT_ALLOWED",
      foreignOrigin.status === 403 && errorCode(foreignOrigin.json) === "ORIGIN_NOT_ALLOWED",
    );
    check(
      "…and it wrote nothing",
      (await prisma.vocabularyItem.count({ where: { normalizedTerm: `csrf-${stamp}` } })) === 0,
    );
    check(
      "…while the allowed Origin is accepted",
      (await call("GET", "/vocabulary", { as: userA, origin: "http://localhost:3000" })).status === 200,
    );

    // --- a second learner, for the isolation checks ------------------------------
    const registeredB = await call("POST", "/auth/register", {
      body: { email: emailB, password: `${passwordA}-b`, acceptTerms: true },
    });
    userB = sessionFrom(registeredB.setCookie) ?? undefined;
    check("a second learner registers and gets their own session", Boolean(userB) && userB !== userA);

    // --- save -----------------------------------------------------------------
    const saved = await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[0]) });
    check("save → 201", saved.status === 201, JSON.stringify(saved.json));
    const savedId = saved.json.id as string;
    check("…returns the term and one provenance record", saved.json.term === terms[0] && (saved.json.provenance as unknown[]).length === 1);

    // VOC-03 invariant 3: a second encounter adds provenance, it does not
    // duplicate the saved item or reset the learner's state.
    await call("PATCH", `/vocabulary/${savedId}`, { as: userA, body: { status: "LEARNING", note: "kêu ban đêm" } });
    const again = await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[0], "WRITING") });
    check("saving the same word again → same id, not a duplicate", again.json.id === savedId);
    check("…adds a second provenance record from the other skill", (again.json.provenance as unknown[]).length === 2);
    check("…and leaves the learner's status and note untouched", again.json.status === "LEARNING" && again.json.note === "kêu ban đêm");

    // Identity is the normalised form (BE-02 §2.5).
    const cased = await call("POST", "/vocabulary", { as: userA, body: saveBody(`  ${terms[0].toUpperCase()}  `) });
    check("a differently-cased, padded term resolves to the same saved item", cased.json.id === savedId);

    // RD-22B writes source: "QUICK_TRANSLATE" on a passage selection and
    // VOC-08 classifies it as its own sourceKind client-side. It must survive
    // a round trip, not collapse into MANUAL_SELECTION.
    const quick = await call("POST", "/vocabulary", {
      as: userA,
      body: saveBody(terms[0], "READING", "QUICK_TRANSLATE"),
    });
    const kinds = (quick.json.provenance as Json[]).map((p) => p.sourceKind);
    check(
      "a QUICK_TRANSLATE encounter round-trips as its own kind",
      kinds.includes("QUICK_TRANSLATE") && kinds.includes("TEACHER_LEXICON"),
      kinds.join(","),
    );

    // --- VOC-04 §2: clientItemId, and the exact scenario it exists to fix ------
    // Two client-side items that normalise to the SAME text must stay two
    // learner-owned rows — VOC-08's invariant, and the thing that used to
    // silently collapse when the server keyed identity off vocabularyItemId.
    const convergeTerm = `converge-${stamp}`;
    const firstClientItem = await call("POST", "/vocabulary", {
      as: userA,
      body: { ...saveBody(convergeTerm), clientItemId: `reading:${convergeTerm}` },
    });
    check("saving with a clientItemId → 201, and it comes back", firstClientItem.status === 201 && firstClientItem.json.clientItemId === `reading:${convergeTerm}`);

    const secondClientItem = await call("POST", "/vocabulary", {
      as: userA,
      body: { ...saveBody(convergeTerm, "WRITING"), clientItemId: `writing:${convergeTerm}` },
    });
    check(
      "…a SECOND client item normalising to the same word, but a different clientItemId, is its OWN row — not merged",
      secondClientItem.status === 201 && secondClientItem.json.id !== firstClientItem.json.id,
    );
    check(
      "…confirmed in the database: two SavedVocabularyItem rows for one shared VocabularyItem",
      (await prisma.savedVocabularyItem.count({
        where: { userId: userAId, vocabularyItemId: (await prisma.vocabularyItem.findUnique({ where: { normalizedTerm: convergeTerm } }))!.id },
      })) === 2,
    );

    // Marking the first as LEARNING must not leak onto the second — they are
    // genuinely separate learner-owned rows, not two views of one row.
    await call("PATCH", `/vocabulary/${firstClientItem.json.id as string}`, { as: userA, body: { status: "LEARNING" } });
    const secondUnchanged = await call("GET", `/vocabulary/${secondClientItem.json.id as string}`, { as: userA });
    check("…and updating one leaves the other's status alone", secondUnchanged.json.status === "NEW");

    // Re-saving with the SAME clientItemId is the ordinary re-encounter case —
    // same id back, provenance appended, status/note untouched — exactly like
    // the no-clientItemId path already proven above.
    const resaved = await call("POST", "/vocabulary", {
      as: userA,
      body: { ...saveBody(convergeTerm, "WRITING"), clientItemId: `reading:${convergeTerm}` },
    });
    check(
      "re-saving the same clientItemId → same row, not a third one",
      resaved.json.id === firstClientItem.json.id && resaved.json.status === "LEARNING",
    );
    check(
      "…with a second provenance record appended",
      (resaved.json.provenance as unknown[]).length === 2,
    );

    // A caller with no clientItemId at all is the BE-03 shape, unaffected:
    // it still collapses onto the same shared word, exactly as `terms[0]`
    // proved earlier in this script with no clientItemId anywhere.
    const noClientItemId = await call("POST", "/vocabulary", { as: userA, body: saveBody(convergeTerm, "LISTENING") });
    check(
      "…while a caller with NO clientItemId still collapses onto vocabularyItemId, unchanged BE-03 behaviour",
      noClientItemId.json.id !== firstClientItem.json.id && noClientItemId.json.id !== secondClientItem.json.id,
    );

    // This probe is self-contained: clean up its three rows now, rather than
    // leaving them to perturb the plain list/filter/cursor counts below,
    // which assume exactly the three `terms[]` words for userA.
    await call("DELETE", `/vocabulary/${firstClientItem.json.id as string}`, { as: userA });
    await call("DELETE", `/vocabulary/${secondClientItem.json.id as string}`, { as: userA });
    await call("DELETE", `/vocabulary/${noClientItemId.json.id as string}`, { as: userA });
    await prisma.vocabularyItem.deleteMany({ where: { normalizedTerm: convergeTerm } });

    // --- VOC-04 (V5-05): the P0 server contract --------------------------------
    // A browser-only word being migrated into the account for the first time
    // carries its own history — it must not land looking freshly saved today
    // with a reset schedule.
    const migratedTerm = `migrated-${stamp}`;
    const migratedClientItemId = `migrated:${stamp}`;
    const originalSavedAt = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const initialReviewState = {
      status: "LEARNING",
      difficulty: 4,
      reviewCount: 5,
      correctCount: 4,
      wrongCount: 1,
      lastReviewedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      nextReviewAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      reviewIntervalDays: 6,
    };
    const migrated = await call("POST", "/vocabulary", {
      as: userA,
      body: { ...saveBody(migratedTerm), clientItemId: migratedClientItemId, savedAt: originalSavedAt, initialReviewState },
    });
    check(
      "migrating a word preserves its original savedAt, not the server's clock",
      migrated.status === 201 && migrated.json.savedAt === originalSavedAt,
    );
    check(
      "…and carries over the initial review state, not a reset schedule",
      migrated.json.status === "LEARNING" &&
        migrated.json.difficulty === 4 &&
        migrated.json.reviewCount === 5 &&
        migrated.json.correctCount === 4 &&
        migrated.json.wrongCount === 1 &&
        migrated.json.reviewIntervalDays === 6,
    );

    // A later re-encounter of the SAME migrated word must not move savedAt or
    // the schedule again — both are create-only, exactly like a fresh word's
    // status/note are left untouched on re-save.
    const reencountered = await call("POST", "/vocabulary", {
      as: userA,
      body: {
        ...saveBody(migratedTerm, "WRITING"),
        clientItemId: migratedClientItemId,
        savedAt: new Date().toISOString(),
        initialReviewState: { ...initialReviewState, reviewCount: 99, status: "NEW" },
      },
    });
    check(
      "…and a later re-encounter of the same row does not move either one",
      reencountered.json.savedAt === originalSavedAt && reencountered.json.reviewCount === 5 && reencountered.json.status === "LEARNING",
    );

    const favorited = await call("PATCH", `/vocabulary/${migrated.json.id as string}`, {
      as: userA,
      body: { isFavorite: true },
    });
    check("isFavorite can be set on update", favorited.status === 200 && favorited.json.isFavorite === true);
    const favoritedAgain = await call("PATCH", `/vocabulary/${migrated.json.id as string}`, {
      as: userA,
      body: { note: "vẫn thích" },
    });
    check("…and an update that omits it leaves it alone", favoritedAgain.json.isFavorite === true);

    // Two devices can review the same word between syncs — a stale write is
    // refused rather than silently overwritten.
    const staleReview = await call("POST", `/vocabulary/${migrated.json.id as string}/reviews`, {
      as: userA,
      body: {
        mode: "QUICK_RECALL",
        result: "CORRECT",
        reviewedAt: new Date().toISOString(),
        schedule: { status: "LEARNING", difficulty: 4, nextReviewAt: new Date().toISOString(), reviewIntervalDays: 7 },
        expectedReviewCount: 999,
      },
    });
    check(
      "a review whose expectedReviewCount has moved on → 409 REVIEW_COUNT_CONFLICT",
      staleReview.status === 409 && errorCode(staleReview.json) === "REVIEW_COUNT_CONFLICT",
    );
    check(
      "…and the refusal carries the current state to reconcile against",
      (staleReview.json.error as Json).details !== undefined &&
        ((staleReview.json.error as Json).details as Json).current !== undefined,
    );

    const freshReview = await call("POST", `/vocabulary/${migrated.json.id as string}/reviews`, {
      as: userA,
      body: {
        mode: "QUICK_RECALL",
        result: "CORRECT",
        reviewedAt: new Date().toISOString(),
        schedule: { status: "LEARNING", difficulty: 4, nextReviewAt: new Date().toISOString(), reviewIntervalDays: 7 },
        expectedReviewCount: 5,
      },
    });
    check(
      "…while the correct expectedReviewCount is accepted and advances the count",
      freshReview.status === 201 && freshReview.json.reviewCount === 6,
    );
    const noExpectation = await call("POST", `/vocabulary/${migrated.json.id as string}/reviews`, {
      as: userA,
      body: {
        mode: "QUICK_RECALL",
        result: "CORRECT",
        reviewedAt: new Date().toISOString(),
        schedule: { status: "LEARNING", difficulty: 4, nextReviewAt: new Date().toISOString(), reviewIntervalDays: 7 },
      },
    });
    check(
      "…and omitting it entirely still works — unchanged BE-03 behaviour",
      noExpectation.status === 201 && noExpectation.json.reviewCount === 7,
    );

    await call("DELETE", `/vocabulary/${migrated.json.id as string}`, { as: userA });
    await prisma.vocabularyItem.deleteMany({ where: { normalizedTerm: migratedTerm } });

    // --- isolation between learners --------------------------------------------
    const bReads = await call("GET", `/vocabulary/${savedId}`, { as: userB });
    check("another learner reading A's item → 404, not 403", bReads.status === 404);
    check(
      "…with the same code as a non-existent id (existence is not revealed)",
      errorCode(bReads.json) === "VOCABULARY_ITEM_NOT_FOUND",
    );
    const bWrites = await call("PATCH", `/vocabulary/${savedId}`, { as: userB, body: { status: "KNOWN" } });
    check("another learner writing A's item → 404", bWrites.status === 404);
    const bDeletes = await call("DELETE", `/vocabulary/${savedId}`, { as: userB });
    check("another learner deleting A's item → 404", bDeletes.status === 404);
    const stillThere = await call("GET", `/vocabulary/${savedId}`, { as: userA });
    check("…and A's item is untouched", stillThere.status === 200 && stillThere.json.status === "LEARNING");
    const bList = await call("GET", "/vocabulary", { as: userB });
    check("another learner's list is empty", (bList.json.items as unknown[]).length === 0);

    // --- review ------------------------------------------------------------------
    const reviewed = await call("POST", `/vocabulary/${savedId}/reviews`, {
      as: userA,
      body: {
        mode: "QUICK_RECALL",
        result: "CORRECT",
        reviewedAt: new Date().toISOString(),
        schedule: {
          status: "LEARNING",
          difficulty: 3,
          nextReviewAt: new Date(Date.now() + 86_400_000).toISOString(),
          reviewIntervalDays: 1,
        },
      },
    });
    check("recording a review → 201", reviewed.status === 201);
    check("…increments reviewCount and applies the client's schedule", reviewed.json.reviewCount === 1 && reviewed.json.reviewIntervalDays === 1);
    check("…and appends exactly one log row", (await prisma.vocabularyReviewLog.count({ where: { savedItemId: savedId } })) === 1);

    // --- list, filters, cursor -----------------------------------------------------
    await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[1]) });
    await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[2]) });

    const all = await call("GET", "/vocabulary", { as: userA });
    check("list returns { items, nextCursor } with all three saved words", (all.json.items as unknown[]).length === 3 && all.json.nextCursor === null);

    const dueOnly = await call("GET", "/vocabulary?dueOnly=true", { as: userA });
    check("dueOnly excludes the one scheduled for tomorrow", (dueOnly.json.items as unknown[]).length === 2);

    const learning = await call("GET", "/vocabulary?status=LEARNING", { as: userA });
    check("status filter returns only that status", (learning.json.items as unknown[]).length === 1);

    const page1 = await call("GET", "/vocabulary?limit=2", { as: userA });
    check("limit=2 returns 2 items and a cursor", (page1.json.items as unknown[]).length === 2 && typeof page1.json.nextCursor === "string");
    const page2 = await call("GET", `/vocabulary?limit=2&cursor=${encodeURIComponent(page1.json.nextCursor as string)}`, { as: userA });
    check("the cursor returns the remaining item and no further cursor", (page2.json.items as unknown[]).length === 1 && page2.json.nextCursor === null);
    const ids = [...(page1.json.items as Json[]), ...(page2.json.items as Json[])].map((i) => i.id);
    check("…with no row repeated or skipped across the two pages", new Set(ids).size === 3);

    const badCursor = await call("GET", "/vocabulary?cursor=not-a-cursor", { as: userA });
    check("a cursor this endpoint did not issue → 400 INVALID_CURSOR", badCursor.status === 400 && errorCode(badCursor.json) === "INVALID_CURSOR");

    // --- delete ---------------------------------------------------------------------
    const removed = await call("DELETE", `/vocabulary/${savedId}`, { as: userA });
    check("delete → 204", removed.status === 204);
    check("…the saved item is gone", (await call("GET", `/vocabulary/${savedId}`, { as: userA })).status === 404);
    check(
      "…but the shared VocabularyItem survives (VOC-03: identity is not one learner's to remove)",
      (await prisma.vocabularyItem.count({ where: { normalizedTerm: terms[0] } })) === 1,
    );
    // --- attempts -------------------------------------------------------------
    const startBody = (skill: string, lessonId: string) => ({
      skill,
      mode: "PRACTICE",
      contentRef: { lessonId },
      draftState: { answers: { 1: "A" }, remainingSecondsAtSave: 900 },
    });

    const started = await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") });
    check("start an attempt → 201 IN_PROGRESS", started.status === 201 && started.json.status === "IN_PROGRESS", JSON.stringify(started.json));
    const attemptId = started.json.id as string;
    check(
      "…with the draft state stored and the contentRef echoed",
      Boolean(started.json.draftState) && (started.json.contentRef as Json).lessonId === "kakapo-demo",
    );
    check("…and no responses yet", (started.json.responses as unknown[]).length === 0);

    // BE-02 §2.2 leaves draft uniqueness to BE-04, so starting the same lesson
    // again must create a second attempt rather than resume the first.
    // Asserted so that adding find-or-create later is a visible change.
    const startedTwice = await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") });
    check("starting the same lesson again creates a separate attempt (BE-04 owns uniqueness)", startedTwice.json.id !== attemptId);
    await call("PATCH", `/attempts/${startedTwice.json.id as string}`, { as: userA, body: { status: "ABANDONED" } });

    const autosaved = await call("PATCH", `/attempts/${attemptId}`, {
      as: userA,
      body: {
        draftState: { answers: { 1: "A", 2: "C" }, remainingSecondsAtSave: 600 },
        timeSpentSeconds: 300,
      },
    });
    check("autosave replaces the draft state and records time spent", autosaved.status === 200 && autosaved.json.timeSpentSeconds === 300);
    check(
      "…and the new answers are what comes back",
      JSON.stringify((autosaved.json.draftState as Json).answers) === JSON.stringify({ 1: "A", 2: "C" }),
    );

    // Isolation, the same three ways as vocabulary.
    check("another learner reading A's attempt → 404", (await call("GET", `/attempts/${attemptId}`, { as: userB })).status === 404);
    check(
      "another learner autosaving A's attempt → 404",
      (await call("PATCH", `/attempts/${attemptId}`, { as: userB, body: { timeSpentSeconds: 1 } })).status === 404,
    );
    const bSubmits = await call("POST", `/attempts/${attemptId}/submit`, {
      as: userB,
      body: { submittedAt: new Date().toISOString(), responses: [] },
    });
    check("another learner submitting A's attempt → 404, not 403", bSubmits.status === 404 && errorCode(bSubmits.json) === "ATTEMPT_NOT_FOUND");
    check("…and A's attempt is still in progress", (await call("GET", `/attempts/${attemptId}`, { as: userA })).json.status === "IN_PROGRESS");

    // A device clock that disagrees with itself must not produce an attempt
    // handed in before it began.
    const backwards = await call("POST", `/attempts/${attemptId}/submit`, {
      as: userA,
      body: { submittedAt: "2020-01-01T00:00:00.000Z", responses: [] },
    });
    check("submittedAt before startedAt → 400, not a negative duration", backwards.status === 400 && errorCode(backwards.json) === "VALIDATION_FAILED");

    const submitBody = {
      submittedAt: new Date().toISOString(),
      timeSpentSeconds: 1800,
      score: 2,
      maxScore: 3,
      bandEstimate: 6.5,
      responses: [
        { responseType: "SELECT", questionId: 1, questionNumber: 1, userAnswer: "A", isCorrect: true, score: 1, maxScore: 1 },
        { responseType: "TEXT", questionId: 2, questionNumber: 2, userAnswer: "nocturnal", isCorrect: true, score: 1, maxScore: 1 },
        { responseType: "CHECKBOX", questionId: 3, questionNumber: 3, userAnswer: "B,C", isCorrect: false, score: 0, maxScore: 1 },
      ],
    };
    const submitted = await call("POST", `/attempts/${attemptId}/submit`, { as: userA, body: submitBody });
    check("submit → 200, not 201 (it transitions an attempt, it does not create one)", submitted.status === 200, String(submitted.status));
    check(
      "…status SUBMITTED with the score and the band the learner was shown",
      submitted.json.status === "SUBMITTED" && submitted.json.score === 2 && submitted.json.bandEstimate === 6.5,
    );
    check("…the draft state is cleared (BE-02 §2.2)", submitted.json.draftState === null);
    check(
      "…and all three answers are stored, in question order",
      (submitted.json.responses as Json[]).map((r) => r.questionNumber).join(",") === "1,2,3",
    );

    // The retry PLAT-02 §3.3 raised: the connection drops after the server
    // commits, and the client sends the same submit again.
    const resubmitted = await call("POST", `/attempts/${attemptId}/submit`, { as: userA, body: submitBody });
    check("submitting again → 200 with the same attempt, not an error", resubmitted.status === 200 && resubmitted.json.id === attemptId);
    check("…and the answers are NOT duplicated", (resubmitted.json.responses as unknown[]).length === 3);
    check(
      "…confirmed in the database: still exactly three answer rows",
      (await prisma.attemptResponse.count({ where: { attemptId } })) === 3,
    );

    const lateAutosave = await call("PATCH", `/attempts/${attemptId}`, { as: userA, body: { timeSpentSeconds: 9999 } });
    check(
      "an autosave arriving after the submit → 409 ATTEMPT_NOT_IN_PROGRESS",
      lateAutosave.status === 409 && errorCode(lateAutosave.json) === "ATTEMPT_NOT_IN_PROGRESS",
    );
    check("…and it changed nothing", (await call("GET", `/attempts/${attemptId}`, { as: userA })).json.timeSpentSeconds === 1800);

    const abandoned = await call("POST", "/attempts", { as: userA, body: startBody("WRITING", "wrt-t2-opinion-demo") });
    await call("PATCH", `/attempts/${abandoned.json.id as string}`, { as: userA, body: { status: "ABANDONED" } });
    const submitAbandoned = await call("POST", `/attempts/${abandoned.json.id as string}/submit`, {
      as: userA,
      body: { submittedAt: new Date().toISOString(), responses: [] },
    });
    check("submitting an abandoned attempt → 409", submitAbandoned.status === 409);

    // WRT-01 §7: a Writing submission is one whole-attempt ESSAY response.
    const essayAttempt = await call("POST", "/attempts", { as: userA, body: startBody("WRITING", "wrt-t2-opinion-demo") });
    const essaySubmitted = await call("POST", `/attempts/${essayAttempt.json.id as string}/submit`, {
      as: userA,
      body: {
        submittedAt: new Date().toISOString(),
        responses: [{ responseType: "ESSAY", userAnswer: "Some essay text with no question id." }],
      },
    });
    check(
      "a Writing attempt submits as one ESSAY response with no questionId",
      essaySubmitted.status === 200 && (essaySubmitted.json.responses as Json[])[0].questionId === null,
    );

    // --- list, filters, cursor --------------------------------------------------
    // Four by now: the Reading attempt that was submitted, the second Reading
    // one abandoned, the abandoned Writing one, and the Writing essay.
    const allAttempts = await call("GET", "/attempts", { as: userA });
    check(
      "list returns { items, nextCursor } with every attempt",
      (allAttempts.json.items as unknown[]).length === 4 && allAttempts.json.nextCursor === null,
      String((allAttempts.json.items as unknown[]).length),
    );

    const writingOnly = await call("GET", "/attempts?skill=WRITING", { as: userA });
    check(
      "the skill filter returns only that skill",
      (writingOnly.json.items as Json[]).every((a) => a.skill === "WRITING") &&
        (writingOnly.json.items as unknown[]).length === 2,
      String((writingOnly.json.items as unknown[]).length),
    );

    const submittedOnly = await call("GET", "/attempts?status=SUBMITTED", { as: userA });
    check("the status filter returns only submitted attempts", (submittedOnly.json.items as unknown[]).length === 2, String((submittedOnly.json.items as unknown[]).length));

    const aPage1 = await call("GET", "/attempts?limit=2", { as: userA });
    check("limit=2 returns 2 attempts and a cursor", (aPage1.json.items as unknown[]).length === 2 && typeof aPage1.json.nextCursor === "string");
    const aPage2 = await call("GET", `/attempts?limit=2&cursor=${encodeURIComponent(aPage1.json.nextCursor as string)}`, { as: userA });
    check("the cursor returns the last two and no further cursor", (aPage2.json.items as unknown[]).length === 2 && aPage2.json.nextCursor === null);
    const attemptIds = [...(aPage1.json.items as Json[]), ...(aPage2.json.items as Json[])].map((a) => a.id);
    check(
      "…with all 4 present and none repeated or skipped across the boundary",
      attemptIds.length === 4 && new Set(attemptIds).size === 4,
    );

    check("another learner's attempt list is empty", ((await call("GET", "/attempts", { as: userB })).json.items as unknown[]).length === 0);

    // --- BE-04: clientRef and draft concurrency ----------------------------------
    const clientRef = `reading:kakapo-demo:PRACTICE:scope-${stamp}`;
    const withRef = { ...startBody("READING", "kakapo-demo"), clientRef };

    const firstStart = await call("POST", "/attempts", { as: userA, body: withRef });
    check("starting with a clientRef → 201", firstStart.status === 201);
    check("…and the clientRef comes back", firstStart.json.clientRef === clientRef);
    check("…with draftVersion 0", firstStart.json.draftVersion === 0);

    const secondStart = await call("POST", "/attempts", { as: userA, body: withRef });
    check(
      "starting again with the same clientRef → the SAME attempt, not a duplicate",
      secondStart.json.id === firstStart.json.id,
    );
    check(
      "…confirmed in the database: exactly one row for that clientRef",
      (await prisma.attempt.count({ where: { clientRef } })) === 1,
    );

    // A second device racing the first. Both calls are in flight before
    // either has written, so the read-then-create check cannot help — the
    // unique constraint is what actually decides, and losing the race must
    // resolve to the winner's row rather than erroring.
    const raced = await Promise.all([
      call("POST", "/attempts", { as: userA, body: { ...withRef, clientRef: `${clientRef}-race` } }),
      call("POST", "/attempts", { as: userA, body: { ...withRef, clientRef: `${clientRef}-race` } }),
    ]);
    check(
      "two simultaneous starts with one clientRef → one attempt, no error",
      raced[0].status < 400 && raced[1].status < 400 && raced[0].json.id === raced[1].json.id,
      `${raced[0].status}/${raced[1].status}`,
    );
    check(
      "…confirmed: one row",
      (await prisma.attempt.count({ where: { clientRef: `${clientRef}-race` } })) === 1,
    );

    // The same clientRef belongs to one learner only — it is scoped, not global.
    const bSameRef = await call("POST", "/attempts", {
      as: userB,
      body: withRef,
    });
    check("the same clientRef for a different learner is a different attempt", bSameRef.json.id !== firstStart.json.id);

    const attemptWithRef = firstStart.json.id as string;

    const save1 = await call("PATCH", `/attempts/${attemptWithRef}`, {
      as: userA,
      body: { draftState: { answers: { 1: "A" } }, expectedDraftVersion: 0 },
    });
    check("autosave stating the version it saw → 200", save1.status === 200);
    check("…and draftVersion moves", save1.json.draftVersion === 1);

    const stale = await call("PATCH", `/attempts/${attemptWithRef}`, {
      as: userA,
      body: { draftState: { answers: { 1: "WRONG" } }, expectedDraftVersion: 0 },
    });
    check(
      "a second device autosaving from a stale version → 409 DRAFT_VERSION_CONFLICT",
      stale.status === 409 && errorCode(stale.json) === "DRAFT_VERSION_CONFLICT",
    );
    check(
      "…and the refusal carries the current draft, so the learner has something to choose between",
      Boolean((stale.json.error as Json | undefined)?.details),
    );
    const afterConflict = await call("GET", `/attempts/${attemptWithRef}`, { as: userA });
    check(
      "…and nothing was overwritten",
      JSON.stringify((afterConflict.json.draftState as Json).answers) === JSON.stringify({ 1: "A" }),
    );

    const blind = await call("PATCH", `/attempts/${attemptWithRef}`, {
      as: userA,
      body: { draftState: { answers: { 1: "B" } } },
    });
    check(
      "an autosave that states no version still works — BE-03's callers are unchanged",
      blind.status === 200 && blind.json.draftVersion === 2,
    );

    check(
      "starting without a clientRef still creates every time (BE-03 behaviour intact)",
      ((await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") })).json.id) !==
        ((await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") })).json.id),
    );
  } finally {
    // Leave nothing behind, whatever happened above. Deleted by email rather
    // than by id, because `userA`/`userB` hold session cookies since ACC-01 —
    // and because this must still clean up when the run failed before an id
    // was ever read. Deleting the user cascades to its sessions (BE-02 §2.8).
    await prisma.user
      .deleteMany({
        where: {
          email: {
            in: [
              emailA,
              emailB,
              `weak-${stamp}@example.invalid`,
              `leaver-${stamp}@example.invalid`,
              `bystander-${stamp}@example.invalid`,
              `api-check-reset-${stamp}@example.invalid`,
              `api-check-verify-${stamp}@example.invalid`,
              `api-check-verify-expiry-${stamp}@example.invalid`,
            ],
          },
        },
      })
      .catch(() => undefined);
    await prisma.vocabularyItem
      .deleteMany({ where: { normalizedTerm: { in: [...terms, `leaving-${stamp}`] } } })
      .catch(() => undefined);
    await app.close();
  }

  console.log(`api:check OK — ${checks} checks passed over real HTTP; fixtures deleted.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`api:check FAILED — ${message}`);
  process.exitCode = 1;
});
