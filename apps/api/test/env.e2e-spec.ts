import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { ConfigModule, ConfigService } from "@nestjs/config";
import type { Env } from "../src/config/env.schema";
import { allowedWebOrigins, validateEnv } from "../src/config/env.schema";

const VALID_DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:55432/ielts_water";

/**
 * Exercises the real ConfigModule.forRoot({ validate }) integration used by
 * AppModule — not Zod's own parsing internals — so these stay focused on the
 * one thing that matters: does the app boot, or fail clearly, for each case.
 */
describe("Environment configuration (e2e)", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPort = process.env.PORT;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalWebAppOrigin = process.env.WEB_APP_ORIGIN;

  beforeEach(() => {
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    process.env.DATABASE_URL = VALID_DATABASE_URL;
    delete process.env.WEB_APP_ORIGIN;
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;

    if (originalPort === undefined) delete process.env.PORT;
    else process.env.PORT = originalPort;

    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;

    if (originalWebAppOrigin === undefined) delete process.env.WEB_APP_ORIGIN;
    else process.env.WEB_APP_ORIGIN = originalWebAppOrigin;
  });

  async function buildConfigModule() {
    const moduleRef = await Test.createTestingModule({
      // ignoreEnvFile: these tests must be isolated from whatever real
      // apps/api/.env a developer happens to have on disk locally — they
      // exercise process.env mutations only, not file-loading behavior.
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
      ],
    }).compile();

    return moduleRef.get(ConfigService<Env, true>);
  }

  it("boots with safe defaults for NODE_ENV/PORT/WEB_APP_ORIGIN given a valid DATABASE_URL", async () => {
    const configService = await buildConfigModule();

    expect(configService.get("NODE_ENV", { infer: true })).toBe("development");
    expect(configService.get("PORT", { infer: true })).toBe(3001);
    expect(configService.get("DATABASE_URL", { infer: true })).toBe(VALID_DATABASE_URL);
    expect(configService.get("WEB_APP_ORIGIN", { infer: true })).toBe("http://localhost:3000");
  });

  it("accepts a custom WEB_APP_ORIGIN", async () => {
    process.env.WEB_APP_ORIGIN = "https://app.ielts-water.example";

    const configService = await buildConfigModule();

    expect(configService.get("WEB_APP_ORIGIN", { infer: true })).toBe(
      "https://app.ielts-water.example",
    );
  });

  it("fails clearly on a malformed WEB_APP_ORIGIN", async () => {
    process.env.WEB_APP_ORIGIN = "not-a-url";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("accepts a valid custom PORT", async () => {
    process.env.PORT = "4000";

    const configService = await buildConfigModule();

    expect(configService.get("PORT", { infer: true })).toBe(4000);
  });

  it("fails clearly on a malformed PORT", async () => {
    process.env.PORT = "not-a-number";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("fails clearly on an out-of-range PORT", async () => {
    process.env.PORT = "0";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("fails clearly on an unrecognized NODE_ENV", async () => {
    process.env.NODE_ENV = "staging";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("accepts the postgres:// scheme as well as postgresql://", async () => {
    process.env.DATABASE_URL = "postgres://ielts_water:ielts_water_dev@localhost:55432/ielts_water";

    const configService = await buildConfigModule();

    expect(configService.get("DATABASE_URL", { infer: true })).toBe(process.env.DATABASE_URL);
  });

  it("fails clearly when DATABASE_URL is missing", async () => {
    delete process.env.DATABASE_URL;

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("fails clearly when DATABASE_URL is not a syntactically valid URL", async () => {
    process.env.DATABASE_URL = "not-a-url";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });

  it("keeps variables it does not validate itself, so optional integrations still receive theirs", () => {
    const env = validateEnv({ DATABASE_URL: VALID_DATABASE_URL, STORAGE_DRIVER: "s3", PORT: "4000" });

    expect(env).toMatchObject({ STORAGE_DRIVER: "s3", PORT: 4000 });
  });

  it("fails clearly when DATABASE_URL uses an unsupported protocol", async () => {
    process.env.DATABASE_URL = "mysql://user:pass@localhost:3306/db";

    await expect(buildConfigModule()).rejects.toThrow(/Invalid environment configuration/);
  });
});

describe("Public demo origins and proxy hops (PLAT-03)", () => {
  const VALID = "postgresql://user:pass@localhost:5432/db";

  it("accepts extra browser origins alongside the canonical one", () => {
    const env = validateEnv({ DATABASE_URL: VALID, EXTRA_WEB_ORIGINS: " https://a.trycloudflare.com/ , http://192.168.1.49:3000" });
    expect(allowedWebOrigins(env)).toEqual(["http://localhost:3000", "https://a.trycloudflare.com", "http://192.168.1.49:3000"]);
  });

  it("defaults to the canonical origin only and no proxy override", () => {
    const env = validateEnv({ DATABASE_URL: VALID });
    expect(allowedWebOrigins(env)).toEqual(["http://localhost:3000"]);
    expect(env.TRUST_PROXY_HOPS).toBeUndefined();
  });

  it("rejects a malformed extra origin or hop count", () => {
    expect(() => validateEnv({ DATABASE_URL: VALID, EXTRA_WEB_ORIGINS: "not a url" })).toThrow();
    expect(() => validateEnv({ DATABASE_URL: VALID, TRUST_PROXY_HOPS: "two" })).toThrow();
    expect(validateEnv({ DATABASE_URL: VALID, TRUST_PROXY_HOPS: "2" }).TRUST_PROXY_HOPS).toBe(2);
  });
});
