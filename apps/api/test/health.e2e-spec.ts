import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";

describe("Health (e2e)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalDeeplApiKey = process.env.DEEPL_API_KEY;

  beforeAll(async () => {
    // Deliberately unreachable but syntactically valid: proves bootstrap and
    // these routes never require a live database connection (PrismaClient's
    // adapter connects lazily, only on first query — see PrismaModule).
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    // AppModule also constructs QuickTranslateModule (RD-22). DEEPL_API_KEY
    // is deliberately left unset here: this doubles as proof that the API
    // boots and unrelated routes work with no Quick Translate provider
    // credential configured at all — see quick-translate.e2e-spec.ts for
    // the dedicated "provider not configured" coverage.
    delete process.env.DEEPL_API_KEY;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();

    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;

    if (originalDeeplApiKey === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = originalDeeplApiKey;
  });

  it("GET /api/v1/health returns a bare, minimal liveness payload", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
    });
  });

  it("returns the PLAT-02 error envelope for an unmatched route", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: expect.any(String),
      },
    });
  });
});
