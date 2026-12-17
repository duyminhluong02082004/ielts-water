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
  /** model -> time until which it is tried last for live requests, after a capacity failure or a timeout. */
  private readonly coolingUntil = new Map<string, number>();
  /** The model that most recently answered a live request; live requests try it first for STICKY_TTL_MS. */
  private lastGood: { model: string; at: number } | null = null;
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
   * is overloaded or out of free quota (429/5xx/timeout) or refuses the request
   * (400/404). Each free-tier model has its own quota, so a fallback often
   * answers when the first is busy. Auth, safety and output errors are
   * returned straight away. Busy beats broken when nothing answers.
   *
   * A live request (a person is waiting) is hedged instead, see generateLive.
   */
  async generate(request: AiRequest): Promise<AiRawResponse> {
    if (request.live === true) return this.generateLive(request);
    let capacityError: AiError | null = null;
    let modelError: AiError | null = null;
    for (const model of [this.model, ...this.config.fallbackModels]) {
      try {
        return await this.attemptModel(model, request, { live: false, deadline: 0 });
      } catch (error: unknown) {
        if (!(error instanceof AiError)) throw error;
        if (CAPACITY_ERRORS.has(error.code)) capacityError = error;
        // A retired model (404) or one that refuses this request shape (400) says nothing about the next model.
        else if (error.code === "INVALID_REQUEST") modelError ??= error;
        else throw error;
      }
    }
    throw (capacityError ?? modelError) as AiError;
  }

  /**
   * Live requests race the models. The first one in order (the last model that answered, unless it is
   * cooling, then the configured order, cooling models last) starts at once; every `liveStaggerMs` without an
   * answer the next one starts as well (at most MAX_IN_FLIGHT at a time), and a model that fails frees its slot
   * so the next starts immediately. The first answer wins and aborts the rest. Each attempt is capped by
   * lowLatencyAttemptMs and the whole call by lowLatencyDeadlineMs.
   */
  private generateLive(request: AiRequest): Promise<AiRawResponse> {
    const queue = this.liveOrder();
    const deadline = Date.now() + this.config.lowLatencyDeadlineMs;
    const staggerMs = this.config.liveStaggerMs ?? LIVE_STAGGER_MS;
    const controllers = new Set<AbortController>();
    return new Promise<AiRawResponse>((resolve, reject) => {
      let settled = false;
      let inFlight = 0;
      let capacityError: AiError | null = null;
      let modelError: AiError | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const settle = (finish: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        for (const controller of controllers) controller.abort();
        finish();
      };

      const startNext = () => {
        if (settled) return;
        clearTimeout(timer);
        const outOfTime = deadline - Date.now() < MIN_ATTEMPT_MS;
        while (queue.length > 0 && inFlight < MAX_IN_FLIGHT && !outOfTime) {
          const model = queue.shift() as string;
          const controller = new AbortController();
          controllers.add(controller);
          inFlight += 1;
          this.attemptModel(model, request, { live: true, deadline, signal: controller.signal }).then(
            (response) => {
              if (!settled) this.lastGood = { model, at: Date.now() }; // only the winner becomes sticky
              settle(() => resolve(response));
            },
            (error: unknown) => {
              controllers.delete(controller);
              inFlight -= 1;
              if (settled) return;
              if (!(error instanceof AiError)) return settle(() => reject(error));
              if (error === OUT_OF_BUDGET) {
                // not sent: nothing to record
              } else if (CAPACITY_ERRORS.has(error.code)) capacityError = error;
              else if (error.code === "INVALID_REQUEST") modelError ??= error;
              else return settle(() => reject(error));
              startNext(); // the freed slot starts the next model right away
            },
          );
          break; // one start per call: the next waits for the stagger or a freed slot
        }
        if (settled) return;
        if (inFlight === 0 && (queue.length === 0 || outOfTime)) {
          // Out of models: the last error. Out of time: busy, never "broken".
          const error = outOfTime && queue.length > 0 ? (capacityError ?? this.busyError()) : (capacityError ?? modelError ?? this.busyError());
          return settle(() => reject(error));
        }
        if (queue.length > 0 && !outOfTime) timer = setTimeout(startNext, staggerMs);
      };
      startNext();
    });
  }

  /** One model, with the thinkingConfig retry; the live budget and abort signal apply only to live calls. */
  private async attemptModel(model: string, request: AiRequest, opts: { live: boolean; deadline: number; signal?: AbortSignal }): Promise<AiRawResponse> {
    // At most two passes: the second only when thinkingBudget 0 was refused.
    let thinkingOff = request.lowLatency === true && !this.refusesZeroThinking(model);
    let learnsThinking = false;
    for (;;) {
      let timeoutMs = this.config.timeoutMs;
      if (opts.live) {
        const remaining = opts.deadline - Date.now();
        // Too little time left for a real answer: do not send a doomed request.
        if (remaining < MIN_ATTEMPT_MS) throw OUT_OF_BUDGET;
        timeoutMs = Math.min(this.config.lowLatencyAttemptMs, remaining);
      }
      try {
        const response = await this.generateWith(model, request, timeoutMs, thinkingOff, opts.signal);
        this.coolingUntil.delete(model);
        // The same request only succeeded once thinkingConfig was left out: this model refuses it.
        if (learnsThinking) this.noZeroThinkingUntil.set(model, Date.now() + ZERO_THINKING_MEMORY_MS);
        return response;
      } catch (error: unknown) {
        // A generic 400 on a request that carried thinkingConfig: try this same model once without it.
        if (error instanceof GeminiRequestRefused && thinkingOff && error.mayBeThinkingConfig && !opts.signal?.aborted) {
          thinkingOff = false;
          learnsThinking = true;
          continue;
        }
        // Cooling is for live calls, and never for an attempt we aborted ourselves because another model won.
        if (opts.live && !opts.signal?.aborted && error instanceof AiError && CAPACITY_ERRORS.has(error.code)) {
          // A timeout (even one clipped by the deadline) is a model that is hung: skip it for minutes. 429/5xx: a minute.
          this.coolingUntil.set(model, Date.now() + (error.code === "TIMEOUT" ? TIMEOUT_COOLDOWN_MS : MODEL_COOLDOWN_MS));
        }
        throw error;
      }
    }
  }

  /** Remembered for an hour, then tried again in case the model has since accepted it. */
  private refusesZeroThinking(model: string): boolean {
    return (this.noZeroThinkingUntil.get(model) ?? 0) > Date.now();
  }

  /** Live order: last good model first (if recent and not cooling), then configured order; cooling models go last. */
  private liveOrder(): string[] {
    const models = [this.model, ...this.config.fallbackModels];
    const now = Date.now();
    const cooling = (model: string) => (this.coolingUntil.get(model) ?? 0) > now;
    const good = this.lastGood;
    const sticky = good && now - good.at < STICKY_TTL_MS && models.includes(good.model) && !cooling(good.model) ? good.model : null;
    const rest = models.filter((model) => model !== sticky);
    return [...(sticky ? [sticky] : []), ...rest.filter((model) => !cooling(model)), ...rest.filter(cooling)];
  }

  private busyError(): AiError {
    return new AiError("TIMEOUT", `Gemini did not answer within ${this.config.lowLatencyDeadlineMs}ms`);
  }

  private async generateWith(model: string, request: AiRequest, timeoutMs: number, thinkingOff: boolean, outer?: AbortSignal): Promise<AiRawResponse> {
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
    // The caller (a live race that was won elsewhere) can cancel this attempt too.
    const onOuterAbort = () => controller.abort();
    if (outer?.aborted) controller.abort();
    else outer?.addEventListener("abort", onOuterAbort, { once: true });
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
      outer?.removeEventListener("abort", onOuterAbort);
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

/** How long a model that answered 429/5xx is tried last for live requests. */
const MODEL_COOLDOWN_MS = 60_000;

/** How long a model that timed out on a live attempt is tried last (hung models stay hung for a while). */
const TIMEOUT_COOLDOWN_MS = 5 * 60_000;

/** How long the last model that answered a live request stays first in line. */
const STICKY_TTL_MS = 15 * 60_000;

/** Live hedging: the next model starts after this long without an answer (overridable via config), at most this many at once. */
const LIVE_STAGGER_MS = 2_500;
const MAX_IN_FLIGHT = 3;

/** Internal: a live attempt that was not sent because the deadline is too close. */
const OUT_OF_BUDGET = new AiError("TIMEOUT", "live budget exhausted");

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
