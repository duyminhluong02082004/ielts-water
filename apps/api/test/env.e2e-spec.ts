import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { ConfigModule, ConfigService } from "@nestjs/config";
import type { Env } from "../src/config/env.schema";
import { validateEnv } from "../src/config/env.schema";

/**
 * Exercises the real ConfigModule.forRoot({ validate }) integration used by
 * AppModule — not Zod's own parsing internals — so these stay focused on the
 * one thing that matters: does the app boot, or fail clearly, for each case.
 */
describe("Environment configuration (e2e)", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPort = process.env.PORT;

  beforeEach(() => {
    delete process.env.NODE_ENV;
    delete process.env.PORT;
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;

    if (originalPort === undefined) delete process.env.PORT;
    else process.env.PORT = originalPort;
  });

  async function buildConfigModule() {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })],
    }).compile();

    return moduleRef.get(ConfigService<Env, true>);
  }

  it("boots with safe defaults when no env vars are set", async () => {
    const configService = await buildConfigModule();

    expect(configService.get("NODE_ENV", { infer: true })).toBe("development");
    expect(configService.get("PORT", { infer: true })).toBe(3001);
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
});
