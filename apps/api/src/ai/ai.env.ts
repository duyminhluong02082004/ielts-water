import { z } from "zod";

// Optional integration, validated locally like pronunciation.env.ts: an unset
// AI_PROVIDER means every AI feature reports "not available" and nothing else
// changes — never a made-up explanation or score. A provider that IS named but
// misconfigured fails startup loudly, naming the variable, never its value.

const PROVIDERS = ["gemini"] as const;

const positiveInt = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d+$/, "must be a positive integer")
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

const GeminiEnvSchema = z.object({
  GEMINI_API_KEY: z.string({ error: "is required when AI_PROVIDER=gemini" }).trim().min(1),
  // Configurable so a model rename on Google's side is an env change, not a deploy.
  AI_MODEL: z.string().trim().min(1).default("gemini-3.8-flash"),
  // Tried in order when the main model is overloaded or out of free quota.
  // Each free-tier model has its own daily quota (about 20 requests), so a
  // longer list is more free capacity.
  AI_FALLBACK_MODELS: z
    .string()
    .default("gemini-3.7-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite")
    .transform((value) => value.split(",").map((model) => model.trim()).filter(Boolean)),
  AI_TIMEOUT_MS: positiveInt(5_000, 120_000).default(60_000),
  // A learner is waiting on live calls (tutor chat, examiner): each model
  // gets a short attempt and the whole fallback chain a total budget, so the
  // answer or a clean "busy" comes back before the web proxy gives up (~30 s).
  AI_LOW_LATENCY_ATTEMPT_MS: positiveInt(1_000, 60_000).default(8_000),
  AI_LOW_LATENCY_DEADLINE_MS: positiveInt(2_000, 120_000).default(20_000),
  // Live calls hedge: the next model also starts after this long without an answer.
  AI_LIVE_STAGGER_MS: positiveInt(100, 30_000).default(2_500),
  // Gemini's free tier is rate-limited per minute; calls are spaced to stay under it.
  AI_REQUESTS_PER_MINUTE: positiveInt(1, 1_000).default(5),
  GEMINI_API_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com"),
});

export type GeminiConfig = {
  apiKey: string;
  model: string;
  fallbackModels: string[];
  timeoutMs: number;
  lowLatencyAttemptMs: number;
  lowLatencyDeadlineMs: number;
  liveStaggerMs?: number;
  requestsPerMinute: number;
  baseUrl: string;
};

export type AiAvailability = { configured: true; provider: "gemini"; gemini: GeminiConfig } | { configured: false };

export function validateAiEnv(rawEnv: Record<string, unknown>): AiAvailability {
  const provider = typeof rawEnv.AI_PROVIDER === "string" ? rawEnv.AI_PROVIDER.trim() : "";
  if (!provider) return { configured: false };

  if (!(PROVIDERS as readonly string[]).includes(provider)) {
    throw new Error(`Invalid AI configuration — AI_PROVIDER must be one of: ${PROVIDERS.join(", ")}`);
  }

  const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);
  const result = GeminiEnvSchema.safeParse({
    GEMINI_API_KEY: blank(rawEnv.GEMINI_API_KEY),
    AI_MODEL: blank(rawEnv.AI_MODEL),
    AI_FALLBACK_MODELS: typeof rawEnv.AI_FALLBACK_MODELS === "string" ? rawEnv.AI_FALLBACK_MODELS : undefined,
    AI_TIMEOUT_MS: blank(rawEnv.AI_TIMEOUT_MS),
    AI_LOW_LATENCY_ATTEMPT_MS: blank(rawEnv.AI_LOW_LATENCY_ATTEMPT_MS),
    AI_LOW_LATENCY_DEADLINE_MS: blank(rawEnv.AI_LOW_LATENCY_DEADLINE_MS),
    AI_LIVE_STAGGER_MS: blank(rawEnv.AI_LIVE_STAGGER_MS),
    AI_REQUESTS_PER_MINUTE: blank(rawEnv.AI_REQUESTS_PER_MINUTE),
    GEMINI_API_BASE_URL: blank(rawEnv.GEMINI_API_BASE_URL),
  });
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid AI configuration — ${issues}`);
  }

  return {
    configured: true,
    provider: "gemini",
    gemini: {
      apiKey: result.data.GEMINI_API_KEY,
      model: result.data.AI_MODEL,
      fallbackModels: result.data.AI_FALLBACK_MODELS.filter((model) => model !== result.data.AI_MODEL),
      timeoutMs: result.data.AI_TIMEOUT_MS,
      lowLatencyAttemptMs: result.data.AI_LOW_LATENCY_ATTEMPT_MS,
      lowLatencyDeadlineMs: result.data.AI_LOW_LATENCY_DEADLINE_MS,
      liveStaggerMs: result.data.AI_LIVE_STAGGER_MS,
      requestsPerMinute: result.data.AI_REQUESTS_PER_MINUTE,
      baseUrl: result.data.GEMINI_API_BASE_URL.replace(/\/+$/, ""),
    },
  };
}
