import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { validateQuickTranslateEnv } from "../src/quick-translate/quick-translate.env";
import {
  QUICK_TRANSLATE_CONTEXT_MAX_LENGTH,
  QUICK_TRANSLATE_TEXT_MAX_LENGTH,
} from "../src/quick-translate/quick-translate.schema";

// RD-22A: no live DeepL credential is available in this environment (and
// none is invented/committed here — see the RD-22A report). Everything
// below is a MOCKED-PROVIDER contract test: a local HTTP server stands in
// for DeepL (DEEPL_API_BASE_URL points at it), proving this module's own
// request construction, response mapping, error handling and
// no-credential-leakage behavior. It does NOT prove DeepL's own
// translation/disambiguation quality — that remains to be live-verified
// once a real credential exists.

type MockDeepLRequest = {
  body: { text?: unknown; context?: unknown; source_lang?: unknown; target_lang?: unknown };
  headers: IncomingHttpHeaders;
};

type MockDeepLHandler = (req: MockDeepLRequest) => { status: number; body: unknown };

async function startMockDeepLServer(
  handler: MockDeepLHandler,
): Promise<{ server: Server; baseUrl: string; requests: MockDeepLRequest[] }> {
  const requests: MockDeepLRequest[] = [];

  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      const parsedBody = raw ? JSON.parse(raw) : {};
      const record: MockDeepLRequest = { body: parsedBody, headers: req.headers };
      requests.push(record);

      const { status, body } = handler(record);
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return { server, baseUrl: `http://127.0.0.1:${port}`, requests };
}

async function buildApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  return app;
}

describe("Quick Translate — environment validation (unit, no server)", () => {
  it("derives the free-tier host from a ':fx'-suffixed key", () => {
    const availability = validateQuickTranslateEnv({ DEEPL_API_KEY: "abc123:fx" });
    expect(availability.configured).toBe(true);
    if (!availability.configured) throw new Error("expected configured");
    expect(availability.config.baseUrl).toBe("https://api-free.deepl.com");
  });

  it("derives the pro host from a key without the ':fx' suffix", () => {
    const availability = validateQuickTranslateEnv({ DEEPL_API_KEY: "abc123" });
    expect(availability.configured).toBe(true);
    if (!availability.configured) throw new Error("expected configured");
    expect(availability.config.baseUrl).toBe("https://api.deepl.com");
  });

  it("honors an explicit DEEPL_API_BASE_URL override", () => {
    const availability = validateQuickTranslateEnv({
      DEEPL_API_KEY: "abc123:fx",
      DEEPL_API_BASE_URL: "http://127.0.0.1:9999",
    });
    expect(availability.configured).toBe(true);
    if (!availability.configured) throw new Error("expected configured");
    expect(availability.config.baseUrl).toBe("http://127.0.0.1:9999");
  });

  it("resolves to 'not configured' (not a throw) when DEEPL_API_KEY is missing", () => {
    expect(validateQuickTranslateEnv({})).toEqual({ configured: false });
  });

  it("resolves to 'not configured' (not a throw) when DEEPL_API_KEY is an empty string", () => {
    expect(validateQuickTranslateEnv({ DEEPL_API_KEY: "   " })).toEqual({
      configured: false,
    });
  });

  it("defaults DEEPL_TIMEOUT_MS to 8000ms", () => {
    const availability = validateQuickTranslateEnv({ DEEPL_API_KEY: "abc123" });
    expect(availability.configured).toBe(true);
    if (!availability.configured) throw new Error("expected configured");
    expect(availability.config.timeoutMs).toBe(8000);
  });

  it("still fails loudly on a malformed DEEPL_TIMEOUT_MS even with no DEEPL_API_KEY present", () => {
    expect(() => validateQuickTranslateEnv({ DEEPL_TIMEOUT_MS: "not-a-number" })).toThrow(
      /Invalid Quick Translate environment configuration/,
    );
  });

  it("still fails loudly on a malformed DEEPL_API_BASE_URL even with no DEEPL_API_KEY present", () => {
    expect(() =>
      validateQuickTranslateEnv({ DEEPL_API_BASE_URL: "not-a-url" }),
    ).toThrow(/Invalid Quick Translate environment configuration/);
  });
});

describe("POST /api/v1/quick-translate (e2e)", () => {
  let app: INestApplication;
  let mock: Awaited<ReturnType<typeof startMockDeepLServer>>;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalDeeplApiKey = process.env.DEEPL_API_KEY;
  const originalDeeplBaseUrl = process.env.DEEPL_API_BASE_URL;
  const originalDeeplTimeout = process.env.DEEPL_TIMEOUT_MS;

  beforeAll(() => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
  });

  afterEach(async () => {
    if (app) await app.close();
    if (mock) await new Promise<void>((resolve) => mock.server.close(() => resolve()));
  });

  afterAll(() => {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalDeeplApiKey === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = originalDeeplApiKey;
    if (originalDeeplBaseUrl === undefined) delete process.env.DEEPL_API_BASE_URL;
    else process.env.DEEPL_API_BASE_URL = originalDeeplBaseUrl;
    if (originalDeeplTimeout === undefined) delete process.env.DEEPL_TIMEOUT_MS;
    else process.env.DEEPL_TIMEOUT_MS = originalDeeplTimeout;
  });

  describe("validation", () => {
    beforeEach(async () => {
      // A fresh app per test, consistent with the other describe blocks
      // below — the outer afterEach closes it after every test, so a
      // shared beforeAll app here would be torn down after the first case.
      process.env.DEEPL_API_KEY = "test-key-for-validation-only";
      delete process.env.DEEPL_API_BASE_URL;
      app = await buildApp();
    });

    it("rejects a missing text field with a PLAT-02 VALIDATION_FAILED envelope", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ context: "The kākāpō is critically endangered." });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: "VALIDATION_FAILED",
          message: expect.any(String),
          details: { fields: { text: "REQUIRED" } },
        },
      });
    });

    it("rejects a missing context field", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered" });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields).toEqual({ context: "REQUIRED" });
    });

    it("rejects text longer than the max length", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({
          text: "a".repeat(QUICK_TRANSLATE_TEXT_MAX_LENGTH + 1),
          context: "some context",
        });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields).toEqual({ text: "TOO_LONG" });
    });

    it("rejects context longer than the max length", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({
          text: "endangered",
          context: "a".repeat(QUICK_TRANSLATE_CONTEXT_MAX_LENGTH + 1),
        });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields).toEqual({ context: "TOO_LONG" });
    });

    it("rejects unrecognized fields (strict request schema)", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some context", sourceLang: "EN" });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
    });

    it("rejects an empty-string text after trimming", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "   ", context: "some context" });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields).toEqual({ text: "REQUIRED" });
    });
  });

  describe("successful translation (mocked provider)", () => {
    it("returns only the selected text's translation, never the context", async () => {
      mock = await startMockDeepLServer(() => ({
        status: 200,
        body: { translations: [{ detected_source_language: "EN", text: "cực kỳ nguy cấp" }] },
      }));
      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = mock.baseUrl;
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({
          text: "critically endangered",
          context:
            "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ translatedText: "cực kỳ nguy cấp" });

      // Proves the outbound request to the provider carried both fields,
      // fixed EN->VI, and never the client-facing API's own body shape.
      expect(mock.requests).toHaveLength(1);
      expect(mock.requests[0].body).toEqual({
        text: ["critically endangered"],
        context:
          "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
        source_lang: "EN",
        target_lang: "VI",
      });
    });

    it("threads different contexts through to the provider as different requests (context-sensitivity of the wiring)", async () => {
      const receivedContexts: unknown[] = [];
      mock = await startMockDeepLServer((req) => {
        receivedContexts.push(req.body.context);
        // Simulates a provider that resolves the same ambiguous word
        // differently depending on context — proving the RESPONSE this
        // module surfaces already varies per-context; DeepL's own
        // disambiguation quality is not something this mock can verify.
        const translated = req.body.context === "context-a" ? "nghĩa A" : "nghĩa B";
        return { status: 200, body: { translations: [{ text: translated }] } };
      });
      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = mock.baseUrl;
      app = await buildApp();

      const responseA = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "bank", context: "context-a" });
      const responseB = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "bank", context: "context-b" });

      expect(responseA.body).toEqual({ translatedText: "nghĩa A" });
      expect(responseB.body).toEqual({ translatedText: "nghĩa B" });
      expect(receivedContexts).toEqual(["context-a", "context-b"]);
    });

    it("never leaks the DeepL API key into its own HTTP response, while still sending it to the provider", async () => {
      mock = await startMockDeepLServer(() => ({
        status: 200,
        body: { translations: [{ text: "kết quả" }] },
      }));
      process.env.DEEPL_API_KEY = "super-secret-test-key:fx";
      process.env.DEEPL_API_BASE_URL = mock.baseUrl;
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(JSON.stringify(response.body)).not.toContain("super-secret-test-key");
      expect(mock.requests[0].headers.authorization).toBe(
        "DeepL-Auth-Key super-secret-test-key:fx",
      );
    });
  });

  describe("provider failure handling", () => {
    it("maps a provider 5xx to a controlled 502, never forwarding the raw provider body", async () => {
      mock = await startMockDeepLServer(() => ({
        status: 500,
        body: { message: "internal deepl failure detail that must not leak" },
      }));
      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = mock.baseUrl;
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(response.status).toBe(502);
      expect(response.body.error.code).toBe("BAD_GATEWAY");
      expect(JSON.stringify(response.body)).not.toContain("internal deepl failure detail");
    });

    it("maps a provider auth failure (403) to the same controlled 502, never revealing which credential failed", async () => {
      mock = await startMockDeepLServer(() => ({
        status: 403,
        body: { message: "Wrong endpoint. Use the api-free endpoint." },
      }));
      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = mock.baseUrl;
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(response.status).toBe(502);
      expect(JSON.stringify(response.body)).not.toContain("api-free endpoint");
    });

    it("maps a provider that responds slower than the configured timeout to a controlled 504", async () => {
      // DEEPL_TIMEOUT_MS has a 1000ms floor (see quick-translate.env.ts) —
      // RESPOND_AFTER_MS must clear it with room to spare.
      const RESPOND_AFTER_MS = 2500;

      // A dedicated slow server (startMockDeepLServer's shared handler
      // always responds immediately, so it can't model this): accepts the
      // connection but only calls
      // res.end() after RESPOND_AFTER_MS, which is longer than the
      // DEEPL_TIMEOUT_MS configured below — this exercises the real
      // AbortController path in deepl-translate.provider.ts, not just a
      // connection-refused network error.
      const slowServer = createServer((_req, res) => {
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ translations: [{ text: "too late" }] }));
        }, RESPOND_AFTER_MS);
      });
      await new Promise<void>((resolve) => slowServer.listen(0, "127.0.0.1", resolve));
      const address = slowServer.address();
      const slowPort = typeof address === "object" && address ? address.port : 0;

      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = `http://127.0.0.1:${slowPort}`;
      process.env.DEEPL_TIMEOUT_MS = "1000";
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(response.status).toBe(504);
      expect(response.body.error.code).toBe("GATEWAY_TIMEOUT");

      await new Promise<void>((resolve) => slowServer.close(() => resolve()));
      // Must not leak into later tests in this file, which expect the
      // default (8000ms) unless they set their own.
      delete process.env.DEEPL_TIMEOUT_MS;
    });

    it("maps a refused connection (provider unreachable) to a controlled 502", async () => {
      mock = await startMockDeepLServer(() => ({
        status: 200,
        body: { translations: [{ text: "unused" }] },
      }));
      const unreachableBaseUrl = mock.baseUrl;
      await new Promise<void>((resolve) => mock.server.close(() => resolve()));

      process.env.DEEPL_API_KEY = "test-key:fx";
      process.env.DEEPL_API_BASE_URL = unreachableBaseUrl;
      app = await buildApp();

      const response = await request(app.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(response.status).toBe(502);
      expect(response.body.error.code).toBe("BAD_GATEWAY");
    });
  });
});

describe("Quick Translate — provider not configured (e2e)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalDeeplApiKey = process.env.DEEPL_API_KEY;
  const originalDeeplBaseUrl = process.env.DEEPL_API_BASE_URL;
  const originalDeeplTimeout = process.env.DEEPL_TIMEOUT_MS;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    delete process.env.DEEPL_API_KEY;
    delete process.env.DEEPL_API_BASE_URL;
    delete process.env.DEEPL_TIMEOUT_MS;
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalDeeplApiKey === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = originalDeeplApiKey;
    if (originalDeeplBaseUrl === undefined) delete process.env.DEEPL_API_BASE_URL;
    else process.env.DEEPL_API_BASE_URL = originalDeeplBaseUrl;
    if (originalDeeplTimeout === undefined) delete process.env.DEEPL_TIMEOUT_MS;
    else process.env.DEEPL_TIMEOUT_MS = originalDeeplTimeout;
  });

  it("boots the whole app (AppModule) successfully with no DEEPL_API_KEY set", () => {
    expect(app).toBeDefined();
  });

  it("still serves unrelated routes (health) normally with no DEEPL_API_KEY set", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it("returns a controlled 503 PLAT-02 envelope and never attempts a provider call, even when a reachable base URL is configured", async () => {
    let providerCalled = false;
    const mock = await startMockDeepLServer(() => {
      providerCalled = true;
      return { status: 200, body: { translations: [{ text: "should never be reached" }] } };
    });
    // A reachable, well-formed DEEPL_API_BASE_URL is set, but DEEPL_API_KEY
    // is still absent — this proves the guard trips on the missing
    // credential itself, not merely on an unreachable host.
    process.env.DEEPL_API_BASE_URL = mock.baseUrl;
    const unconfiguredApp = await buildApp();

    try {
      const response = await request(unconfiguredApp.getHttpServer())
        .post("/api/v1/quick-translate")
        .send({ text: "endangered", context: "some sentence" });

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: expect.any(String),
        },
      });
      expect(JSON.stringify(response.body).toLowerCase()).not.toContain("deepl");
      expect(providerCalled).toBe(false);
      expect(mock.requests).toHaveLength(0);
    } finally {
      await unconfiguredApp.close();
      await new Promise<void>((resolve) => mock.server.close(() => resolve()));
      delete process.env.DEEPL_API_BASE_URL;
    }
  });
});
