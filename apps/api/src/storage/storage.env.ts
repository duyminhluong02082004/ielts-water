import { z } from "zod";

// Object storage is an optional integration, validated locally like Quick
// Translate's DeepL key (quick-translate.env.ts) rather than in the shared
// env.schema.ts: only the modules that store files need it, and a missing
// configuration must switch those features off, not stop the API booting.
//
// STORAGE_DRIVER picks the implementation. "s3" is any S3-compatible service
// — MinIO in development, Cloudflare R2 in production — and moving between
// them is a change of S3_* values only. Unset means "no storage": every
// storage call answers 503 STORAGE_NOT_CONFIGURED.

const STORAGE_DRIVERS = ["s3"] as const;

const BooleanFlagSchema = z
  .enum(["true", "false"], { message: "must be true or false" })
  .transform((value) => value === "true");

// Blank values are turned into undefined before parsing, so "required" is the
// message a missing variable gets, whichever check trips first.
const required = (name: string) => z.string({ error: "is required when STORAGE_DRIVER is set" }).trim().min(1, `${name} is required`);

const S3EnvSchema = z.object({
  S3_ENDPOINT: required("S3_ENDPOINT").pipe(z.url("must be a URL")),
  S3_REGION: required("S3_REGION"),
  S3_BUCKET: required("S3_BUCKET"),
  S3_ACCESS_KEY_ID: required("S3_ACCESS_KEY_ID"),
  S3_SECRET_ACCESS_KEY: required("S3_SECRET_ACCESS_KEY"),
  S3_FORCE_PATH_STYLE: BooleanFlagSchema.default(true),
});

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

export type StorageAvailability =
  | { configured: true; driver: "s3"; config: S3StorageConfig }
  | { configured: false };

/**
 * An unset STORAGE_DRIVER is a normal state ({ configured: false }). A driver
 * that IS set but has missing or malformed settings fails startup loudly —
 * the same rule env.schema.ts applies to DATABASE_URL — because silently
 * running without storage after someone meant to configure it would only
 * surface later as every learner's recording failing to save.
 */
export function validateStorageEnv(rawEnv: Record<string, unknown>): StorageAvailability {
  const driver = typeof rawEnv.STORAGE_DRIVER === "string" ? rawEnv.STORAGE_DRIVER.trim() : "";
  if (!driver) return { configured: false };

  if (!(STORAGE_DRIVERS as readonly string[]).includes(driver)) {
    throw new Error(
      `Invalid storage configuration — STORAGE_DRIVER must be one of: ${STORAGE_DRIVERS.join(", ")}`,
    );
  }

  const blankToUndefined = (value: unknown) =>
    typeof value === "string" && value.trim() === "" ? undefined : value;

  const result = S3EnvSchema.safeParse({
    S3_ENDPOINT: blankToUndefined(rawEnv.S3_ENDPOINT),
    S3_REGION: blankToUndefined(rawEnv.S3_REGION),
    S3_BUCKET: blankToUndefined(rawEnv.S3_BUCKET),
    S3_ACCESS_KEY_ID: blankToUndefined(rawEnv.S3_ACCESS_KEY_ID),
    S3_SECRET_ACCESS_KEY: blankToUndefined(rawEnv.S3_SECRET_ACCESS_KEY),
    S3_FORCE_PATH_STYLE: blankToUndefined(rawEnv.S3_FORCE_PATH_STYLE),
  });

  if (!result.success) {
    // Names the variable and the rule, never the value — a secret must not
    // end up in a boot log.
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid storage configuration — ${issues}`);
  }

  const env = result.data;
  return {
    configured: true,
    driver: "s3",
    config: {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    },
  };
}
