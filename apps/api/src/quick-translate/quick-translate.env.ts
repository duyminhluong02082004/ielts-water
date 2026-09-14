import { z } from "zod";

// RD-22A: deliberately NOT added to the shared src/config/env.schema.ts /
// AppModule-wide ConfigModule.forRoot({ validate }). That file validates
// what every module in the app needs to boot (NODE_ENV/PORT/DATABASE_URL);
// the DeepL credential is needed by exactly one module. Keeping its
// validation local here means this module stays a genuinely isolated
// capability — no shared bootstrap/config file changes, nothing for any
// other in-flight backend task to collide with — while still failing
// fast and clearly at boot if misconfigured, the same philosophy
// env.schema.ts already applies to DATABASE_URL.

const DEFAULT_DEEPL_TIMEOUT_MS = "8000";

// DeepL's own convention: a free-tier API key always ends in ":fx" and
// must be called against the api-free host; a Pro key uses the standard
// host. Replicated here (not invented) because it is how every official
// DeepL client library already behaves — this is provider-correct
// behavior fully contained in this module, not a "generic platform"
// decision.
const FREE_TIER_KEY_SUFFIX = ":fx";
const DEEPL_FREE_BASE_URL = "https://api-free.deepl.com";
const DEEPL_PRO_BASE_URL = "https://api.deepl.com";

const TimeoutMsSchema = z
  .string()
  .regex(/^\d+$/, "DEEPL_TIMEOUT_MS must be a positive integer")
  .transform((value) => Number(value))
  .pipe(z.number().int().min(1000).max(30000));

export const QuickTranslateEnvSchema = z.object({
  // Required, no default — mirrors DATABASE_URL's own doc comment: a
  // missing or empty credential must fail startup, not silently disable
  // the feature or fall back to something misleading.
  DEEPL_API_KEY: z.string().trim().min(1, "DEEPL_API_KEY must not be empty"),
  // Optional override, primarily for pointing this module at a local
  // mock server in tests — see test/quick-translate.e2e-spec.ts. When
  // absent, the base URL is derived from the key's own free/pro suffix,
  // exactly like DeepL's official SDKs.
  DEEPL_API_BASE_URL: z.string().url().optional(),
  DEEPL_TIMEOUT_MS: TimeoutMsSchema,
});

export type QuickTranslateEnv = z.infer<typeof QuickTranslateEnvSchema>;

export type QuickTranslateConfig = {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
};

/**
 * Wired into a Nest factory provider (see quick-translate.module.ts), so
 * it runs — and can throw — at module construction time, the same "fail
 * loudly at boot" guarantee env.schema.ts's validateEnv gives
 * DATABASE_URL, without living in that shared file.
 */
export function validateQuickTranslateEnv(
  rawEnv: Record<string, unknown>,
): QuickTranslateConfig {
  const candidate = {
    DEEPL_API_KEY: rawEnv.DEEPL_API_KEY,
    DEEPL_API_BASE_URL: rawEnv.DEEPL_API_BASE_URL || undefined,
    DEEPL_TIMEOUT_MS: rawEnv.DEEPL_TIMEOUT_MS ?? DEFAULT_DEEPL_TIMEOUT_MS,
  };

  const result = QuickTranslateEnvSchema.safeParse(candidate);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid Quick Translate environment configuration — ${issues}`);
  }

  const { DEEPL_API_KEY, DEEPL_API_BASE_URL, DEEPL_TIMEOUT_MS } = result.data;

  const derivedBaseUrl = DEEPL_API_KEY.endsWith(FREE_TIER_KEY_SUFFIX)
    ? DEEPL_FREE_BASE_URL
    : DEEPL_PRO_BASE_URL;

  return {
    apiKey: DEEPL_API_KEY,
    baseUrl: DEEPL_API_BASE_URL ?? derivedBaseUrl,
    timeoutMs: DEEPL_TIMEOUT_MS,
  };
}
