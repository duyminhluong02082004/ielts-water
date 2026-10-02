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
    expect(result.configured && result.gemini).toMatchObject({ model: "gemini-3.8-flash", requestsPerMinute: 5, timeoutMs: 60_000 });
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
