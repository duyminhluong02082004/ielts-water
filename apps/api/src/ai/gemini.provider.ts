import type { GeminiConfig } from "./ai.env";
import { AiError, type AiProvider, type AiRawResponse, type AiRequest } from "./ai.types";

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  modelVersion?: string;
  error?: { status?: string; message?: string; details?: { "@type"?: string; retryDelay?: string }[] };
};

/**
 * Google Gemini over its REST API (no SDK dependency). The key travels in a
 * header, never in the URL, so it cannot end up in an access log.
 */
export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  readonly model: string;
  readonly requestsPerMinute: number;

  constructor(
    private readonly config: GeminiConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.model = config.model;
    this.requestsPerMinute = config.requestsPerMinute;
  }

  /**
   * Tries the configured model, then each fallback, moving on when a model
   * is overloaded or out of quota (429/5xx/timeout) or refuses the request
   * (400/404). Each free-tier model has its own quota, so a fallback often
   * answers when the first is busy. Auth, safety and output errors are
   * returned straight away.
   */
  async generate(request: AiRequest): Promise<AiRawResponse> {
    let capacityError: AiError | null = null;
    let modelError: AiError | null = null;
    for (const model of [this.model, ...this.config.fallbackModels]) {
      try {
        return await this.generateWith(model, request);
      } catch (error: unknown) {
        if (!(error instanceof AiError)) throw error;
        if (CAPACITY_ERRORS.has(error.code)) capacityError = error;
        // A retired model (404) or one that refuses this request shape (400)
        // says nothing about the next model, so keep going.
        else if (error.code === "INVALID_REQUEST") modelError ??= error;
        else throw error;
      }
    }
    // Busy beats broken: a capacity error is worth retrying later.
    throw (capacityError ?? modelError) as AiError;
  }

  private async generateWith(model: string, request: AiRequest): Promise<AiRawResponse> {
    const url = `${this.config.baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: "user", parts: [{ text: request.prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: request.jsonSchema,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        // No thinking pass: a short reply in about two seconds instead of many.
        ...(request.lowLatency ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    let response: Response;
    let payload: GeminiResponse;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.config.apiKey },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      payload = (await response.json().catch(() => ({}))) as GeminiResponse;
    } catch (error: unknown) {
      if (controller.signal.aborted) throw new AiError("TIMEOUT", `Gemini did not answer within ${this.config.timeoutMs}ms`);
      throw new AiError("PROVIDER_ERROR", `Gemini request failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) throw httpError(response.status, payload);

    if (payload.promptFeedback?.blockReason) {
      throw new AiError("BLOCKED", `Gemini blocked the prompt: ${payload.promptFeedback.blockReason}`);
    }
    const candidate = payload.candidates?.[0];
    const finish = candidate?.finishReason ?? "";
    if (finish === "MAX_TOKENS") throw new AiError("OUTPUT_TRUNCATED", "Gemini hit the output token limit");
    if (finish && finish !== "STOP") throw new AiError("BLOCKED", `Gemini stopped with ${finish}`);

    // Thinking models may return thought parts first; only answer parts are output.
    const text = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text)
      .join("");
    if (!text.trim()) throw new AiError("MALFORMED_OUTPUT", "Gemini returned no text");

    return {
      text,
      model: payload.modelVersion ?? model,
      inputTokens: payload.usageMetadata?.promptTokenCount ?? null,
      outputTokens: payload.usageMetadata?.candidatesTokenCount ?? null,
    };
  }
}

/** Failures that mean "this model is busy or out of quota right now", not "this request is bad". */
const CAPACITY_ERRORS = new Set(["RATE_LIMITED", "PROVIDER_ERROR", "TIMEOUT"]);

function httpError(status: number, payload: GeminiResponse): AiError {
  const detail = `${status} ${payload.error?.status ?? ""} ${(payload.error?.message ?? "").slice(0, 200)}`.trim();
  if (status === 429) return new AiError("RATE_LIMITED", `Gemini rate limit: ${detail}`, retryDelayMs(payload));
  if (status === 401 || status === 403) return new AiError("AUTH_ERROR", `Gemini rejected the credentials: ${detail}`);
  if (status >= 500) return new AiError("PROVIDER_ERROR", `Gemini server error: ${detail}`);
  // 400/404: a bad request or an unknown model — configuration, not worth retrying.
  return new AiError("INVALID_REQUEST", `Gemini refused the request: ${detail}`);
}

function retryDelayMs(payload: GeminiResponse): number | null {
  const info = payload.error?.details?.find((detail) => detail["@type"]?.endsWith("RetryInfo"));
  const match = info?.retryDelay ? /^(\d+(?:\.\d+)?)s$/.exec(info.retryDelay) : null;
  return match ? Math.ceil(Number(match[1]) * 1000) : null;
}
