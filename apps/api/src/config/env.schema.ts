import { z } from "zod";

const DEFAULT_NODE_ENV = "development";
const DEFAULT_PORT = "3001";
// RD-22B: the one browser origin allowed to call this API cross-origin
// (apps/web's own dev server port — see apps/web/README.md). A general,
// app-wide CORS seam, not a Quick Translate-specific one — any future
// browser-facing endpoint reuses the same allowlisted origin rather than
// each module enabling CORS itself. Explicit allowlist, never "*": once
// credentials/sessions exist this must stay a real origin check.
const DEFAULT_WEB_APP_ORIGIN = "http://localhost:3000";
const DATABASE_URL_PROTOCOLS = new Set(["postgresql:", "postgres:"]);

// Digits only — rejects empty string, whitespace, signs, decimals, and
// hex/exponent notation, all of which `Number()`/`z.coerce.number()` would
// otherwise silently accept (e.g. Number("") === 0, Number(" ") === 0).
const PortSchema = z
  .string()
  .regex(/^\d+$/, "PORT must be a positive integer")
  .transform((value) => Number(value))
  .pipe(z.number().int().min(1).max(65535));

// Required, no default — a missing or malformed DATABASE_URL must fail
// startup, not silently fall back to something misleading. `new URL()`
// rejects anything syntactically invalid; the protocol check on top of it
// rejects a syntactically-valid URL of the wrong scheme (e.g. mysql://).
const DatabaseUrlSchema = z.string().refine(
  (value) => {
    try {
      return DATABASE_URL_PROTOCOLS.has(new URL(value).protocol);
    } catch {
      return false;
    }
  },
  { message: "DATABASE_URL must be a syntactically valid postgresql:// or postgres:// URL" },
);

// PLAT-03 — extra browser origins allowed to call the API (CORS and the
// CSRF origin guard), comma-separated, e.g. a temporary public demo link.
// WEB_APP_ORIGIN stays the one canonical origin (it is also what email links
// point to); these are only additionally accepted.
const ExtraOriginsSchema = z
  .string()
  .transform((value) => value.split(",").map((origin) => origin.trim().replace(/\/+$/, "")).filter(Boolean))
  .pipe(z.array(z.string().url()));

// How many reverse proxies to trust for the client address (Express
// `trust proxy`). Unset: 1 in production (Railway's edge), none otherwise.
const TrustProxyHopsSchema = z
  .string()
  .regex(/^\d$/, "TRUST_PROXY_HOPS must be a single digit")
  .transform(Number);

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: PortSchema,
  DATABASE_URL: DatabaseUrlSchema,
  WEB_APP_ORIGIN: z.string().url(),
  EXTRA_WEB_ORIGINS: ExtraOriginsSchema,
  TRUST_PROXY_HOPS: TrustProxyHopsSchema.optional(),
});

/** Every browser origin allowed to call the API: the canonical one plus any extras. */
export function allowedWebOrigins(env: Pick<Env, "WEB_APP_ORIGIN" | "EXTRA_WEB_ORIGINS">): string[] {
  return [env.WEB_APP_ORIGIN.replace(/\/+$/, ""), ...env.EXTRA_WEB_ORIGINS];
}

export type Env = z.infer<typeof EnvSchema>;

/**
 * Wired into ConfigModule.forRoot({ validate }). Throwing here fails Nest's
 * bootstrap immediately and clearly, rather than letting a malformed value
 * fall back to a default silently.
 *
 * Returns the validated values on top of every other variable it was given.
 * ConfigModule copies exactly what `validate` returns into process.env, so
 * returning only the four keys above silently dropped every other .env entry
 * — the optional integrations that validate their own variables
 * (quick-translate.env.ts, storage.env.ts) then never saw them in local
 * development. @nestjs/config's own validationSchema path merges undeclared
 * variables back for the same reason.
 */
export function validateEnv(rawEnv: Record<string, unknown>): Env {
  const candidate = {
    NODE_ENV: rawEnv.NODE_ENV ?? DEFAULT_NODE_ENV,
    PORT: rawEnv.PORT ?? DEFAULT_PORT,
    DATABASE_URL: rawEnv.DATABASE_URL,
    WEB_APP_ORIGIN: rawEnv.WEB_APP_ORIGIN || DEFAULT_WEB_APP_ORIGIN,
    EXTRA_WEB_ORIGINS: typeof rawEnv.EXTRA_WEB_ORIGINS === "string" ? rawEnv.EXTRA_WEB_ORIGINS : "",
    TRUST_PROXY_HOPS: typeof rawEnv.TRUST_PROXY_HOPS === "string" && rawEnv.TRUST_PROXY_HOPS.trim() ? rawEnv.TRUST_PROXY_HOPS.trim() : undefined,
  };

  const result = EnvSchema.safeParse(candidate);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration — ${issues}`);
  }

  return { ...rawEnv, ...result.data };
}
