import { z } from "zod";

const DEFAULT_NODE_ENV = "development";
const DEFAULT_PORT = "3001";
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

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: PortSchema,
  DATABASE_URL: DatabaseUrlSchema,
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Wired into ConfigModule.forRoot({ validate }). Throwing here fails Nest's
 * bootstrap immediately and clearly, rather than letting a malformed value
 * fall back to a default silently.
 */
export function validateEnv(rawEnv: Record<string, unknown>): Env {
  const candidate = {
    NODE_ENV: rawEnv.NODE_ENV ?? DEFAULT_NODE_ENV,
    PORT: rawEnv.PORT ?? DEFAULT_PORT,
    DATABASE_URL: rawEnv.DATABASE_URL,
  };

  const result = EnvSchema.safeParse(candidate);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration — ${issues}`);
  }

  return result.data;
}
