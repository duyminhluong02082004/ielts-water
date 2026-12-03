import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../auth/password";

/**
 * QA-06 — the refusals that keep `npm run demo:setup` away from anything but
 * the local demo database. Kept apart from demo-setup.ts (which runs on
 * import) so they can be tested without a database.
 *
 * The setup deletes every user in the database it targets before seeding, so
 * the target is pinned three ways: not production, a local host, and exactly
 * this database name. There is no flag that relaxes any of them.
 */

export const DEMO_DATABASE_NAME = "ielts_water_demo";

// The same non-secret development values as .env.example (user, password),
// pointed at the demo-postgres container's published port and the demo database.
export const DEFAULT_DEMO_DATABASE_URL = `postgresql://ielts_water:ielts_water_dev@localhost:15432/${DEMO_DATABASE_NAME}`;

// Must name DEMO_DATABASE_NAME literally; the tests pin the two together.
const DEMO_URL_SHAPE = /^postgres(?:ql)?:\/\/(?:[^/?#@\s]*@)?(?:localhost|127\.0\.0\.1)(?::\d{1,5})?\/ielts_water_demo$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export class DemoGuardError extends Error {}

export type DemoTarget = { databaseUrl: string; password: string };

export function resolveDemoTarget(env: Record<string, string | undefined>, options: { requirePassword?: boolean } = {}): DemoTarget {
  if (env.NODE_ENV === "production") {
    throw new DemoGuardError("Refusing to run: NODE_ENV=production. The demo setup deletes users and never runs in production.");
  }

  const databaseUrl = env.DEMO_DATABASE_URL?.trim() || DEFAULT_DEMO_DATABASE_URL;
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new DemoGuardError("Refusing to run: DEMO_DATABASE_URL is not a valid URL.");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new DemoGuardError("Refusing to run: DEMO_DATABASE_URL must be a postgresql:// URL.");
  }
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new DemoGuardError(`Refusing to run: the database host must be localhost or 127.0.0.1, not "${url.hostname}".`);
  }
  // The raw string must have exactly this shape: scheme, optional user:password, a local host, optional port, and
  // the literal path /${DEMO_DATABASE_NAME}. Nothing is decoded or normalised first, so a query string (pg honours
  // ?host= and ?port=), a fragment, percent-encoding, "/../", a trailing slash or an upper-case host never get through.
  if (!DEMO_URL_SHAPE.test(databaseUrl)) {
    throw new DemoGuardError(`Refusing to run: DEMO_DATABASE_URL must look like postgresql://user:password@localhost:15432/${DEMO_DATABASE_NAME}, and the path must be exactly that name: no query string, fragment, encoding, trailing slash or extra path. Special characters in the password must be percent-encoded (@ as %40, : as %3A).`);
  }

  if (options.requirePassword === false) return { databaseUrl, password: "" };

  const password = env.DEMO_PASSWORD ?? "";
  if (!password) {
    throw new DemoGuardError(`DEMO_PASSWORD is not set. Choose a password of at least ${PASSWORD_MIN_LENGTH} characters for the demo accounts, e.g. in PowerShell: $env:DEMO_PASSWORD = '<your password>' (single quotes, so $ is not expanded).`);
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new DemoGuardError(`DEMO_PASSWORD must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters long (the app's password rule).`);
  }

  return { databaseUrl, password };
}

/**
 * The environment the demo runs under, applied on top of apps/api/.env (a key already present in the
 * process environment wins over the file, so an empty value here switches a setting off).
 * - No SMTP: emails (verification and reset codes) go to the console, never to a real inbox.
 * - Email verification optional, because without SMTP nobody could receive a code.
 * - The mock identity provider: the simulated, clearly labelled page.
 * - PAYMENT_PROVIDER is left as configured (payos or none; PAY-06 removed the payment mock): paid bookings
 *   need payOS and a public URL, see docs/demo/README.md.
 */
export function applyDemoEnv(env: Record<string, string | undefined>, target: DemoTarget): void {
  env.DATABASE_URL = target.databaseUrl;
  for (const key of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"]) env[key] = "";
  env.AUTH_EMAIL_VERIFICATION = "optional";
  env.IDENTITY_PROVIDER = "mock";
}


/** For logs: protocol and host only. Never user, password, path or query; "invalid" when it cannot be parsed. */
export function describeEndpoint(value: string | undefined): string {
  if (!value?.trim()) return "not set";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "invalid";
    return `${url.protocol}//${url.host}`;
  } catch {
    return "invalid";
  }
}
