import { z } from "zod";

// Optional integration, validated locally like storage.env.ts: an unset
// PRONUNCIATION_PROVIDER means Speaking works exactly as before and simply has
// no pronunciation feedback — never a made-up score. A provider that IS named
// but misconfigured fails startup loudly.

const PROVIDERS = ["azure"] as const;

const AzureEnvSchema = z.object({
  AZURE_SPEECH_KEY: z.string({ error: "is required when PRONUNCIATION_PROVIDER=azure" }).trim().min(1),
  AZURE_SPEECH_REGION: z.string({ error: "is required when PRONUNCIATION_PROVIDER=azure" }).trim().min(1),
  // en-US has the fullest pronunciation-assessment support, including IPA
  // phonemes; configurable in case another English locale is preferred.
  AZURE_SPEECH_LANGUAGE: z.string().trim().min(2).default("en-US"),
});

export type AzureSpeechConfig = { key: string; region: string; language: string };

export type PronunciationAvailability =
  | { configured: true; provider: "azure"; azure: AzureSpeechConfig }
  | { configured: false };

export function validatePronunciationEnv(rawEnv: Record<string, unknown>): PronunciationAvailability {
  const provider = typeof rawEnv.PRONUNCIATION_PROVIDER === "string" ? rawEnv.PRONUNCIATION_PROVIDER.trim() : "";
  if (!provider) return { configured: false };

  if (!(PROVIDERS as readonly string[]).includes(provider)) {
    throw new Error(`Invalid pronunciation configuration — PRONUNCIATION_PROVIDER must be one of: ${PROVIDERS.join(", ")}`);
  }

  const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);
  const result = AzureEnvSchema.safeParse({
    AZURE_SPEECH_KEY: blank(rawEnv.AZURE_SPEECH_KEY),
    AZURE_SPEECH_REGION: blank(rawEnv.AZURE_SPEECH_REGION),
    AZURE_SPEECH_LANGUAGE: blank(rawEnv.AZURE_SPEECH_LANGUAGE),
  });
  if (!result.success) {
    // Names the variable, never its value.
    const issues = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid pronunciation configuration — ${issues}`);
  }

  return {
    configured: true,
    provider: "azure",
    azure: {
      key: result.data.AZURE_SPEECH_KEY,
      region: result.data.AZURE_SPEECH_REGION,
      language: result.data.AZURE_SPEECH_LANGUAGE,
    },
  };
}
