import { describe, expect, it } from "vitest";
import { DEFAULT_DEMO_DATABASE_URL, DemoGuardError, applyDemoEnv, describeEndpoint, resolveDemoTarget } from "../src/scripts/demo-guards";
import { initialsAvatarPng } from "../src/scripts/demo-avatar";
import { validateSmtpEnv } from "../src/messaging/smtp.env";
import { detectAvatarType } from "../src/auth/avatar";

// A throwaway value for the tests only.
const PASSWORD = "throwaway-test-password";

describe("QA-06 demo setup guards", () => {
  it("accepts the local default target when a password is set", () => {
    const target = resolveDemoTarget({ DEMO_PASSWORD: PASSWORD });
    expect(target.databaseUrl).toBe(DEFAULT_DEMO_DATABASE_URL);
    expect(target.password).toBe(PASSWORD);
  });

  it("refuses to run in production", () => {
    expect(() => resolveDemoTarget({ NODE_ENV: "production", DEMO_PASSWORD: PASSWORD })).toThrow(/production/);
    expect(() => resolveDemoTarget({ NODE_ENV: "production", DEMO_PASSWORD: PASSWORD })).toThrow(DemoGuardError);
  });

  it("refuses any database name other than ielts_water_demo", () => {
    for (const name of ["ielts_water", "ielts_water_demo2", "postgres", "IELTS_WATER_DEMO"]) {
      const env = { DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: `postgresql://u:p@localhost:15432/${name}` };
      expect(() => resolveDemoTarget(env), name).toThrow(/ielts_water_demo/);
    }
  });

  it("refuses a query string, a fragment, an encoded name and a trailing slash", () => {
    const base = "postgresql://u:p@localhost:15432";
    for (const url of [
      `${base}/ielts_water_demo?host=db.example.com`,
      `${base}/ielts_water_demo?port=5432`,
      `${base}/ielts_water_demo?`,
      `${base}/ielts_water_demo#x`,
      `${base}/ielts_water_%64emo`,
      `${base}/ielts_water_demo/`,
      `${base}/ielts_water_demo%zz`,
      `${base}/ielts_water/../ielts_water_demo`,
      "POSTGRESQL://u:p@localhost:15432/ielts_water_demo",
      "postgresql://u:p@evil.com@localhost:15432/ielts_water_demo",
      "postgresql://u:p@[::1]:15432/ielts_water_demo",
      "postgresql://u:p@LOCALHOST:15432/ielts_water_demo",
    ]) {
      expect(() => resolveDemoTarget({ DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: url }), url).toThrow(DemoGuardError);
    }
  });

  it("accepts a user named like a host, since the host itself is local", () => {
    expect(resolveDemoTarget({ DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: "postgresql://evil@localhost:15432/ielts_water_demo" }).databaseUrl).toContain("localhost");
  });

  it("accepts a percent-encoded password in the URL", () => {
    const url = "postgresql://ielts_water:p%40ss%3Aword%24@localhost:15432/ielts_water_demo";
    expect(resolveDemoTarget({ DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it("describes an endpoint without credentials, path or query", () => {
    expect(describeEndpoint("http://user:secret@localhost:19000/bucket?x=1")).toBe("http://localhost:19000");
    expect(describeEndpoint("http://localhost:19000")).toBe("http://localhost:19000");
    expect(describeEndpoint("not a url with secret")).toBe("invalid");
    expect(describeEndpoint(undefined)).toBe("not set");
    expect(describeEndpoint("user:secret@host:9000")).toBe("invalid");
    expect(describeEndpoint("http://user:secret@localhost:19000")).not.toContain("secret");
  });

  it("does not need a password to start the API, but keeps every other guard", () => {
    expect(resolveDemoTarget({}, { requirePassword: false }).databaseUrl).toBe(DEFAULT_DEMO_DATABASE_URL);
    expect(() => resolveDemoTarget({ NODE_ENV: "production" }, { requirePassword: false })).toThrow(DemoGuardError);
    expect(() => resolveDemoTarget({ DEMO_DATABASE_URL: "postgresql://u:p@localhost/ielts_water" }, { requirePassword: false })).toThrow(DemoGuardError);
  });

  it("switches real email off and the mock identity provider on, and leaves the payment provider alone", () => {
    const env: Record<string, string | undefined> = { SMTP_HOST: "smtp.example.com", SMTP_PORT: "465", SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "x <x@example.com>" };
    applyDemoEnv(env, { databaseUrl: DEFAULT_DEMO_DATABASE_URL, password: "" });
    expect(env.SMTP_HOST).toBe("");
    expect(validateSmtpEnv(env)).toBeNull();
    expect(env.AUTH_EMAIL_VERIFICATION).toBe("optional");
    expect(env.IDENTITY_PROVIDER).toBe("mock");
    // PAY-06: no payment mock any more; the demo keeps what is configured (payos or none).
    expect(env.PAYMENT_PROVIDER).toBeUndefined();
    const configured: Record<string, string | undefined> = { PAYMENT_PROVIDER: "payos" };
    applyDemoEnv(configured, { databaseUrl: DEFAULT_DEMO_DATABASE_URL, password: "" });
    expect(configured.PAYMENT_PROVIDER).toBe("payos");
    expect(env.DATABASE_URL).toBe(DEFAULT_DEMO_DATABASE_URL);
  });

  it("refuses a database that is not on localhost", () => {
    for (const host of ["db.example.com", "10.0.0.5", "localhost.evil.test"]) {
      const env = { DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: `postgresql://u:p@${host}:5432/ielts_water_demo` };
      expect(() => resolveDemoTarget(env), host).toThrow(/localhost/);
    }
    expect(resolveDemoTarget({ DEMO_PASSWORD: PASSWORD, DEMO_DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/ielts_water_demo" }).databaseUrl).toContain("127.0.0.1");
  });

  it("refuses a missing or too short DEMO_PASSWORD, saying what to do", () => {
    expect(() => resolveDemoTarget({})).toThrow(/DEMO_PASSWORD is not set/);
    expect(() => resolveDemoTarget({ DEMO_PASSWORD: "short" })).toThrow(/at least|10-200/);
  });

  it("draws a valid PNG avatar the app accepts", () => {
    const png = initialsAvatarPng("MA", [56, 189, 248], [14, 116, 144]);
    expect(detectAvatarType(png)?.mime).toBe("image/png");
    expect(png.length).toBeLessThan(1024 * 1024);
    expect(() => initialsAvatarPng("1!", [0, 0, 0], [0, 0, 0])).toThrow();
  });
});
