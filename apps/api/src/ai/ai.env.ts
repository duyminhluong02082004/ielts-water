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
  AI_MODEL: z.string().trim().min(1).default("gemini-2.5-flash"),
  AI_TIMEOUT_MS: positiveInt(5_000, 120_000).default(60_000),
  // Gemini's free tier is rate-limited per minute; calls are spaced to stay under it.
  AI_REQUESTS_PER_MINUTE: positiveInt(1, 1_000).default(8),
  GEMINI_API_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com"),
});

export type GeminiConfig = {
  apiKey: string;
  model: string;
  timeoutMs: number;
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
    AI_TIMEOUT_MS: blank(rawEnv.AI_TIMEOUT_MS),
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
      timeoutMs: result.data.AI_TIMEOUT_MS,
      requestsPerMinute: result.data.AI_REQUESTS_PER_MINUTE,
      baseUrl: result.data.GEMINI_API_BASE_URL.replace(/\/+$/, ""),
    },
  };
}
