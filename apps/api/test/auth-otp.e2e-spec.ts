import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { PrismaService } from "../src/prisma/prisma.service";
import { CURRENT_TERMS_VERSION } from "../src/auth/terms";
import { EMAIL_PROVIDER, type EmailMessage, type EmailProvider } from "../src/messaging/email-provider";

/**
 * ACC-09 against a real database: the whole emailed-code flow, with email
 * delivery replaced by an in-memory inbox (codes never leave the test).
 * Runs only when TEST_DATABASE_URL points at a migrated database — CI has
 * none, so it is skipped there; run locally with
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/auth-otp.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("Email codes for sign-up and password reset (ACC-09, real database)", () => {
  const inbox: EmailMessage[] = [];
  const provider: EmailProvider = { send: async (message) => void inbox.push(message) };
  let app: INestApplication;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };

  const codeFor = (email: string, kind: "xác thực" | "đặt lại") => {
    const message = [...inbox].reverse().find((entry) => entry.to === email && entry.subject.includes(kind));
    return message?.subject.match(/^(\d{6}) /)?.[1] ?? null;
  };
  const http = () => request(app.getHttpServer());
  const email = `otp-${Date.now()}@example.com`;
  const password = "otp-test-password-1";

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "required";
    // Imported here, not at the top: ConfigModule reads the environment when
    // AppModule is first imported, and DATABASE_URL must be set by then.
    const { AppModule } = await import("../src/app.module");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("registering without agreeing to the Terms is a 400 and creates nothing (ACC-10)", async () => {
    const noTerms = `terms-none-${Date.now()}@example.com`;
    const missing = await http().post("/api/v1/auth/register").send({ email: noTerms, password }).expect(400);
    expect(missing.body.error.code).toBe("VALIDATION_FAILED");
    expect(missing.body.error.details.fields.acceptTerms).toBeDefined();
    const declined = await http().post("/api/v1/auth/register").send({ email: noTerms, password, acceptTerms: false }).expect(400);
    expect(declined.body.error.details.fields.acceptTerms).toBeDefined();
    expect(await app.get(PrismaService).user.findUnique({ where: { email: noTerms } })).toBeNull();
  });

  it("registering records when and under which version the Terms were accepted (ACC-10)", async () => {
    const before = Date.now();
    const agreed = `terms-ok-${Date.now()}@example.com`;
    const accepted = await http().post("/api/v1/auth/register").send({ email: agreed, password, acceptTerms: true }).expect(202);
    expect(accepted.body).not.toHaveProperty("termsVersion");
    expect(accepted.body).not.toHaveProperty("termsAcceptedAt");
    const row = await app.get(PrismaService).user.findUnique({ where: { email: agreed } });
    expect(row?.termsVersion).toBe(CURRENT_TERMS_VERSION);
    expect(row?.termsAcceptedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(row?.termsAcceptedAt?.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("registering emails a 6-digit code and does not sign in", async () => {
    const response = await http().post("/api/v1/auth/register").send({ email, password, acceptTerms: true }).expect(202);
    expect(response.body).toEqual({ verificationRequired: true, email });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(codeFor(email, "xác thực")).toMatch(/^\d{6}$/);
  });

  it("signing in before verifying is refused with EMAIL_NOT_VERIFIED (no new code inside the cooldown)", async () => {
    const before = inbox.length;
    const response = await http().post("/api/v1/auth/login").send({ email, password }).expect(403);
    expect(response.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    expect(inbox.length).toBe(before);
  });

  it("a wrong code is refused; the right code verifies and signs in", async () => {
    const code = codeFor(email, "xác thực") as string;
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await http().post("/api/v1/auth/email-verification/verify").send({ email, code: wrong }).expect(401);
    expect(bad.body.error.code).toBe("EMAIL_VERIFICATION_CODE_INVALID");

    const good = await http().post("/api/v1/auth/email-verification/verify").send({ email, code }).expect(200);
    expect(good.body.emailVerified).toBe(true);
    const cookie = String(good.headers["set-cookie"]);
    expect(cookie).toContain("ielts_water_session");
    await http().get("/api/v1/auth/me").set("Cookie", cookie.split(";")[0]).expect(200);
  });

  it("a used code cannot be used again", async () => {
    const code = codeFor(email, "xác thực") as string;
    await http().post("/api/v1/auth/email-verification/verify").send({ email, code }).expect(401);
  });

  it("a verified account signs in normally", async () => {
    await http().post("/api/v1/auth/login").send({ email, password }).expect(200);
  });

  it("five wrong guesses spend a code, even the right one afterwards", async () => {
    const other = `otp-guess-${Date.now()}@example.com`;
    await http().post("/api/v1/auth/register").send({ email: other, password, acceptTerms: true }).expect(202);
    const code = codeFor(other, "xác thực") as string;
    const wrong = code === "999999" ? "888888" : "999999";
    for (let i = 0; i < 5; i++) await http().post("/api/v1/auth/email-verification/verify").send({ email: other, code: wrong }).expect(401);
    await http().post("/api/v1/auth/email-verification/verify").send({ email: other, code }).expect(401);
  });

  it("password reset: code by email, then a new password signs in and the old one does not", async () => {
    await http().post("/api/v1/auth/password-reset/request").send({ email }).expect(202);
    const code = codeFor(email, "đặt lại");
    expect(code).toMatch(/^\d{6}$/);
    const newPassword = "otp-new-password-2";
    await http().post("/api/v1/auth/password-reset/confirm").send({ email, code: "000001", newPassword }).expect(401);
    await http().post("/api/v1/auth/password-reset/confirm").send({ email, code, newPassword }).expect(204);
    await http().post("/api/v1/auth/login").send({ email, password }).expect(401);
    await http().post("/api/v1/auth/login").send({ email, password: newPassword }).expect(200);
  });

  it("asking again within a minute sends no second email", async () => {
    const before = inbox.length;
    await http().post("/api/v1/auth/password-reset/request").send({ email }).expect(202);
    await http().post("/api/v1/auth/password-reset/request").send({ email }).expect(202);
    expect(inbox.length - before).toBe(1);
  });

  it("an unknown email answers exactly like a known one, and sends nothing", async () => {
    const before = inbox.length;
    await http().post("/api/v1/auth/password-reset/request").send({ email: `nobody-${Date.now()}@example.com` }).expect(202);
    await http().post("/api/v1/auth/email-verification/resend-code").send({ email: `nobody-${Date.now()}@example.com` }).expect(202);
    expect(inbox.length).toBe(before);
  });
});
