import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiJobQueue } from "../src/ai/ai-job-queue";
import { validateAiEnv } from "../src/ai/ai.env";
import { AiService } from "../src/ai/ai.service";
import { AiError, type AiProvider, type AiRawResponse } from "../src/ai/ai.types";
import { GeminiProvider } from "../src/ai/gemini.provider";
import { contentVersion } from "../src/common/content/content-version";

const config = {
  apiKey: "test-key-not-real",
  model: "gemini-test",
  fallbackModels: [] as string[],
  timeoutMs: 5_000,
  lowLatencyAttemptMs: 8_000,
  lowLatencyDeadlineMs: 20_000,
  requestsPerMinute: 60_000,
  baseUrl: "https://gemini.test",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const answer = (text: string, extra: Record<string, unknown> = {}) => ({
  candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 5 },
  ...extra,
});

const request = { system: "s", prompt: "p", jsonSchema: { type: "object" }, maxOutputTokens: 100, temperature: 0 };

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "RESOLVED";
  } catch (error) {
    return error instanceof AiError ? error.code : "UNKNOWN";
  }
}

describe("AI configuration", () => {
  it("is simply off when AI_PROVIDER is unset", () => {
    expect(validateAiEnv({})).toEqual({ configured: false });
  });

  it("requires a key for gemini and never echoes it", () => {
    expect(() => validateAiEnv({ AI_PROVIDER: "gemini" })).toThrow(/GEMINI_API_KEY/);
    expect(() => validateAiEnv({ AI_PROVIDER: "openai", GEMINI_API_KEY: "secret-123" })).toThrow(/AI_PROVIDER/);
    try {
      validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "secret-123", AI_TIMEOUT_MS: "abc" });
    } catch (error) {
      expect(String(error)).not.toContain("secret-123");
    }
  });

  it("parses fallback models, dropping the main model and blanks", () => {
    const result = validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", AI_MODEL: "a", AI_FALLBACK_MODELS: "a, b ,,c" });
    expect(result.configured && result.gemini.fallbackModels).toEqual(["b", "c"]);
    const none = validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", AI_FALLBACK_MODELS: "" });
    expect(none.configured && none.gemini.fallbackModels).toEqual([]);
  });

  it("applies free-tier friendly defaults", () => {
    const result = validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k" });
    expect(result.configured && result.gemini).toMatchObject({ model: "gemini-3.8-flash", requestsPerMinute: 5, timeoutMs: 60_000, lowLatencyAttemptMs: 8_000, lowLatencyDeadlineMs: 20_000 });
  });

  it("reads and bounds the live-request budget", () => {
    const set = validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", AI_LOW_LATENCY_ATTEMPT_MS: "3000", AI_LOW_LATENCY_DEADLINE_MS: "9000" });
    expect(set.configured && set.gemini).toMatchObject({ lowLatencyAttemptMs: 3_000, lowLatencyDeadlineMs: 9_000 });
    expect(() => validateAiEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", AI_LOW_LATENCY_ATTEMPT_MS: "5" })).toThrow(/AI_LOW_LATENCY_ATTEMPT_MS/);
  });
});

describe("Gemini provider", () => {
  it("sends the key in a header (not the URL) and asks for schema-constrained JSON", async () => {
    const fetchMock = vi.fn(async () => json(200, answer('{"ok":true}')));
    const result = await new GeminiProvider(config, fetchMock as unknown as typeof fetch).generate(request);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gemini.test/v1beta/models/gemini-test:generateContent");
    expect(url).not.toContain("test-key-not-real");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key-not-real");
    const body = JSON.parse(init.body as string);
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", responseJsonSchema: { type: "object" } });
    expect(result).toMatchObject({ text: '{"ok":true}', inputTokens: 12, outputTokens: 5 });
  });

  it("turns thinking off only for low-latency requests", async () => {
    const fetchMock = vi.fn(async () => json(200, answer("{}")));
    const provider = new GeminiProvider(config, fetchMock as unknown as typeof fetch);
    await provider.generate(request);
    await provider.generate({ ...request, lowLatency: true });
    const configs = fetchMock.mock.calls.map((call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string).generationConfig);
    expect(configs[0].thinkingConfig).toBeUndefined();
    expect(configs[1].thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  describe("thinkingBudget 0 refused by a model (AI-08)", () => {
    const live = { ...request, lowLatency: true, live: true };
    const refusal = () => json(400, { error: { code: 400, status: "INVALID_ARGUMENT", message: "Request contains an invalid argument." } });
    const modelOf = (url: string) => /models\/([^:]+):/.exec(url)![1];
    const thinkingOf = (init: RequestInit) => JSON.parse(init.body as string).generationConfig.thinkingConfig;
    // "lite" answers 400 whenever thinkingConfig is present; every other model answers 200.
    const fussyLite = (calls: { model: string; thinking: unknown }[]) =>
      (async (url: string, init: RequestInit) => {
        const model = modelOf(url);
        calls.push({ model, thinking: thinkingOf(init) });
        return model === "lite" && thinkingOf(init) ? refusal() : json(200, answer("{}", { modelVersion: model }));
      }) as unknown as typeof fetch;

    it("retries the same model once without thinkingConfig and remembers it", async () => {
      const calls: { model: string; thinking: unknown }[] = [];
      const provider = new GeminiProvider({ ...config, model: "lite", fallbackModels: ["b"] }, fussyLite(calls));
      expect((await provider.generate(live)).model).toBe("lite");
      expect(calls).toEqual([
        { model: "lite", thinking: { thinkingBudget: 0 } },
        { model: "lite", thinking: undefined },
      ]);
      calls.length = 0;
      expect((await provider.generate(live)).model).toBe("lite");
      expect(calls).toEqual([{ model: "lite", thinking: undefined }]); // remembered: no second 400
    });

    it("keeps sending thinkingBudget 0 to models that accept it", async () => {
      const calls: { model: string; thinking: unknown }[] = [];
      const provider = new GeminiProvider({ ...config, model: "a", fallbackModels: ["lite"] }, fussyLite(calls));
      await provider.generate(live);
      await provider.generate(live);
      expect(calls.map((call) => call.thinking)).toEqual([{ thinkingBudget: 0 }, { thinkingBudget: 0 }]);
    });

    it("does not learn from a 400 that the retry also gets (a genuinely bad request), and moves on", async () => {
      const calls: { model: string; thinking: unknown }[] = [];
      const fetchMock = (async (url: string, init: RequestInit) => {
        const model = modelOf(url);
        calls.push({ model, thinking: thinkingOf(init) });
        return model === "bad" ? refusal() : json(200, answer("{}", { modelVersion: model }));
      }) as unknown as typeof fetch;
      const provider = new GeminiProvider({ ...config, model: "bad", fallbackModels: ["good"] }, fetchMock);
      expect((await provider.generate(live)).model).toBe("good");
      expect(calls.map((call) => `${call.model}:${call.thinking ? "think0" : "plain"}`)).toEqual(["bad:think0", "bad:plain", "good:think0"]);
      calls.length = 0;
      await provider.generate({ ...request, lowLatency: true }); // configured order (live would start with the sticky "good")
      expect(calls[0]).toEqual({ model: "bad", thinking: { thinkingBudget: 0 } }); // still tried the normal way
    });

    it("forgets that a model refused thinkingBudget 0 after an hour, and tries again", async () => {
      const calls: { model: string; thinking: unknown }[] = [];
      const provider = new GeminiProvider({ ...config, model: "lite" }, fussyLite(calls));
      await provider.generate(live);
      calls.length = 0;
      const now = Date.now();
      const spy = vi.spyOn(Date, "now").mockReturnValue(now + 61 * 60_000);
      try {
        await provider.generate(live);
      } finally {
        spy.mockRestore();
      }
      expect(calls[0]).toEqual({ model: "lite", thinking: { thinkingBudget: 0 } });
    });

    it("does not treat a 400 that names another problem as a thinking refusal", async () => {
      let calls = 0;
      const other = (async () => {
        calls += 1;
        return json(400, { error: { status: "INVALID_ARGUMENT", message: "Invalid JSON payload received. Unknown name \"foo\"." } });
      }) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(config, other).generate(live))).toBe("INVALID_REQUEST");
      expect(calls).toBe(1);
    });

    it("does not retry other 4xx errors, and never for requests without thinkingConfig", async () => {
      let calls = 0;
      const notFound = (async () => {
        calls += 1;
        return json(404, { error: { status: "NOT_FOUND" } });
      }) as unknown as typeof fetch;
      await codeOf(new GeminiProvider(config, notFound).generate(live));
      expect(calls).toBe(1);
      calls = 0;
      const refuse = (async () => {
        calls += 1;
        return refusal();
      }) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(config, refuse).generate({ ...request, live: true }))).toBe("INVALID_REQUEST");
      expect(calls).toBe(1);
    });

    it("spends the retry inside the live budget", async () => {
      const calls: string[] = [];
      const slowRefusal = ((url: string, init: RequestInit) => {
        calls.push(modelOf(url));
        return new Promise((resolve) => setTimeout(() => resolve(thinkingOf(init) ? refusal() : json(200, answer("{}"))), 500));
      }) as unknown as typeof fetch;
      // 1 s budget, 500 ms per call: after the refusal under 750 ms is left, so the retry is not sent (busy, not a doomed call).
      const provider = new GeminiProvider({ ...config, lowLatencyAttemptMs: 900, lowLatencyDeadlineMs: 1_000 }, slowRefusal);
      expect(await codeOf(provider.generate(live))).toBe("TIMEOUT");
      expect(calls).toEqual(["gemini-test"]);
    });
  });

  it("skips thought parts from thinking models", async () => {
    const fetchMock = vi.fn(async () =>
      json(200, { candidates: [{ content: { parts: [{ text: "thinking…", thought: true }, { text: "{}" }] }, finishReason: "STOP" }] }),
    );
    expect((await new GeminiProvider(config, fetchMock as unknown as typeof fetch).generate(request)).text).toBe("{}");
  });

  it("maps provider failures to typed errors", async () => {
    const run = (response: Response) =>
      codeOf(new GeminiProvider(config, (async () => response) as unknown as typeof fetch).generate(request));
    expect(await run(json(429, { error: { status: "RESOURCE_EXHAUSTED" } }))).toBe("RATE_LIMITED");
    expect(await run(json(403, { error: { status: "PERMISSION_DENIED" } }))).toBe("AUTH_ERROR");
    expect(await run(json(404, { error: { status: "NOT_FOUND" } }))).toBe("INVALID_REQUEST");
    expect(await run(json(503, {}))).toBe("PROVIDER_ERROR");
    expect(await run(json(200, { promptFeedback: { blockReason: "SAFETY" } }))).toBe("BLOCKED");
    expect(await run(json(200, { candidates: [{ content: { parts: [{ text: "{" }] }, finishReason: "MAX_TOKENS" }] }))).toBe(
      "OUTPUT_TRUNCATED",
    );
    expect(await run(json(200, { candidates: [] }))).toBe("MALFORMED_OUTPUT");
  });

  it("falls back to the next model when one is overloaded or out of quota", async () => {
    const seen: string[] = [];
    const fetchMock = (async (url: string) => {
      seen.push(url.split("/models/")[1].split(":")[0]);
      if (seen.length === 1) return json(429, { error: { status: "RESOURCE_EXHAUSTED" } });
      if (seen.length === 2) return json(503, { error: { status: "UNAVAILABLE" } });
      return json(200, answer("{}", { modelVersion: "lite-1" }));
    }) as unknown as typeof fetch;
    const provider = new GeminiProvider({ ...config, fallbackModels: ["flash-2", "lite-1"] }, fetchMock);
    const result = await provider.generate(request);
    expect(seen).toEqual(["gemini-test", "flash-2", "lite-1"]);
    expect(result.model).toBe("lite-1");
  });

  it("moves past a retired or refusing model, but not past bad credentials", async () => {
    const seen: string[] = [];
    const mixed = (async (url: string) => {
      seen.push(url.split("/models/")[1].split(":")[0]);
      if (seen.length === 1) return json(404, { error: { status: "NOT_FOUND" } });
      if (seen.length === 2) return json(400, { error: { status: "INVALID_ARGUMENT" } });
      return json(200, answer("{}"));
    }) as unknown as typeof fetch;
    await new GeminiProvider({ ...config, fallbackModels: ["b", "c"] }, mixed).generate(request);
    expect(seen).toEqual(["gemini-test", "b", "c"]);

    let calls = 0;
    const badKey = (async () => {
      calls += 1;
      return json(403, { error: { status: "PERMISSION_DENIED" } });
    }) as unknown as typeof fetch;
    expect(await codeOf(new GeminiProvider({ ...config, fallbackModels: ["x"] }, badKey).generate(request))).toBe("AUTH_ERROR");
    expect(calls).toBe(1);
    const allRefuse = (async () => json(400, {})) as unknown as typeof fetch;
    expect(await codeOf(new GeminiProvider({ ...config, fallbackModels: ["x"] }, allRefuse).generate(request))).toBe("INVALID_REQUEST");
    const busy = (async () => json(503, {})) as unknown as typeof fetch;
    expect(await codeOf(new GeminiProvider({ ...config, fallbackModels: ["x", "y"] }, busy).generate(request))).toBe("PROVIDER_ERROR");
  });

  it("reads the retry delay Google asks for on 429", async () => {
    const response = json(429, { error: { status: "RESOURCE_EXHAUSTED", details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "17s" }] } });
    const error = await new GeminiProvider(config, (async () => response) as unknown as typeof fetch).generate(request).catch((e) => e);
    expect(error).toBeInstanceOf(AiError);
    expect(error.retryAfterMs).toBe(17_000);
    expect(error.transient).toBe(true);
  });

  it("times out instead of hanging", async () => {
    const hanging = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch;
    const provider = new GeminiProvider({ ...config, timeoutMs: 50 }, hanging);
    expect(await codeOf(provider.generate(request))).toBe("TIMEOUT");
  });

  it("reports an abort while reading the body as a timeout, and moves on", async () => {
    const calls: string[] = [];
    const stalled = ((url: string, init: RequestInit) => {
      calls.push(url);
      if (calls.length > 1) return Promise.resolve(json(200, answer("{}")));
      // Headers arrive, then the body never finishes until the attempt is aborted.
      const body = new ReadableStream({ start: (controller) => init.signal?.addEventListener("abort", () => controller.error(new Error("aborted"))) });
      return Promise.resolve(new Response(body, { status: 200 }));
    }) as unknown as typeof fetch;
    const provider = new GeminiProvider({ ...config, fallbackModels: ["b"], lowLatencyAttemptMs: 100, lowLatencyDeadlineMs: 5_000 }, stalled);
    expect((await provider.generate({ ...request, live: true })).text).toBe("{}");
    expect(calls).toHaveLength(2);
  });

  describe("live failover", () => {
    const live = { ...request, lowLatency: true, live: true };
    const modelOf = (url: string) => /models\/([^:]+):/.exec(url)![1];
    // Models in `hang` never answer (until aborted); every other model answers at once.
    const hangingFor = (hang: string[], calls: string[]) =>
      ((url: string, init: RequestInit) => {
        const model = modelOf(url);
        calls.push(model);
        if (!hang.includes(model)) return Promise.resolve(json(200, answer("{}")));
        return new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
      }) as unknown as typeof fetch;
    const chain = { ...config, fallbackModels: ["b", "c"], model: "a" };

    it("moves on after the short per-attempt timeout, not the full one", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider({ ...chain, timeoutMs: 60_000, lowLatencyAttemptMs: 40, lowLatencyDeadlineMs: 5_000 }, hangingFor(["a", "b"], calls));
      const started = Date.now();
      expect((await provider.generate(live)).text).toBe("{}");
      expect(calls).toEqual(["a", "b", "c"]);
      expect(Date.now() - started).toBeLessThan(2_000);
    });

    it("stops the chain at the deadline with a capacity error, and cools timed-out models even when clipped", async () => {
      const calls: string[] = [];
      const hang = ["a", "b"];
      // a: full 900ms attempt; b: clipped to about 800ms; under 750ms left, so c never starts.
      const provider = new GeminiProvider({ ...chain, lowLatencyAttemptMs: 900, lowLatencyDeadlineMs: 1_700 }, hangingFor(hang, calls));
      const error = await provider.generate(live).catch((e) => e);
      expect(error).toBeInstanceOf(AiError);
      expect(error.code).toBe("TIMEOUT");
      expect(calls).toEqual(["a", "b"]);
      // Both timed out (even the clipped b) and are cooling: the next live call starts with c.
      calls.length = 0;
      hang.length = 0;
      await provider.generate(live);
      expect(calls).toEqual(["c"]);
    });

    it("sends nothing when too little of the budget is left", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider({ ...chain, lowLatencyAttemptMs: 1_000, lowLatencyDeadlineMs: 500 }, hangingFor([], calls));
      expect(await codeOf(provider.generate(live))).toBe("TIMEOUT");
      expect(calls).toEqual([]);
    });

    it("leaves non-live requests on the full timeout and the whole chain, even when marked lowLatency", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider({ ...chain, timeoutMs: 150, lowLatencyAttemptMs: 10, lowLatencyDeadlineMs: 20 }, hangingFor(["a", "b"], calls));
      const started = Date.now();
      expect((await provider.generate({ ...request, lowLatency: true })).text).toBe("{}");
      expect(calls).toEqual(["a", "b", "c"]);
      expect(Date.now() - started).toBeGreaterThanOrEqual(280); // two full 150ms timeouts
    });

    it("tries a model that just failed on capacity last, and forgets it once it answers", async () => {
      let aDown = true;
      const calls: string[] = [];
      const fetchMock = (async (url: string) => {
        const model = modelOf(url);
        calls.push(model);
        return model === "a" && aDown ? json(503, {}) : json(200, answer("{}"));
      }) as unknown as typeof fetch;
      const provider = new GeminiProvider(chain, fetchMock);
      await provider.generate(live);
      expect(calls).toEqual(["a", "b"]);
      calls.length = 0;
      await provider.generate(live);
      expect(calls).toEqual(["b"]);
      // Non-live requests keep the configured order, and a success clears the mark (b stays sticky for live).
      calls.length = 0;
      aDown = false;
      await provider.generate(request);
      expect(calls).toEqual(["a"]);
      calls.length = 0;
      await provider.generate(live);
      expect(calls).toEqual(["b"]);
    });

    it("still tries every model when all are marked", async () => {
      const calls: string[] = [];
      let down = true;
      const fetchMock = (async (url: string) => {
        calls.push(modelOf(url));
        return down ? json(503, {}) : json(200, answer("{}"));
      }) as unknown as typeof fetch;
      const provider = new GeminiProvider(chain, fetchMock);
      expect(await codeOf(provider.generate(live))).toBe("PROVIDER_ERROR");
      expect(calls).toEqual(["a", "b", "c"]);
      calls.length = 0;
      down = false;
      await provider.generate(live);
      expect(calls).toEqual(["a"]);
    });
  });

  describe("live hedging (AI-LIVE-01)", () => {
    const live = { ...request, lowLatency: true, live: true };
    const modelOf = (url: string) => /models\/([^:]+):/.exec(url)![1];
    const chain = { ...config, model: "a", fallbackModels: ["b", "c"], timeoutMs: 60_000, lowLatencyAttemptMs: 5_000, lowLatencyDeadlineMs: 10_000, liveStaggerMs: 60 };
    // Models in `hang` never answer until aborted; the rest answer at once. Aborts are recorded.
    const stub = (hang: string[], calls: string[], aborted: string[] = []) =>
      ((url: string, init: RequestInit) => {
        const model = modelOf(url);
        calls.push(model);
        if (!hang.includes(model)) return Promise.resolve(json(200, answer("{}", { modelVersion: model })));
        return new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () => {
            aborted.push(model);
            reject(new Error("aborted"));
          }),
        );
      }) as unknown as typeof fetch;

    it("answers through the fallback after about one stagger, not after the attempt timeout", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider(chain, stub(["a"], calls));
      const started = Date.now();
      expect((await provider.generate(live)).model).toBe("b");
      expect(Date.now() - started).toBeLessThan(1_000);
      expect(calls).toEqual(["a", "b"]);
    });

    it("tries the model that answered last first on the next live request", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider(chain, stub(["a"], calls));
      await provider.generate(live);
      calls.length = 0;
      expect((await provider.generate(live)).model).toBe("b");
      expect(calls).toEqual(["b"]);
    });

    it("aborts the requests still in flight once one answers", async () => {
      const calls: string[] = [];
      const aborted: string[] = [];
      const provider = new GeminiProvider(chain, stub(["a", "b"], calls, aborted));
      expect((await provider.generate(live)).model).toBe("c");
      expect(calls).toEqual(["a", "b", "c"]);
      expect(aborted.sort()).toEqual(["a", "b"]);
      // c is now sticky and answers alone.
      calls.length = 0;
      await provider.generate(live);
      expect(calls).toEqual(["c"]);
    });

    it("does not cool a loser that was aborted because another model won", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider(chain, stub(["a"], calls));
      await provider.generate(live); // a aborted, b wins and is sticky
      const spy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 16 * 60_000); // sticky expired; a would still be cooling if it had been marked
      calls.length = 0;
      try {
        await provider.generate(live);
      } finally {
        spy.mockRestore();
      }
      expect(calls[0]).toBe("a");
    });

    it("starts the next model at once when one fails immediately", async () => {
      const calls: string[] = [];
      const fetchMock = (async (url: string) => {
        calls.push(modelOf(url));
        return modelOf(url) === "c" ? json(200, answer("{}")) : json(503, {});
      }) as unknown as typeof fetch;
      const provider = new GeminiProvider({ ...chain, liveStaggerMs: 5_000 }, fetchMock);
      const started = Date.now();
      await provider.generate(live);
      expect(calls).toEqual(["a", "b", "c"]);
      expect(Date.now() - started).toBeLessThan(1_000);
    });

    it("cools a model that timed out so the next requests skip it", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider({ ...chain, lowLatencyAttemptMs: 100, liveStaggerMs: 5_000 }, stub(["a", "b"], calls));
      await provider.generate(live); // a, b time out, c answers
      calls.length = 0;
      const spy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 16 * 60_000); // sticky expired, cooling (5 min) too
      try {
        await provider.generate(live);
      } finally {
        spy.mockRestore();
      }
      expect(calls[0]).toBe("a");
      calls.length = 0;
      await provider.generate(live); // within the cooldown: a and b go last, c is first
      expect(calls).toEqual(["c"]);
    });

    it("keeps background requests on the configured order, one model at a time", async () => {
      const calls: string[] = [];
      const provider = new GeminiProvider({ ...chain, timeoutMs: 120 }, stub(["a"], calls));
      await provider.generate(live); // makes b sticky for live
      calls.length = 0;
      const started = Date.now();
      expect((await provider.generate({ ...request, lowLatency: true })).model).toBe("b");
      expect(calls).toEqual(["a", "b"]);
      expect(Date.now() - started).toBeGreaterThanOrEqual(100); // waited for a's full timeout
    });

    it("fails with the same error as before when nothing answers", async () => {
      const busy = (async () => json(503, {})) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(chain, busy).generate(live))).toBe("PROVIDER_ERROR");
      const refuse = (async () => json(404, {})) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(chain, refuse).generate(live))).toBe("INVALID_REQUEST");
      const mixed = (async (url: string) => (modelOf(url) === "a" ? json(404, {}) : json(503, {}))) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(chain, mixed).generate(live))).toBe("PROVIDER_ERROR");
      const badKey = (async () => json(403, {})) as unknown as typeof fetch;
      expect(await codeOf(new GeminiProvider(chain, badKey).generate(live))).toBe("AUTH_ERROR");
      const hung = stub(["a", "b", "c"], []);
      expect(await codeOf(new GeminiProvider({ ...chain, lowLatencyAttemptMs: 100 }, hung).generate(live))).toBe("TIMEOUT");
    });
  });
});

describe("AiService", () => {
  const Schema = z.object({ verdict: z.enum(["TRUE", "FALSE"]), reason: z.string().min(1) });
  const fake = (text: string, requestsPerMinute = 60_000): AiProvider & { calls: number } => ({
    name: "fake",
    model: "fake-1",
    requestsPerMinute,
    calls: 0,
    async generate(): Promise<AiRawResponse> {
      this.calls += 1;
      return { text, model: "fake-1", inputTokens: 1, outputTokens: 1 };
    },
  });
  const task = { name: "t", system: "s", prompt: "p", schema: Schema };

  it("returns validated, typed data", async () => {
    const result = await new AiService(fake('{"verdict":"FALSE","reason":"closed on Sundays"}')).generate(task);
    expect(result.data).toEqual({ verdict: "FALSE", reason: "closed on Sundays" });
  });

  it("rejects non-JSON and off-schema output", async () => {
    expect(await codeOf(new AiService(fake("not json")).generate(task))).toBe("MALFORMED_OUTPUT");
    expect(await codeOf(new AiService(fake('{"verdict":"MAYBE","reason":"x"}')).generate(task))).toBe("MALFORMED_OUTPUT");
  });

  it("reports NOT_CONFIGURED without a provider", async () => {
    const service = new AiService(null);
    expect(service.isConfigured).toBe(false);
    expect(await codeOf(service.generate(task))).toBe("NOT_CONFIGURED");
  });

  it("passes a JSON schema derived from the Zod schema", async () => {
    let seen: Record<string, unknown> = {};
    const provider = fake('{"verdict":"TRUE","reason":"r"}');
    provider.generate = async (req) => {
      seen = req.jsonSchema;
      return { text: '{"verdict":"TRUE","reason":"r"}', model: "fake-1", inputTokens: null, outputTokens: null };
    };
    await new AiService(provider).generate(task);
    expect(seen).toMatchObject({ type: "object", required: ["verdict", "reason"] });
    expect(seen).not.toHaveProperty("$schema");
  });

  it("sends the shape without size limits (Zod still enforces them)", async () => {
    let seen: Record<string, unknown> = {};
    const provider = fake("{}");
    provider.generate = async (req) => {
      seen = req.jsonSchema;
      return { text: '{"items":["a"]}', model: "fake-1", inputTokens: null, outputTokens: null };
    };
    const limited = z.object({ items: z.array(z.string().max(5)).max(2) });
    await new AiService(provider).generate({ name: "t", system: "s", prompt: "p", schema: limited });
    expect(JSON.stringify(seen)).not.toMatch(/maxItems|maxLength/);
    provider.generate = async () => ({ text: '{"items":["a","b","c"]}', model: "fake-1", inputTokens: null, outputTokens: null });
    expect(await codeOf(new AiService(provider).generate({ name: "t", system: "s", prompt: "p", schema: limited }))).toBe("MALFORMED_OUTPUT");
  });

  it("spaces calls under the per-minute limit", async () => {
    const service = new AiService(fake('{"verdict":"TRUE","reason":"r"}', 600)); // one per 100ms
    const started = Date.now();
    await Promise.all([service.generate(task), service.generate(task), service.generate(task)]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(190);
  });

  it("does not space live calls behind the per-minute limit", async () => {
    const service = new AiService(fake('{"verdict":"TRUE","reason":"r"}', 1)); // one per minute
    const started = Date.now();
    await Promise.all([service.generate({ ...task, live: true }), service.generate({ ...task, live: true })]);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("still spaces a lowLatency call that is not live", async () => {
    const service = new AiService(fake('{"verdict":"TRUE","reason":"r"}', 600)); // one per 100ms
    const started = Date.now();
    await Promise.all([1, 2, 3].map(() => service.generate({ ...task, lowLatency: true })));
    expect(Date.now() - started).toBeGreaterThanOrEqual(190);
  });

  it("makes background calls wait behind live traffic", async () => {
    const service = new AiService(fake('{"verdict":"TRUE","reason":"r"}', 600)); // one per 100ms
    const started = Date.now();
    await Promise.all([service.generate({ ...task, live: true }), service.generate({ ...task, live: true })]);
    await service.generate(task);
    expect(Date.now() - started).toBeGreaterThanOrEqual(190);
  });
});

describe("AiJobQueue", () => {
  function harness(outcomes: (Error | null)[]) {
    const state = { status: "PENDING", attempts: 0, runs: 0, failures: [] as { code: string; retry: boolean }[] };
    const queue = new AiJobQueue(
      {
        async claim() {
          if (state.status !== "PENDING") return null;
          state.status = "PROCESSING";
          state.attempts += 1;
          return state.attempts;
        },
        async run() {
          const outcome = outcomes[state.runs++];
          if (outcome) throw outcome;
          state.status = "COMPLETED";
        },
        async recordFailure(_id, failure) {
          state.failures.push({ code: failure.code, retry: failure.retry });
          state.status = failure.retry ? "PENDING" : "FAILED";
        },
      },
      { name: "test", maxAttempts: 3, baseRetryDelayMs: 5 },
    );
    return { state, queue };
  }

  const settle = async (queue: AiJobQueue) => {
    for (let i = 0; i < 20; i++) {
      await queue.idle();
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
  };

  it("runs a job once even if enqueued repeatedly", async () => {
    const { state, queue } = harness([null]);
    queue.enqueue("a");
    queue.enqueue("a");
    queue.enqueue("a");
    await settle(queue);
    expect(state).toMatchObject({ status: "COMPLETED", runs: 1 });
  });

  it("retries transient failures, then completes", async () => {
    const { state, queue } = harness([new AiError("RATE_LIMITED", "429"), new AiError("TIMEOUT", "slow"), null]);
    queue.enqueue("a");
    await settle(queue);
    expect(state.status).toBe("COMPLETED");
    expect(state.failures.map((f) => f.code)).toEqual(["RATE_LIMITED", "TIMEOUT"]);
  });

  it("gives up after the attempt limit", async () => {
    const { state, queue } = harness([1, 2, 3, 4].map(() => new AiError("PROVIDER_ERROR", "down")));
    queue.enqueue("a");
    await settle(queue);
    expect(state).toMatchObject({ status: "FAILED", attempts: 3 });
    expect(state.failures.at(-1)).toEqual({ code: "PROVIDER_ERROR", retry: false });
  });

  it("does not retry configuration errors or bugs", async () => {
    for (const error of [new AiError("AUTH_ERROR", "bad key"), new Error("TypeError in our code")]) {
      const { state, queue } = harness([error, null]);
      queue.enqueue("a");
      await settle(queue);
      expect(state).toMatchObject({ status: "FAILED", runs: 1 });
    }
  });
});

describe("contentVersion (CNT-02)", () => {
  it("is sha256:<16 hex>, stable and independent of key order", () => {
    const a = contentVersion({ question: "Q1", answer: "TRUE", options: ["a", "b"] });
    const b = contentVersion({ options: ["a", "b"], answer: "TRUE", question: "Q1" });
    expect(a).toMatch(/^sha256:[0-9a-f]{16}$/);
    expect(a).toBe(b);
  });

  it("changes when answer-affecting content changes", () => {
    expect(contentVersion({ answer: "TRUE" })).not.toBe(contentVersion({ answer: "FALSE" }));
    expect(contentVersion({ options: ["a", "b"] })).not.toBe(contentVersion({ options: ["b", "a"] }));
  });
});
