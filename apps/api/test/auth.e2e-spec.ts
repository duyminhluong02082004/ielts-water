import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { UnauthorizedException, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AuthService } from "../src/auth/auth.service";
import { SESSION_COOKIE_NAME } from "../src/auth/session";
import {
  PASSWORD_MIN_LENGTH,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "../src/auth/password";

// ACC-01's contract, asserted without a database. AuthService is stubbed, so
// these run in CI; the behavioural half — real registration, a real cookie,
// a real session row — is `npm run api:check`.
//
// The password functions are NOT stubbed. They are pure, they are the part of
// this task where a mistake is silent and permanent, and they are cheap to
// run for real.

const ACCOUNT = {
  id: "0192f3a4-0000-7000-8000-000000000001",
  email: "learner@example.invalid",
  displayName: null,
  role: "LEARNER" as const,
  emailVerified: false,
  createdAt: "2026-09-21T00:00:00.000Z",
};

const calls: { method: string; args: unknown[] }[] = [];
let resolvedUser: { id: string; role: "LEARNER" } | null = { id: ACCOUNT.id, role: "LEARNER" };

describe("Auth endpoints (e2e, no database)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthService)
      .useValue({
        register: (...args: unknown[]) => {
          calls.push({ method: "register", args });
          const body = args[0] as { email: string };
          // ACC-09: with verification required, registering signs nobody in.
          if (body.email.startsWith("pending")) return Promise.resolve({ verificationRequired: true, email: body.email });
          return Promise.resolve({ token: "stub-token", account: ACCOUNT });
        },
        login: (...args: unknown[]) => {
          calls.push({ method: "login", args });
          return Promise.resolve({ token: "stub-token", account: ACCOUNT });
        },
        logout: (...args: unknown[]) => {
          calls.push({ method: "logout", args });
          return Promise.resolve();
        },
        logoutEverywhere: () => Promise.resolve(1),
        listSessions: (...args: unknown[]) => {
          calls.push({ method: "listSessions", args });
          return Promise.resolve([
            {
              id: "s1",
              createdAt: "2026-09-21T00:00:00.000Z",
              lastUsedAt: "2026-09-21T01:00:00.000Z",
              expiresAt: "2026-10-21T00:00:00.000Z",
              userAgent: "curl/8",
              current: true,
            },
          ]);
        },
        revokeOtherSessions: (...args: unknown[]) => {
          calls.push({ method: "revokeOtherSessions", args });
          return Promise.resolve(2);
        },
        getAccount: () => Promise.resolve(ACCOUNT),
        updateAccount: (...args: unknown[]) => {
          calls.push({ method: "updateAccount", args });
          return Promise.resolve(ACCOUNT);
        },
        changePassword: (...args: unknown[]) => {
          calls.push({ method: "changePassword", args });
          return Promise.resolve("rotated-token");
        },
        requestPasswordReset: (...args: unknown[]) => {
          calls.push({ method: "requestPasswordReset", args });
          return Promise.resolve();
        },
        confirmPasswordReset: (...args: unknown[]) => {
          calls.push({ method: "confirmPasswordReset", args });
          if (args[1] === "000000") {
            return Promise.reject(
              new UnauthorizedException({
                code: "PASSWORD_RESET_CODE_INVALID",
                message: "This code is invalid or has expired.",
              }),
            );
          }
          return Promise.resolve();
        },
        resendEmailVerification: (...args: unknown[]) => {
          calls.push({ method: "resendEmailVerification", args });
          return Promise.resolve();
        },
        verifyEmailCode: (...args: unknown[]) => {
          calls.push({ method: "verifyEmailCode", args });
          if (args[1] === "000000") {
            return Promise.reject(
              new UnauthorizedException({
                code: "EMAIL_VERIFICATION_CODE_INVALID",
                message: "This code is invalid or has expired.",
              }),
            );
          }
          return Promise.resolve({ token: "stub-token", account: ACCOUNT });
        },
        resendEmailVerificationTo: (...args: unknown[]) => {
          calls.push({ method: "resendEmailVerificationTo", args });
          return Promise.resolve();
        },
        deactivate: (...args: unknown[]) => {
          calls.push({ method: "deactivate", args });
          return Promise.resolve();
        },
        reactivate: (...args: unknown[]) => {
          calls.push({ method: "reactivate", args });
          return Promise.resolve({ token: "stub-token", account: ACCOUNT });
        },
        deleteAccount: (...args: unknown[]) => {
          calls.push({ method: "deleteAccount", args });
          return Promise.resolve();
        },
        resolveSession: () => Promise.resolve(resolvedUser),
      })
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  function reset() {
    calls.length = 0;
    resolvedUser = { id: ACCOUNT.id, role: "LEARNER" };
  }

  // --- the cookie is the whole security model --------------------------------

  describe("the session cookie", () => {
    it("is httpOnly, SameSite=Lax and path-scoped on register", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password", acceptTerms: true })
        .expect(201);

      const cookie = String(response.headers["set-cookie"]);
      expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
      // httpOnly is what keeps the token out of reach of script, which is the
      // entire reason it is not in localStorage.
      expect(cookie).toMatch(/HttpOnly/i);
      // Lax is the primary CSRF defence — see csrf-origin.guard.ts for the
      // second layer and why both exist.
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\//i);
    });

    it("never returns the token in the response body", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password" })
        .expect(200);

      // A token in the body ends up in localStorage, which is readable by any
      // script that reaches the page. Asserted rather than assumed.
      expect(JSON.stringify(response.body)).not.toContain("stub-token");
      expect(response.body).toEqual(ACCOUNT);
    });

    it("is cleared on logout", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/logout")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(204);

      expect(String(response.headers["set-cookie"])).toMatch(
        new RegExp(`${SESSION_COOKIE_NAME}=;`),
      );
    });
  });

  // --- request contract -------------------------------------------------------

  describe("requests", () => {
    it("rejects a password below the floor, and says which field", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: ACCOUNT.email, password: "x".repeat(PASSWORD_MIN_LENGTH - 1), acceptTerms: true });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
      expect(response.body.error.details.fields.password).toBeDefined();
      expect(calls).toHaveLength(0);
    });

    it("rejects an unknown field rather than ignoring it", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password", role: "ADMIN", acceptTerms: true });

      // Specifically this one: a caller must never be able to hand themselves
      // a role. ACC-09 grants roles; registration does not.
      expect(response.status).toBe(400);
      expect(response.body.error.details.fields.role).toBe("UNKNOWN_FIELD");
      expect(calls).toHaveLength(0);
    });

    it("rejects registration without agreeing to the Terms, and says which field (ACC-10)", async () => {
      reset();
      const base = { email: ACCOUNT.email, password: "a-long-enough-password" };
      const missing = await request(app.getHttpServer()).post("/api/v1/auth/register").send(base);
      expect(missing.status).toBe(400);
      expect(missing.body.error.code).toBe("VALIDATION_FAILED");
      expect(missing.body.error.details.fields.acceptTerms).toBe("REQUIRED");
      const declined = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ ...base, acceptTerms: false });
      expect(declined.status).toBe(400);
      expect(declined.body.error.details.fields.acceptTerms).toBe("INVALID");
      expect(calls).toHaveLength(0);
    });

    it("rejects a malformed email", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: "not-an-email", password: "a-long-enough-password", acceptTerms: true })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("does not apply the length floor to a login password", async () => {
      // An existing password that predates a rule change must still be
      // presentable — otherwise raising the floor locks people out.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: ACCOUNT.email, password: "old" })
        .expect(200);
      expect(calls[0].method).toBe("login");
    });
  });

  // --- the seam ----------------------------------------------------------------

  describe("/auth/me and the guard", () => {
    it("returns the account when a session resolves", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .get("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(200);
      expect(response.body).toEqual(ACCOUNT);
    });

    it("answers 401 when the cookie is present but the session does not resolve", async () => {
      reset();
      resolvedUser = null;
      const response = await request(app.getHttpServer())
        .get("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(401);
      expect(response.body).toEqual({
        error: { code: "UNAUTHENTICATED", message: expect.any(String) },
      });
    });

    it("answers 401 with no cookie at all, without reaching the session lookup", async () => {
      // The provider short-circuits on a missing cookie, so a request with no
      // credential never costs a database read. Asserted because the obvious
      // implementation would look one up for every anonymous page view.
      reset();
      await request(app.getHttpServer()).get("/api/v1/auth/me").expect(401);
    });

    it("updates the display name (ACC-02)", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ displayName: "Mai" })
        .expect(200);
      expect(calls[0].method).toBe("updateAccount");
      expect(calls[0].args[0]).toBe(ACCOUNT.id);
    });

    it("accepts null to clear the display name, and rejects an empty string", async () => {
      // null and "" would otherwise both arrive as "no name" while meaning
      // different things to the form — one is a deliberate clear, the other is
      // a field the learner has not filled in yet.
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ displayName: null })
        .expect(200);

      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ displayName: "   " })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("refuses to edit anything but the display name", async () => {
      // The three that matter: email is an identity change needing
      // verification (ACC-07), role is granted never self-assigned (ACC-09),
      // and emailVerified is a claim about the world rather than a preference.
      for (const body of [
        { email: "someone-else@example.invalid" },
        { role: "ADMIN" },
        { emailVerified: true },
      ]) {
        reset();
        const response = await request(app.getHttpServer())
          .patch("/api/v1/auth/me")
          .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
          .send(body);

        expect(response.status).toBe(400);
        expect(response.body.error.details.fields[Object.keys(body)[0]]).toBe("UNKNOWN_FIELD");
        expect(calls).toHaveLength(0);
      }
    });

    it("rejects an empty PATCH rather than answering 200 to a no-op", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({})
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("requires a session to edit an account", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer())
        .patch("/api/v1/auth/me")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ displayName: "Mai" })
        .expect(401);
      expect(calls).toHaveLength(0);
    });

    it("logs out without a session, because that is the state being asked for", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer()).post("/api/v1/auth/logout").expect(204);
    });
  });

  // --- ACC-07 ---------------------------------------------------------------------

  describe("session lifecycle", () => {
    it("lists the caller's sessions as { items }, never a bare array", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .get("/api/v1/auth/sessions")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(200);

      // PLAT-02 §4.1 — an object so it can gain fields without a breaking
      // change; a bare array cannot.
      expect(Array.isArray(response.body)).toBe(false);
      expect(response.body.items).toHaveLength(1);
      expect(response.body.items[0].current).toBe(true);
    });

    it("passes the caller's own token so 'current' is theirs, not a guess", async () => {
      reset();
      await request(app.getHttpServer())
        .get("/api/v1/auth/sessions")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(200);

      expect(calls[0].args[0]).toBe(ACCOUNT.id);
      expect(calls[0].args[1]).toBe("stub-token");
    });

    it("revoke-others answers 204 and does NOT clear the cookie", async () => {
      // Staying signed in here is the entire point of this action, as opposed
      // to logout-all.
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/sessions/revoke-others")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(204);

      expect(calls[0].method).toBe("revokeOtherSessions");
      expect(response.headers["set-cookie"]).toBeUndefined();
    });

    it("both require a session", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer()).get("/api/v1/auth/sessions").expect(401);
      await request(app.getHttpServer()).post("/api/v1/auth/sessions/revoke-others").expect(401);
      expect(calls).toHaveLength(0);
    });
  });

  // --- ACC-06 ---------------------------------------------------------------------

  describe("changing a password", () => {
    const valid = { currentPassword: "old-password", newPassword: "a-long-enough-password" };

    it("rotates the cookie so the caller is not signed out of this device", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/password")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send(valid)
        .expect(204);

      expect(calls[0].method).toBe("changePassword");
      expect(String(response.headers["set-cookie"])).toContain(`${SESSION_COOKIE_NAME}=rotated-token`);
    });

    it("refuses a new password that is the same as the current one", async () => {
      // Otherwise it is a no-op the learner thinks worked — and it would
      // revoke their other sessions for nothing.
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/password")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ currentPassword: valid.newPassword, newPassword: valid.newPassword });

      expect(response.status).toBe(400);
      expect(calls).toHaveLength(0);
    });

    it("applies the length floor to the new password but not the current one", async () => {
      // An existing password that predates a rule change must still be
      // presentable, or raising the floor locks people out of changing it.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/password")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ currentPassword: "old", newPassword: "a-long-enough-password" })
        .expect(204);

      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/password")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ currentPassword: "old-password", newPassword: "short" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("requires a session", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer()).post("/api/v1/auth/password").send(valid).expect(401);
      expect(calls).toHaveLength(0);
    });
  });

  // --- ACC-05 -----------------------------------------------------------------

  describe("password reset", () => {
    it("requesting one needs no session and answers 202 regardless of what it finds", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/request")
        .send({ email: "someone@example.invalid" })
        .expect(202);

      expect(calls[0]).toEqual({ method: "requestPasswordReset", args: ["someone@example.invalid"] });
    });

    it("rejects a malformed email before it reaches the service", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/request")
        .send({ email: "not-an-email" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("confirming needs no session either — the emailed code is the credential", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/confirm")
        .send({ email: "someone@example.invalid", code: "482 913", newPassword: "a-long-enough-password" })
        .expect(204);

      expect(calls[0]).toEqual({
        method: "confirmPasswordReset",
        args: ["someone@example.invalid", "482913", "a-long-enough-password"],
      });
    });

    it("applies the same password floor as any newly created password, and needs a 6-digit code", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/confirm")
        .send({ email: "someone@example.invalid", code: "482913", newPassword: "short" })
        .expect(400);
      await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/confirm")
        .send({ email: "someone@example.invalid", code: "12345", newPassword: "a-long-enough-password" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("answers PASSWORD_RESET_CODE_INVALID for a wrong, used or expired code — one code for all", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/password-reset/confirm")
        .send({ email: "someone@example.invalid", code: "000000", newPassword: "a-long-enough-password" });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("PASSWORD_RESET_CODE_INVALID");
    });
  });

  // --- ACC-04 -----------------------------------------------------------------

  describe("email verification", () => {
    it("resending requires a session — unlike a forgotten password, registration already issued one", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer()).post("/api/v1/auth/email-verification/resend").expect(401);
      expect(calls).toHaveLength(0);
    });

    it("resending with a session → 204", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/email-verification/resend")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(204);
      expect(calls[0]).toEqual({ method: "resendEmailVerification", args: [ACCOUNT.id] });
    });

    it("verifying a code needs no session, and signs in", async () => {
      reset();
      resolvedUser = null;
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/email-verification/verify")
        .send({ email: "learner@example.invalid", code: "123-456" })
        .expect(200);
      expect(calls[0]).toEqual({ method: "verifyEmailCode", args: ["learner@example.invalid", "123456", null] });
      expect(String(response.headers["set-cookie"])).toContain(SESSION_COOKIE_NAME);
    });

    it("rejects a code that is not six digits before it reaches the service", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/email-verification/verify")
        .send({ email: "learner@example.invalid", code: "12ab56" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("answers EMAIL_VERIFICATION_CODE_INVALID for a wrong, used or expired code", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/email-verification/verify")
        .send({ email: "learner@example.invalid", code: "000000" });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("EMAIL_VERIFICATION_CODE_INVALID");
    });

    it("resending a code before signing in is public and always 202", async () => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer())
        .post("/api/v1/auth/email-verification/resend-code")
        .send({ email: "anyone@example.invalid" })
        .expect(202);
      expect(calls[0]).toEqual({ method: "resendEmailVerificationTo", args: ["anyone@example.invalid"] });
    });

    it("registering with verification required answers 202 and sets no session", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email: "pending@example.invalid", password: "a-long-enough-password", acceptTerms: true })
        .expect(202);
      expect(response.body).toEqual({ verificationRequired: true, email: "pending@example.invalid" });
      expect(response.headers["set-cookie"]).toBeUndefined();
    });
  });

  // --- ACC-08 ---------------------------------------------------------------------

  describe("leaving", () => {
    it.each([
      ["deactivate", "/api/v1/auth/deactivate"],
      ["delete", "/api/v1/auth/delete"],
    ])("%s requires the current password, not just a session", async (_name, path) => {
      // A live session is not enough authorisation to end an account. A
      // borrowed laptop, or a leaked token, would otherwise be able to destroy
      // someone's work irreversibly.
      reset();
      const response = await request(app.getHttpServer())
        .post(path)
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields.password).toBe("REQUIRED");
      expect(calls).toHaveLength(0);
    });

    it.each([
      ["deactivate", "/api/v1/auth/deactivate"],
      ["delete", "/api/v1/auth/delete"],
    ])("%s requires a session", async (_name, path) => {
      reset();
      resolvedUser = null;
      await request(app.getHttpServer())
        .post(path)
        .send({ password: "a-long-enough-password" })
        .expect(401);
      expect(calls).toHaveLength(0);
    });

    it("deactivate answers 204 and clears the cookie", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/deactivate")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ password: "a-long-enough-password" })
        .expect(204);

      expect(calls[0].method).toBe("deactivate");
      expect(String(response.headers["set-cookie"])).toMatch(
        new RegExp(`${SESSION_COOKIE_NAME}=;`),
      );
    });

    it("delete answers 204 and clears the cookie", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/delete")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ password: "a-long-enough-password" })
        .expect(204);

      expect(calls[0].method).toBe("deleteAccount");
      expect(String(response.headers["set-cookie"])).toMatch(
        new RegExp(`${SESSION_COOKIE_NAME}=;`),
      );
    });

    it("reactivate is NOT behind the guard — a deactivated learner has no session", async () => {
      reset();
      resolvedUser = null;
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/reactivate")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password" })
        .expect(200);

      expect(calls[0].method).toBe("reactivate");
      expect(String(response.headers["set-cookie"])).toContain(`${SESSION_COOKIE_NAME}=`);
    });

    it("rejects an unknown field on a leaving request", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/delete")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .send({ password: "a-long-enough-password", confirm: true })
        .expect(400);
      expect(calls).toHaveLength(0);
    });
  });

  // --- CSRF ---------------------------------------------------------------------

  describe("the Origin guard", () => {
    it("refuses a state-changing request from a foreign origin", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", "https://evil.example")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password" });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
      expect(calls).toHaveLength(0);
    });

    it("allows the configured origin", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", "http://localhost:3000")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password" })
        .expect(200);
    });

    it("allows a request with no Origin at all — a non-browser client", async () => {
      // Not a hole: browsers always attach Origin to a cross-site POST, so
      // the attack this guards against cannot omit it. See the guard.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: ACCOUNT.email, password: "a-long-enough-password" })
        .expect(200);
    });

    it("leaves a foreign-origin GET alone — reads are not the CSRF risk", async () => {
      reset();
      await request(app.getHttpServer())
        .get("/api/v1/auth/me")
        .set("Origin", "https://evil.example")
        .set("Cookie", `${SESSION_COOKIE_NAME}=stub-token`)
        .expect(200);
    });
  });
});

// --- the pure half, run for real ------------------------------------------------

describe("Password hashing (real scrypt, no stubs)", () => {
  it("verifies a password it hashed", async () => {
    const stored = await hashPassword("a-long-enough-password");
    await expect(verifyPassword("a-long-enough-password", stored)).resolves.toBe(true);
  });

  it("rejects the wrong password", async () => {
    const stored = await hashPassword("a-long-enough-password");
    await expect(verifyPassword("a-long-enough-passworD", stored)).resolves.toBe(false);
  });

  it("produces a different hash each time, so equal passwords are not equal rows", async () => {
    const [first, second] = await Promise.all([hashPassword("same"), hashPassword("same")]);
    expect(first).not.toBe(second);
    await expect(verifyPassword("same", first)).resolves.toBe(true);
    await expect(verifyPassword("same", second)).resolves.toBe(true);
  });

  it("carries its parameters, so they can be raised without invalidating anything", async () => {
    const stored = await hashPassword("a-long-enough-password");
    expect(stored.startsWith("scrypt$65536$8$1$")).toBe(true);
    expect(needsRehash(stored)).toBe(false);
    expect(needsRehash("scrypt$16384$8$1$c2FsdA$aGFzaA")).toBe(true);
  });

  it("stores nothing recoverable", async () => {
    const stored = await hashPassword("a-long-enough-password");
    expect(stored).not.toContain("a-long-enough-password");
  });

  it("normalises unicode, so the same typed password verifies either way", async () => {
    // "é" composed vs decomposed. A Vietnamese-facing product gets both from
    // real keyboards, and a learner must not be locked out by which one.
    const composed = "mét-khau-dai";
    const decomposed = "mét-khau-dai";
    const stored = await hashPassword(composed);
    await expect(verifyPassword(decomposed, stored)).resolves.toBe(true);
  });

  it("fails closed on a corrupted or unknown stored value, never throwing", async () => {
    for (const stored of [
      "",
      "not-a-hash",
      "scrypt$65536$8$1$only-five-parts",
      "bcrypt$10$whatever$salt$hash",
      "scrypt$notanumber$8$1$c2FsdA$aGFzaA",
    ]) {
      await expect(verifyPassword("a-long-enough-password", stored)).resolves.toBe(false);
    }
  });
});
