import { z } from "zod";

// RD-22A: deliberately NOT added to the shared src/config/env.schema.ts /
// AppModule-wide ConfigModule.forRoot({ validate }). That file validates
// what every module in the app needs to boot (NODE_ENV/PORT/DATABASE_URL);
// the DeepL credential is needed by exactly one module. Keeping its
// validation local here means this module stays a genuinely isolated
// capability — no shared bootstrap/config file changes, nothing for any
// other in-flight backend task to collide with.
//
// RD-22A-hardening: DEEPL_API_KEY is an optional external integration
// credential, not a boot requirement — Quick Translate must degrade to
// "unavailable" rather than take the whole API down when it is absent
// (see quick-translate.service.ts's guard). DEEPL_TIMEOUT_MS and
// DEEPL_API_BASE_URL, when present, are still validated strictly and
// still fail startup loudly if malformed — only the credential itself
// is optional.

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
  // Optional: an absent or empty credential means the feature is not
  // configured, not a boot failure — see validateQuickTranslateEnv below.
  DEEPL_API_KEY: z.string().trim().min(1, "DEEPL_API_KEY must not be empty").optional(),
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
 * Discriminated union describing whether the Quick Translate provider
 * integration is usable. `configured: false` is a normal, expected state
 * (no credential supplied) — callers must handle it without throwing.
 */
export type QuickTranslateAvailability =
  | { configured: true; config: QuickTranslateConfig }
  | { configured: false };

/**
 * Wired into a Nest factory provider (see quick-translate.module.ts), so
 * it runs at module construction time. It only throws for genuinely
 * malformed *present* values (DEEPL_TIMEOUT_MS, DEEPL_API_BASE_URL) —
 * the same "fail loudly at boot" guarantee env.schema.ts's validateEnv
 * gives DATABASE_URL. A missing/empty DEEPL_API_KEY is not an error: it
 * resolves to `{ configured: false }` so the rest of the API can boot
 * and Quick Translate itself reports a controlled "unavailable" state.
 */
export function validateQuickTranslateEnv(
  rawEnv: Record<string, unknown>,
): QuickTranslateAvailability {
  // Whitespace-only counts as "absent" here (not a validation error): the
  // schema's own .trim().min(1) only guards against a key that is present
  // but genuinely empty once normalized — see the "not configured" tests.
  const rawApiKey =
    typeof rawEnv.DEEPL_API_KEY === "string" ? rawEnv.DEEPL_API_KEY.trim() : rawEnv.DEEPL_API_KEY;

  const candidate = {
    DEEPL_API_KEY: rawApiKey || undefined,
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

  if (!DEEPL_API_KEY) {
    return { configured: false };
  }

  const derivedBaseUrl = DEEPL_API_KEY.endsWith(FREE_TIER_KEY_SUFFIX)
    ? DEEPL_FREE_BASE_URL
    : DEEPL_PRO_BASE_URL;

  return {
    configured: true,
    config: {
      apiKey: DEEPL_API_KEY,
      baseUrl: DEEPL_API_BASE_URL ?? derivedBaseUrl,
      timeoutMs: DEEPL_TIMEOUT_MS,
    },
  };
}
