import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../auth/password";

/**
 * SEED-01 — the refusals that keep `npm run seed:showcase` away from anything but a local demo
 * database. Kept apart from seed-showcase.ts (which runs on import) so they can be tested without a database.
 *
 * The seed only ever ADDS rows, but it still writes to a database real people use, so the target is pinned:
 * not production, a local host, and exactly one of two database names. There is no flag that relaxes this.
 */

export const SHOWCASE_DATABASE_NAMES = ["ielts_water_shared", "ielts_water_demo"] as const;

// Must name SHOWCASE_DATABASE_NAMES literally; the tests pin the two together.
const URL_SHAPE = /^postgres(?:ql)?:\/\/(?:[^/?#@\s]*@)?(?:localhost|127\.0\.0\.1)(?::\d{1,5})?\/(?:ielts_water_shared|ielts_water_demo)$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export class ShowcaseGuardError extends Error {}

export type ShowcaseTarget = { databaseUrl: string; databaseName: string; host: string; password: string };

export function resolveShowcaseTarget(env: Record<string, string | undefined>): ShowcaseTarget {
  if (env.NODE_ENV === "production") {
    throw new ShowcaseGuardError("Refusing to run: NODE_ENV=production. The showcase seed never runs in production.");
  }

  const databaseUrl = env.SHOWCASE_DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    throw new ShowcaseGuardError("SHOWCASE_DATABASE_URL is not set. It is required (there is no default): e.g. in PowerShell $env:SHOWCASE_DATABASE_URL = 'postgresql://user:password@localhost:15432/ielts_water_shared'.");
  }
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new ShowcaseGuardError("Refusing to run: SHOWCASE_DATABASE_URL is not a valid URL.");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new ShowcaseGuardError("Refusing to run: SHOWCASE_DATABASE_URL must be a postgresql:// URL.");
  }
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new ShowcaseGuardError(`Refusing to run: the database host must be localhost or 127.0.0.1, not "${url.hostname}".`);
  }
  // The raw string must have exactly this shape (see demo-guards.ts): nothing is decoded or normalised first, so a
  // query string (pg honours ?host= and ?port=), a fragment, percent-encoding, "/../", a trailing slash or an
  // upper-case host never get through.
  if (!URL_SHAPE.test(databaseUrl)) {
    throw new ShowcaseGuardError(`Refusing to run: SHOWCASE_DATABASE_URL must look like postgresql://user:password@localhost:15432/${SHOWCASE_DATABASE_NAMES[0]}, and the path must be exactly ${SHOWCASE_DATABASE_NAMES.join(" or ")}: no query string, fragment, encoding, trailing slash or extra path. Special characters in the password must be percent-encoded (@ as %40, : as %3A).`);
  }

  const password = env.DEMO_PASSWORD ?? "";
  if (!password) {
    throw new ShowcaseGuardError(`DEMO_PASSWORD is not set. Choose a password of at least ${PASSWORD_MIN_LENGTH} characters for the demo accounts, e.g. in PowerShell: $env:DEMO_PASSWORD = '<your password>' (single quotes, so $ is not expanded).`);
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new ShowcaseGuardError(`DEMO_PASSWORD must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters long (the app's password rule).`);
  }

  return { databaseUrl, databaseName: url.pathname.slice(1), host: url.host, password };
}
