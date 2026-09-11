import { z } from "zod";

const DEFAULT_NODE_ENV = "development";
const DEFAULT_PORT = "3001";

// Digits only — rejects empty string, whitespace, signs, decimals, and
// hex/exponent notation, all of which `Number()`/`z.coerce.number()` would
// otherwise silently accept (e.g. Number("") === 0, Number(" ") === 0).
const PortSchema = z
  .string()
  .regex(/^\d+$/, "PORT must be a positive integer")
  .transform((value) => Number(value))
  .pipe(z.number().int().min(1).max(65535));

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: PortSchema,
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
