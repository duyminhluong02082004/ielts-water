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
  /** model -> time until which it is tried last for live requests, after a capacity failure. */
  private readonly coolingUntil = new Map<string, number>();
  /**
   * Models that answered 400 to thinkingBudget 0 and then 200 to the same request without it
   * (gemini-3.5-flash-lite does). Remembered in memory only: later low-latency calls omit it directly.
   */
  private readonly noZeroThinkingUntil = new Map<string, number>();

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
   *
   * A live request (a person is waiting) gives each model a short
   * attempt and the whole chain a deadline, then fails with the capacity
   * error so the caller reports "busy" instead of outlasting the web proxy.
   * Models that just failed on capacity are tried last for a short while.
   */
  async generate(request: AiRequest): Promise<AiRawResponse> {
    let capacityError: AiError | null = null;
    let modelError: AiError | null = null;
    const live = request.live === true;
    const deadline = Date.now() + this.config.lowLatencyDeadlineMs;
    for (const model of this.modelOrder(live)) {
      // At most two passes per model: the second only when thinkingBudget 0 was refused.
      let thinkingOff = request.lowLatency === true && !this.refusesZeroThinking(model);
      let learnsThinking = false;
      for (;;) {
        let timeoutMs = this.config.timeoutMs;
        if (live) {
          const remaining = deadline - Date.now();
          // Too little time left for a real answer: do not send a doomed request.
          if (remaining < MIN_ATTEMPT_MS) return this.busy(capacityError);
          timeoutMs = Math.min(this.config.lowLatencyAttemptMs, remaining);
        }
        // Only a model that had its full attempt is marked: a clipped one proves nothing.
        const fullAttempt = live && timeoutMs === this.config.lowLatencyAttemptMs;
        try {
          const response = await this.generateWith(model, request, timeoutMs, thinkingOff);
          this.coolingUntil.delete(model);
          // The same request only succeeded once thinkingConfig was left out: this model refuses it.
          if (learnsThinking) this.noZeroThinkingUntil.set(model, Date.now() + ZERO_THINKING_MEMORY_MS);
          return response;
        } catch (error: unknown) {
          if (!(error instanceof AiError)) throw error;
          // A generic 400 on a request that carried thinkingConfig: try this same model once without it.
          if (thinkingOff && error instanceof GeminiRequestRefused && error.mayBeThinkingConfig) {
            // Kept so that, if no model ends on a capacity error, the refusal is what gets reported (a live call that runs out of budget is reported as busy instead).
            modelError ??= error;
            thinkingOff = false;
            learnsThinking = true;
            continue;
          }
          if (CAPACITY_ERRORS.has(error.code)) {
            capacityError = error;
            if (fullAttempt) this.coolingUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
          }
          // A retired model (404) or one that refuses this request shape (400)
          // says nothing about the next model, so keep going.
          else if (error.code === "INVALID_REQUEST") modelError ??= error;
          else throw error;
          break;
        }
      }
    }
    // Busy beats broken: a capacity error is worth retrying later.
    throw (capacityError ?? modelError) as AiError;
  }

  /** Remembered for an hour, then tried again in case the model has since accepted it. */
  private refusesZeroThinking(model: string): boolean {
    return (this.noZeroThinkingUntil.get(model) ?? 0) > Date.now();
  }

  /** Configured order; for live requests, models still cooling down go last (all cooling: unchanged). */
  private modelOrder(live: boolean): string[] {
    const models = [this.model, ...this.config.fallbackModels];
    if (!live) return models;
    const now = Date.now();
    const cooling = (model: string) => (this.coolingUntil.get(model) ?? 0) > now;
    return [...models.filter((model) => !cooling(model)), ...models.filter(cooling)];
  }

  private busy(capacityError: AiError | null): never {
    throw capacityError ?? new AiError("TIMEOUT", `Gemini did not answer within ${this.config.lowLatencyDeadlineMs}ms`);
  }

  private async generateWith(model: string, request: AiRequest, timeoutMs: number, thinkingOff: boolean): Promise<AiRawResponse> {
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
        ...(thinkingOff ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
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
      // An abort while reading the body is swallowed above: still a timeout, not malformed output.
      if (controller.signal.aborted) throw new Error("aborted");
    } catch (error: unknown) {
      if (controller.signal.aborted) throw new AiError("TIMEOUT", `Gemini did not answer within ${timeoutMs}ms`);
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

/** Below this, a live request's remaining budget is not worth another attempt. */
const MIN_ATTEMPT_MS = 750;

/** How long a model that refused thinkingBudget 0 is sent requests without it before trying again. */
const ZERO_THINKING_MEMORY_MS = 60 * 60_000;

/** How long a model that just failed on capacity is tried last for live requests. */
const MODEL_COOLDOWN_MS = 60_000;

function httpError(status: number, payload: GeminiResponse): AiError {
  const detail = `${status} ${payload.error?.status ?? ""} ${(payload.error?.message ?? "").slice(0, 200)}`.trim();
  if (status === 429) return new AiError("RATE_LIMITED", `Gemini rate limit: ${detail}`, retryDelayMs(payload));
  if (status === 401 || status === 403) return new AiError("AUTH_ERROR", `Gemini rejected the credentials: ${detail}`);
  if (status >= 500) return new AiError("PROVIDER_ERROR", `Gemini server error: ${detail}`);
  // 400/404: a bad request or an unknown model — configuration, not worth retrying.
  return new GeminiRequestRefused(`Gemini refused the request: ${detail}`, status === 400 && isGenericInvalidArgument(payload));
}

/** HTTP 400/404 from Gemini. `mayBeThinkingConfig`: a bare INVALID_ARGUMENT, which is how a model that rejects thinkingBudget 0 answers. */
class GeminiRequestRefused extends AiError {
  constructor(message: string, readonly mayBeThinkingConfig: boolean) {
    super("INVALID_REQUEST", message);
  }
}

/**
 * The 400 could be thinkingBudget 0: a bare INVALID_ARGUMENT (the real answer is only "Request contains an
 * invalid argument."), or a message that names thinking. A message that names some other field or problem is not.
 */
function isGenericInvalidArgument(payload: GeminiResponse): boolean {
  const status = payload.error?.status ?? "";
  if (status && status !== "INVALID_ARGUMENT") return false;
  const message = (payload.error?.message ?? "").trim();
  return !message || /thinking/i.test(message) || /^request contains an invalid argument\.?$/i.test(message);
}

function retryDelayMs(payload: GeminiResponse): number | null {
  const info = payload.error?.details?.find((detail) => detail["@type"]?.endsWith("RetryInfo"));
  const match = info?.retryDelay ? /^(\d+(?:\.\d+)?)s$/.exec(info.retryDelay) : null;
  return match ? Math.ceil(Number(match[1]) * 1000) : null;
}
